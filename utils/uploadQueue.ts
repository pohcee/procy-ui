import { apiErrorCode } from './billing.ts';
import { httpStatusOf } from './apiStatus.ts';
import { t, tn } from './i18n.ts';
import { CODE_FILE_EXISTS, CODE_INCOMPLETE, filesErrorMessage, isOffline, joinPath } from './sessionFiles.ts';

export type UploadState = 'waiting' | 'asking' | 'sending' | 'finishing' | 'done' | 'failed' | 'cancelled';
export interface UploadItem {
	key: number;
	name: string;
	folder: string;
	size: number;
	sent: number;
	state: UploadState;
	error: string;
}
export interface UploadResult {
	state: 'waiting' | 'running' | 'done' | 'failed';
	error?: string;
	code?: string;
}
export interface UploadDeps {
	/** Asks the server whether a file can be uploaded. The id is for `send` and `result`. */
	prepare(path: string, size: number, overwrite: boolean): Promise<string>;
	send(id: string, file: File, onProgress: (sent: number) => void, signal: AbortSignal): Promise<void>;
	result(id: string): Promise<UploadResult>;
	sleep(ms: number): Promise<void>;
	now(): number;
	onChange(): void;
	onUploaded(folder: string): void;
}

interface Task extends UploadItem {
	file: File;
	overwrite: boolean;
	abort: AbortController;
	/** Shared by the files that were added together. `rule`: the answer "do the same for the rest" to them. */
	batch: { rule: boolean | null };
}

/** The server's network allows so many requests a minute, and each file needs two. */
const PACE_MS = 150;
/** How long a connection may be away before a file fails. */
const PATIENCE_MS = 90_000;
/** How long the server may take to notice that a broken upload is broken. */
const NOTICE_MS = 40_000;
const BUSY_MS = 3000;
const broke = (): string => t('The connection broke. Try again.');

/** Uploads one file after the other. No browser in here: see composables/useSessionFiles.ts. */
export class UploadQueue {
	private readonly o: UploadDeps;
	private tasks: Task[] = [];
	private nextKey = 1;
	private running: Promise<void> | null = null;
	private asking: { task: Task; answer: (replace: boolean) => void } | null = null;

	constructor(o: UploadDeps) {
		this.o = o;
	}

	get items(): readonly UploadItem[] {
		return this.tasks;
	}

	/** The file that is there already: replace it? */
	get question(): UploadItem | null {
		return this.asking?.task ?? null;
	}

	/** How many files wait that were added together with the one asked about. */
	get rest(): number {
		return this.tasks.filter(t => t.state === 'waiting' && t.batch === this.asking?.task.batch).length;
	}

	add(folder: string, files: File[]): void {
		// What went well before isn't counted again.
		if (!this.tasks.some(isActive)) this.tasks = this.tasks.filter(t => t.state === 'failed');
		const batch = { rule: null };
		for (const file of files) {
			this.tasks.push({
				key: this.nextKey++, name: file.name, folder, size: file.size, sent: 0, state: 'waiting', error: '',
				file, overwrite: false, abort: new AbortController(), batch,
			});
		}
		this.start();
	}

	answer(replace: boolean, forRest: boolean): void {
		if (!this.asking) return;
		if (forRest) this.asking.task.batch.rule = replace;
		this.asking.answer(replace);
	}

	cancel(key: number): void {
		const task = this.tasks.find(t => t.key === key);
		if (task) this.stop(task, 'cancelled', '');
	}

	cancelAll(): void {
		for (const task of this.tasks) this.stop(task, 'cancelled', '');
	}

	/** The session is over. */
	end(why: string): void {
		for (const task of this.tasks) this.stop(task, 'failed', why);
	}

	retry(key: number): void {
		const task = this.tasks.find(t => t.key === key);
		if (!task || (task.state !== 'failed' && task.state !== 'cancelled')) return;
		Object.assign(task, { state: 'waiting', error: '', sent: 0, abort: new AbortController() });
		this.start();
	}

	/** Forgets what is over. */
	clear(): void {
		this.tasks = this.tasks.filter(isActive);
		this.o.onChange();
	}

	/** Resolves when nothing is left to do. */
	async idle(): Promise<void> {
		while (this.running) await this.running;
	}

	private stop(task: Task, state: 'cancelled' | 'failed', error: string): void {
		if (!isActive(task)) return;
		this.set(task, state, error);
		task.abort.abort();
		if (this.asking?.task === task) this.asking.answer(false);
	}

	private set(task: Task, state: UploadState, error = ''): void {
		task.state = state;
		task.error = error;
		this.o.onChange();
	}

	private start(): void {
		this.o.onChange();
		this.running ??= this.run().finally(() => {
			this.running = null;
		});
	}

	private async run(): Promise<void> {
		let task: Task | undefined;
		while ((task = this.tasks.find(t => t.state === 'waiting'))) {
			const began = this.o.now();
			this.set(task, 'sending');
			try {
				await this.upload(task);
			}
			catch (e) {
				if (isActive(task) && httpStatusOf(e) === 429) {
					// Other transfers use all places, or the server has had too many requests.
					this.set(task, 'waiting');
					await this.o.sleep(BUSY_MS);
				}
				else if (isActive(task)) {
					this.set(task, 'failed', filesErrorMessage(e));
				}
			}
			const rest = PACE_MS - (this.o.now() - began);
			if (rest > 0) await this.o.sleep(rest);
		}
	}

	private async upload(task: Task): Promise<void> {
		const id = await this.prepare(task);
		if (id === null || !isActive(task)) return;
		try {
			await this.o.send(id, task.file, (sent) => {
				task.sent = Math.min(sent, task.size);
				if (task.state === 'sending' && task.sent >= task.size) task.state = 'finishing';
				this.o.onChange();
			}, task.abort.signal);
		}
		catch (e) {
			if (!isActive(task)) {
				if (task.state === 'cancelled') void this.checkCancelled(id, task);
				return;
			}
			if (!isOffline(e)) throw e;
			// The answer didn't arrive. It may be there: a server that refuses doesn't wait for the rest of the file.
			const error = await this.outcome(id, task);
			if (!isActive(task)) return;
			if (error) {
				this.set(task, 'failed', error);
				return;
			}
		}
		if (!isActive(task)) return; // cancelled too late to matter for the device, but that is what was wanted
		task.sent = task.size;
		this.set(task, 'done');
		this.o.onUploaded(task.folder);
	}

	/** Returns the id to send the file with, null if it isn't wanted. */
	private async prepare(task: Task): Promise<string | null> {
		const path = joinPath(task.folder, task.name);
		for (;;) {
			try {
				return await this.patiently(task, () => this.o.prepare(path, task.size, task.overwrite || task.batch.rule === true));
			}
			catch (e) {
				if (!isActive(task)) return null;
				if (apiErrorCode(e) !== CODE_FILE_EXISTS) throw e;
			}
			const replace = task.batch.rule ?? await new Promise<boolean>((answer) => {
				this.asking = { task, answer };
				this.set(task, 'asking');
			});
			this.asking = null;
			if (!isActive(task)) return null;
			if (!replace) {
				this.set(task, 'cancelled');
				return null;
			}
			task.overwrite = true;
			this.set(task, 'sending');
		}
	}

	/** A file that couldn't be written beside the old one was written over it, so cancelling leaves half of it. */
	private async checkCancelled(id: string, task: Task): Promise<void> {
		try {
			for (let i = 0; i < 10; i++) {
				const { state, error, code } = await this.o.result(id);
				if (state !== 'running') {
					if (code === CODE_INCOMPLETE && task.state === 'cancelled') this.set(task, 'failed', error);
					return;
				}
				await this.o.sleep(1000);
			}
		}
		catch {
			// Then it can't be known.
		}
	}

	/** Why an upload failed whose answer got lost; '' if it didn't. */
	private async outcome(id: string, task: Task): Promise<string> {
		const until = this.o.now() + NOTICE_MS;
		for (;;) {
			const { state, error } = await this.patiently(task, () => this.o.result(id));
			if (state === 'done') return '';
			if (state === 'failed') return error || broke();
			if (state === 'waiting' || this.o.now() >= until || !isActive(task)) return broke();
			await this.o.sleep(2000);
		}
	}

	/** Tries again while the server can't be reached. */
	private async patiently<T>(task: Task, what: () => Promise<T>): Promise<T> {
		const until = this.o.now() + PATIENCE_MS;
		for (;;) {
			try {
				return await what();
			}
			catch (e) {
				if (!isOffline(e) || !isActive(task) || this.o.now() >= until) throw e;
			}
			await this.o.sleep(3000);
		}
	}
}

/** Whether something is still to be done for it. */
export const isActive = (item: UploadItem): boolean => !['done', 'failed', 'cancelled'].includes(item.state);

/** "Uploading 2 of 5", "3 uploaded, 1 failed" */
export const uploadSummary = (items: readonly UploadItem[]): string => {
	const count = (state: UploadState) => items.filter(i => i.state === state).length;
	const [done, failed, cancelled] = [count('done'), count('failed'), count('cancelled')];
	const total = items.length - cancelled;
	if (items.some(isActive)) return total === 1 ? t('Uploading') : t('Uploading {n} of {total}', { n: done + failed + 1, total });
	return [
		done && tn('{n} uploaded', '{n} uploaded', done),
		failed && tn('{n} failed', '{n} failed', failed),
		cancelled && tn('{n} not uploaded', '{n} not uploaded', cancelled),
	].filter(Boolean).join(', ');
};

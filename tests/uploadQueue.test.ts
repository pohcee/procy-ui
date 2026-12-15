import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { uploadSummary, UploadQueue, type UploadDeps, type UploadItem, type UploadState } from '../utils/uploadQueue.ts';

const apiError = (status: number, code = '', title = 'No.') => Object.assign(new Error('x'), { status, data: { errors: [{ code, title }] } });
const offline = () => new TypeError('Failed to fetch');
const exists = () => apiError(409, 'ERR_CODE_FILE_EXISTS', 'There is already a file with this name.');
const file = (name: string, size = 10) => ({ name, size }) as File;

function harness(over: Partial<UploadDeps> = {}) {
	const calls: string[] = [];
	const uploaded: string[] = [];
	let time = 0;
	const queue = new UploadQueue({
		async prepare(path, _size, overwrite) {
			calls.push(`prepare ${path}${overwrite ? ' over' : ''}`);
			return `id:${path}`;
		},
		async send(id, f, progress) {
			calls.push(`send ${id}`);
			progress(f.size);
		},
		async result() {
			return { state: 'done' };
		},
		async sleep(ms) {
			time += ms;
		},
		now: () => time,
		onChange: () => {},
		onUploaded: folder => uploaded.push(folder),
		...over,
	});
	const states = () => queue.items.map(i => `${i.name} ${i.state}${i.error ? `: ${i.error}` : ''}`);
	return { queue, calls, uploaded, states, time: () => time };
}

/** Waits until `ok`, without a clock. */
async function until(ok: () => boolean) {
	for (let i = 0; i < 1000 && !ok(); i++) await new Promise(setImmediate);
	assert.ok(ok(), 'timed out');
}

describe('UploadQueue', () => {
	it('sends one file after the other', async () => {
		const t = harness();
		t.queue.add('/srv', [file('a'), file('b')]);
		t.queue.add('/', [file('c')]);
		await t.queue.idle();
		assert.deepEqual(t.calls, ['prepare /srv/a', 'send id:/srv/a', 'prepare /srv/b', 'send id:/srv/b', 'prepare /c', 'send id:/c']);
		assert.deepEqual(t.states(), ['a done', 'b done', 'c done']);
		assert.deepEqual(t.uploaded, ['/srv', '/srv', '/']);
	});

	it('doesn’t hurry many small files past the server’s limit of requests', async () => {
		const t = harness();
		t.queue.add('/', Array.from({ length: 100 }, (_, i) => file(String(i))));
		await t.queue.idle();
		assert.ok(t.time() >= 99 * 150, String(t.time()));
	});

	it('asks before it replaces, once for each', async () => {
		const t = harness({
			async prepare(path, _size, overwrite) {
				if (!overwrite) throw exists();
				return path;
			},
		});
		t.queue.add('/', [file('a'), file('b')]);
		await until(() => t.queue.question?.name === 'a');
		assert.equal(t.queue.rest, 1);
		t.queue.answer(false, false);
		await until(() => t.queue.question?.name === 'b');
		t.queue.answer(true, false);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a cancelled', 'b done']);
	});

	it('remembers the answer for the rest, not for later files', async () => {
		const t = harness({
			async prepare(path, _size, overwrite) {
				if (!overwrite) throw exists();
				return path;
			},
		});
		t.queue.add('/', [file('a'), file('b'), file('c')]);
		await until(() => !!t.queue.question);
		t.queue.answer(true, true);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a done', 'b done', 'c done']);
		t.queue.add('/', [file('d')]);
		await until(() => t.queue.question?.name === 'd');
		t.queue.cancel(t.queue.question!.key);
		await t.queue.idle();
		assert.equal(t.queue.question, null);
		assert.equal(t.states().at(-1), 'd cancelled');
	});

	it('goes on after a file that fails, and can try it again', async () => {
		let full = true;
		const t = harness({
			async prepare(path) {
				if (path === '/a' && full) throw apiError(507, '', 'There is not enough space on the device.');
				return path;
			},
		});
		t.queue.add('/', [file('a'), file('b')]);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a failed: There is not enough space on the device.', 'b done']);
		full = false;
		t.queue.retry(t.queue.items[0]!.key);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a done', 'b done']);
		t.queue.add('/', [file('c')]);
		assert.deepEqual(t.queue.items.map(i => i.name), ['c']);
		await t.queue.idle();
	});

	it('asks the server how it went when the answer got lost', async () => {
		const results = [{ state: 'running' as const }, { state: 'failed' as const, error: 'There is not enough space on the device.' }];
		const t = harness({
			async send() {
				throw offline();
			},
			async result() {
				return results.shift() ?? { state: 'done' };
			},
		});
		t.queue.add('/', [file('a'), file('b')]);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a failed: There is not enough space on the device.', 'b done']);
	});

	it('waits a while for a connection that is away', async () => {
		let away = 3;
		const t = harness({
			async prepare(path) {
				if (away-- > 0) throw offline();
				return path;
			},
		});
		t.queue.add('/', [file('a')]);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a done']);

		const never = harness({
			async prepare() {
				throw offline();
			},
		});
		never.queue.add('/', [file('a')]);
		await never.queue.idle();
		assert.match(never.states()[0]!, /^a failed: .*can’t be reached/);
		assert.ok(never.time() >= 60_000 && never.time() < 180_000, String(never.time()));
	});

	it('says when an upload never started, or was cut', async () => {
		for (const state of ['waiting', 'running'] as const) {
			const t = harness({
				async send() {
					throw offline();
				},
				async result() {
					return { state };
				},
			});
			t.queue.add('/', [file('a')]);
			await t.queue.idle();
			assert.match(t.states()[0]!, /^a failed: The connection broke/, state);
		}
	});

	it('stops a running upload, and one that waits', async () => {
		let aborted = false;
		const sent: string[] = [];
		const t = harness({
			send: (id, _f, _p, signal) => new Promise((_, reject) => {
				sent.push(id);
				signal.addEventListener('abort', () => {
					aborted = true;
					reject(new Error('aborted'));
				});
			}),
		});
		t.queue.add('/', [file('a'), file('b'), file('c')]);
		await until(() => sent.length === 1);
		t.queue.cancel(t.queue.items[1]!.key);
		t.queue.cancel(t.queue.items[0]!.key);
		await until(() => sent.length === 2);
		assert.deepEqual(sent, ['id:/a', 'id:/c']);
		assert.ok(aborted);
		t.queue.cancelAll();
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a cancelled', 'b cancelled', 'c cancelled']);
		t.queue.clear();
		assert.deepEqual(t.queue.items, []);
	});

	it('keeps the answer for the rest to the files that were added together', async () => {
		const prepared: string[] = [];
		const t = harness({
			async prepare(path, _size, overwrite) {
				if (!overwrite) throw exists();
				prepared.push(path);
				return path;
			},
		});
		t.queue.add('/site', [file('a'), file('b')]);
		await until(() => !!t.queue.question);
		t.queue.add('/etc', [file('fstab')]);
		assert.equal(t.queue.rest, 1);
		t.queue.answer(true, true);
		await until(() => t.queue.question?.name === 'fstab');
		t.queue.answer(false, false);
		await t.queue.idle();
		assert.deepEqual(prepared, ['/site/a', '/site/b']);
	});

	it('waits while other transfers use all places', async () => {
		const busy = [true, true, false, true, false, false];
		const t = harness({
			async prepare(path) {
				if (busy.shift()) throw apiError(429, '', 'Too many file transfers at once.');
				return path;
			},
			async send() {
				if (busy.shift()) throw apiError(429, '', 'Too many file transfers at once.');
			},
		});
		t.queue.add('/', [file('a')]);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a done']);
		assert.ok(t.time() >= 9000);
	});

	it('says if a cancelled file was written over the old one', async () => {
		const results = [{ state: 'running' as const }, { state: 'failed' as const, code: 'ERR_CODE_FILE_INCOMPLETE', error: 'Incomplete.' }];
		let sending = false;
		const t = harness({
			send: (_id, _f, _p, signal) => new Promise((_, reject) => {
				sending = true;
				signal.addEventListener('abort', () => reject(new Error('aborted')));
			}),
			async result() {
				return results.shift()!;
			},
		});
		t.queue.add('/', [file('a')]);
		await until(() => sending);
		t.queue.cancelAll();
		await until(() => t.queue.items[0]!.state === 'failed');
		assert.deepEqual(t.states(), ['a failed: Incomplete.']);
	});

	it('stops a file that is cancelled while it is prepared', async () => {
		const t = harness({
			async prepare(path) {
				t.queue.cancel(t.queue.items[0]!.key);
				return path;
			},
		});
		t.queue.add('/', [file('a')]);
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a cancelled']);
		assert.deepEqual(t.calls, []);
	});

	it('ends with the session', async () => {
		const t = harness({
			send: (_id, _f, _p, signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
		});
		t.queue.add('/', [file('a'), file('b')]);
		await until(() => t.queue.items[0]!.state === 'sending');
		t.queue.end('The terminal has ended.');
		await t.queue.idle();
		assert.deepEqual(t.states(), ['a failed: The terminal has ended.', 'b failed: The terminal has ended.']);
	});
});

describe('uploadSummary', () => {
	it('counts what matters', () => {
		const of = (...states: UploadState[]) => uploadSummary(states.map(state => ({ state }) as UploadItem));
		assert.equal(of('sending'), 'Uploading');
		assert.equal(of('done', 'failed', 'cancelled', 'sending', 'waiting'), 'Uploading 3 of 4');
		assert.equal(of('done', 'done', 'failed', 'cancelled'), '2 uploaded, 1 failed, 1 not uploaded');
		assert.equal(of('done'), '1 uploaded');
	});
});

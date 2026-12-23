/**
 * Plays a terminal recording into a terminal: output bytes as they were written (a character split between events
 * comes out whole), size changes, in time. Faster speeds, long pauses shortened, seeking.
 *
 * Memory stays bounded: the player loads the recording page by page from its source (GET /recordings/{id}/events),
 * keeps the page it plays and at most AHEAD_PAGES after it, and drops pages once played. A page can hold tens of
 * thousands of events; they are never spread into another array.
 *
 * Seeking doesn't replay from the start each time. While playing, the player keeps snapshots of the screen (at most
 * MAX_SNAPSHOTS, spread over the recording); a seek restores the nearest snapshot at or before the target, loads the
 * page it was taken in, and writes only what comes after it. Without an earlier snapshot it writes forward from where
 * it is, or from the start: a jump far ahead takes a moment (`seeking`). Output goes to the terminal in batches,
 * waiting for it to catch up (`flush`), so a long jump neither floods the terminal nor freezes the page, and a new
 * seek stops the old one.
 *
 * The recording is someone else's output: the terminal it plays into must be made by utils/replayTerminal.ts, which
 * connects nothing to the outside, cuts sizes and counts, and restores snapshots through the same filters. The
 * terminal, the source and the clock are injected, so tests drive it (tests/recordingPlayer.test.ts).
 */

import type { EventsPage, RecordingEvent } from './recordings.ts';

export interface ScreenSnapshot { cols: number; rows: number; data: string }

export interface PlayerTerminal {
	/** Everything below is applied in the order it is called, after what was written before. */
	write(data: Uint8Array): void;
	resize(cols: number, rows: number): void;
	reset(): void;
	/** Calls `done` once everything given so far is on the screen. */
	flush(done: () => void): void;
	/** The screen as it is (call in flush's callback); null when the terminal can't. */
	snapshot(): ScreenSnapshot | null;
	/** Empties the terminal and shows a snapshot. */
	restore(s: ScreenSnapshot): void;
}

export interface PlayerClock {
	now(): number;
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(id: unknown): void;
}

/** Where the events come from: a page starting at `from` (0 is the start), with where the next one starts. */
export interface RecordingSource {
	events(from: number, signal: AbortSignal): Promise<EventsPage>;
}

/** One chunk of the recording: its number and the time of its first event (GET /recordings/{id}/index). */
export interface IndexEntry { seq: number; t: number }

export const SPEEDS = [1, 2, 4, 8] as const;
/** The longest pause played when idle time is skipped. */
export const IDLE_CAP_MS = 2000;
/** Larger sizes are cut to these: a recording (up to 2000 columns) can't make the page build a giant terminal. */
export const MAX_COLS = 500;
export const MAX_ROWS = 200;
/** Pages loaded beyond the one playing. */
export const AHEAD_PAGES = 2;
/** Output written before waiting for the terminal to catch up. */
export const BATCH_BYTES = 256 * 1024;
export const MAX_SNAPSHOTS = 16;
const SNAPSHOT_EVERY_BYTES = 1024 * 1024;
const SNAPSHOT_EVERY_MS = 60_000;
const START = 0;

const browserClock: PlayerClock = {
	now: () => Date.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
};

const fit = (n: number, max: number): number | null => (Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), max) : null);

/** A recorded size as it is shown, and whether it had to be cut; null for sizes no terminal has. */
export const fitSize = (cols: number, rows: number): { cols: number; rows: number; cut: boolean } | null => {
	const c = fit(cols, MAX_COLS);
	const r = fit(rows, MAX_ROWS);
	if (!c || !r) return null;
	return { cols: c, rows: r, cut: c < Math.floor(cols) || r < Math.floor(rows) };
};

export interface PlayerOptions {
	terminal: PlayerTerminal;
	source: RecordingSource;
	/** The size the recording starts at. */
	cols: number;
	rows: number;
	clock?: PlayerClock;
	/** The recording's length when known (it may end after its last output). */
	durationMs?: number;
	/** The chunks, when the server has an index: the timeline is known before it is loaded. */
	index?: IndexEntry[] | null;
	/** Something changed: playing, position, loading, errors. */
	onChange?: () => void;
	/** How often to keep a snapshot of the screen (tests make it often). */
	snapshotEveryBytes?: number;
	snapshotEveryMs?: number;
	/** What a failed load says. */
	describeError?: (e: unknown) => string;
}

interface Page { from: number; events: RecordingEvent[]; done: boolean }
interface Snapshot { t: number; from: number; index: number; screen: ScreenSnapshot }

export class RecordingPlayer {
	private readonly term: PlayerTerminal;
	private readonly source: RecordingSource;
	private readonly clock: PlayerClock;
	private readonly cols: number;
	private readonly rows: number;
	private readonly known: number;
	private readonly onChange: () => void;
	private readonly snapBytes: number;
	private readonly snapMs: number;
	private readonly describe: (e: unknown) => string;

	// ---- the loaded part: pages[0] is playing, idx is its next event ----
	private pages: Page[] = [];
	private idx = 0;
	/** Where the page after the loaded ones starts; null when there is none. */
	private fetchFrom: number | null = START;
	private fetching: AbortController | null = null;
	/** Bumped when the loaded pages are thrown away, so that a late answer is ignored. */
	private windowGen = 0;
	/** Events to pass over in the next page (after restoring a snapshot taken in its middle). */
	private skip = 0;
	private latest = 0;

	// ---- the screen ----
	/** The recording's time that the screen shows, or is on its way to. */
	private at = 0;
	/** The time of the last event written (-1: none since the start). */
	private shown = -1;
	/** Bumped by a seek, so that an old wait for the terminal is ignored. */
	private runGen = 0;
	private written = 0;
	private blocked = false;
	private snapshots: Snapshot[] = [];
	private sinceSnapshot = 0;
	private lastSnapshotT = 0;
	private seekFrom = 0;

	private timer: unknown = null;
	/** When the timer was set, and how long it waits. */
	private since = 0;
	private delay = 0;

	playing = false;
	/** Playing, but the rest of the recording hasn't arrived yet. */
	waiting = false;
	ended = false;
	/** Going to a position: writing what comes before it. */
	seeking = false;
	speed: number = 1;
	skipIdle = true;
	/** Loading failed; retry() tries again. */
	error = '';
	/** The recording was larger than MAX_COLS × MAX_ROWS at some point, and is shown cut. */
	sizeCut = false;

	constructor(o: PlayerOptions) {
		this.term = o.terminal;
		this.source = o.source;
		this.clock = o.clock ?? browserClock;
		const size = fitSize(o.cols, o.rows);
		this.cols = size?.cols ?? 80;
		this.rows = size?.rows ?? 24;
		this.sizeCut = size?.cut ?? false;
		let lastChunk = 0;
		for (const c of o.index ?? []) if (Number.isFinite(c.t) && c.t > lastChunk) lastChunk = c.t;
		this.known = Math.max(o.durationMs && o.durationMs > 0 ? o.durationMs : 0, lastChunk);
		this.onChange = o.onChange ?? (() => {});
		this.snapBytes = o.snapshotEveryBytes ?? SNAPSHOT_EVERY_BYTES;
		this.snapMs = o.snapshotEveryMs ?? SNAPSHOT_EVERY_MS;
		this.describe = o.describeError ?? (e => (e instanceof Error ? e.message : String(e)));
		this.term.resize(this.cols, this.rows);
		this.fill();
	}

	/** Everything has been loaded at least once. */
	get complete(): boolean {
		return this.fetchFrom === null;
	}

	/** The length: the known one, or the time of the last event loaded so far. */
	get duration(): number {
		return Math.max(this.known, this.latest);
	}

	/** Pages held in memory: never more than 1 + AHEAD_PAGES. */
	get pagesHeld(): number {
		return this.pages.length;
	}

	get snapshotCount(): number {
		return this.snapshots.length;
	}

	/** How far a seek has got, 0 to 1. */
	get seekProgress(): number {
		if (!this.seeking) return 1;
		const span = this.at - this.seekFrom;
		return span > 0 ? Math.min(1, Math.max(0, (this.shown - this.seekFrom) / span)) : 0;
	}

	/** Where playback is, in ms of the recording. */
	position(): number {
		if (this.ended) return this.duration;
		const next = this.peek();
		if (!this.playing || this.timer === null || !next || this.delay <= 0) return this.at;
		const part = Math.min(1, (this.clock.now() - this.since) / this.delay);
		return this.at + (next.t - this.at) * part;
	}

	play(): void {
		if (this.playing) return;
		if (this.ended) this.seek(0);
		this.playing = true;
		this.run();
	}

	pause(): void {
		if (!this.playing) return;
		this.at = this.position();
		this.stopTimer();
		this.playing = false;
		this.waiting = false;
		this.onChange();
	}

	toggle(): void {
		if (this.playing) this.pause();
		else this.play();
	}

	setSpeed(speed: number): void {
		const at = this.position();
		this.speed = speed > 0 ? speed : 1;
		this.reschedule(at);
	}

	setSkipIdle(skip: boolean): void {
		const at = this.position();
		this.skipIdle = skip;
		this.reschedule(at);
	}

	/** Shows the screen as it was at `ms`. */
	seek(ms: number): void {
		const target = Math.max(0, Math.min(Number.isNaN(ms) ? 0 : ms, this.duration));
		this.stopTimer();
		this.runGen++;
		this.blocked = false;
		this.written = 0;
		this.ended = false;
		this.waiting = false;
		let snap: Snapshot | undefined;
		for (const s of this.snapshots) if (s.t <= target) snap = s;
		const forward = target >= this.shown && !(snap && snap.t > this.shown);
		if (!forward) {
			if (snap) this.restoreSnapshot(snap);
			else this.restart();
		}
		this.seekFrom = Math.max(0, this.shown);
		this.at = target;
		this.seeking = true;
		this.run();
	}

	/** Tries loading again after an error. */
	retry(): void {
		this.error = '';
		this.fill();
		this.onChange();
	}

	dispose(): void {
		this.stopTimer();
		this.runGen++;
		this.discardPages();
		this.fetchFrom = null;
		this.playing = false;
	}

	// ---- loading ----

	/** Loads the next page when fewer than AHEAD_PAGES wait after the one playing. */
	private fill(): void {
		if (this.fetching || this.error || this.fetchFrom === null) return;
		if (this.pages.length - 1 >= AHEAD_PAGES) return;
		const from = this.fetchFrom;
		const gen = this.windowGen;
		const ctrl = new AbortController();
		this.fetching = ctrl;
		this.source.events(from, ctrl.signal).then((page) => {
			if (gen !== this.windowGen) return;
			this.fetching = null;
			// A page that doesn't move on ends the recording rather than asking for it again forever.
			const done = page.done || page.next === null || (page.next <= from && !page.events.length);
			this.pages.push({ from, events: page.events, done });
			if (this.pages.length === 1 && this.skip) {
				this.idx = Math.min(this.skip, page.events.length);
				this.skip = 0;
			}
			const last = page.events.length ? page.events[page.events.length - 1]!.t : 0;
			if (last > this.latest) this.latest = last;
			this.fetchFrom = done ? null : page.next;
			this.run();
		}, (e: unknown) => {
			if (gen !== this.windowGen) return;
			this.fetching = null;
			this.error = this.describe(e);
			this.seeking = false;
			this.onChange();
		});
	}

	private discardPages(): void {
		this.windowGen++;
		this.fetching?.abort();
		this.fetching = null;
		this.pages = [];
		this.idx = 0;
		this.skip = 0;
		this.error = '';
	}

	/** The next event, dropping played pages; undefined when it isn't loaded (or there is none). */
	private peek(): RecordingEvent | undefined {
		for (;;) {
			const page = this.pages[0];
			if (!page) return undefined;
			if (this.idx < page.events.length) return page.events[this.idx];
			if (this.pages.length < 2) return undefined;
			this.pages.shift();
			this.idx = 0;
		}
	}

	private atEnd(): boolean {
		return this.fetchFrom === null && !this.fetching && !this.peek();
	}

	// ---- the screen ----

	private restart(): void {
		this.term.reset();
		this.term.resize(this.cols, this.rows);
		this.shown = -1;
		this.sinceSnapshot = 0;
		this.lastSnapshotT = 0;
		this.goTo(START, 0);
	}

	private restoreSnapshot(s: Snapshot): void {
		this.term.restore(s.screen);
		this.shown = s.t;
		this.sinceSnapshot = 0;
		this.lastSnapshotT = s.t;
		this.goTo(s.from, s.index);
	}

	/** Continues from event `index` of the page that starts at `from`: kept if it is loaded, else loaded again. */
	private goTo(from: number, index: number): void {
		const i = this.pages.findIndex(p => p.from === from);
		if (i >= 0) {
			this.pages.splice(0, i);
			this.idx = Math.min(index, this.pages[0]!.events.length);
			return;
		}
		this.discardPages();
		this.fetchFrom = from;
		this.skip = index;
		this.fill();
	}

	/** Writes every event up to `at`, in batches, then waits for the next one. */
	private run(): void {
		if (this.blocked) return;
		const gen = this.runGen;
		for (;;) {
			const e = this.peek();
			if (!e || e.t > this.at) break;
			if (this.written >= BATCH_BYTES) {
				let sync = true;
				let again = false;
				this.blocked = true;
				this.term.flush(() => {
					if (gen !== this.runGen) return;
					this.blocked = false;
					this.written = 0;
					if (sync) again = true;
					else this.run();
				});
				sync = false;
				if (!again) {
					this.onChange();
					return;
				}
				continue;
			}
			const from = this.pages[0]!.from;
			this.idx++;
			this.apply(e, from, this.idx);
		}
		this.settle();
	}

	private apply(e: RecordingEvent, from: number, index: number): void {
		if ('o' in e) {
			this.term.write(e.o);
			this.written += e.o.length;
			this.sinceSnapshot += e.o.length;
		}
		else {
			// Of size changes with no output between, only the last one counts.
			const next = this.peek();
			if (!(next && !('o' in next) && next.t <= this.at)) {
				const size = fitSize(e.cols, e.rows);
				if (size) {
					if (size.cut) this.sizeCut = true;
					this.term.resize(size.cols, size.rows);
				}
			}
		}
		this.shown = e.t;
		this.keepSnapshot(e.t, from, index);
	}

	private keepSnapshot(t: number, from: number, index: number): void {
		if (!this.sinceSnapshot || (this.sinceSnapshot < this.snapBytes && t - this.lastSnapshotT < this.snapMs)) return;
		this.sinceSnapshot = 0;
		this.lastSnapshotT = t;
		if (this.snapshots.some(s => s.from === from && s.index === index)) return;
		// The callback comes when the screen shows exactly this point, before anything written after it.
		this.term.flush(() => {
			const screen = this.term.snapshot();
			if (screen) this.addSnapshot({ t, from, index, screen });
		});
	}

	private addSnapshot(s: Snapshot): void {
		const list = this.snapshots;
		let i = list.length;
		while (i > 0 && list[i - 1]!.t > s.t) i--;
		list.splice(i, 0, s);
		if (list.length <= MAX_SNAPSHOTS) return;
		// Too many: drop the one whose neighbours are closest, so the rest stay spread out.
		let drop = 1;
		let gap = Infinity;
		for (let k = 1; k < list.length - 1; k++) {
			const g = list[k + 1]!.t - list[k - 1]!.t;
			if (g < gap) {
				gap = g;
				drop = k;
			}
		}
		list.splice(drop, 1);
	}

	/** After writing: finish a seek, load ahead, and wait for the next event when playing. */
	private settle(): void {
		const next = this.peek();
		if (this.seeking && (next || this.atEnd() || this.error)) this.seeking = false;
		this.fill();
		// A timer that is already set still waits for this same event.
		if (!this.playing || this.seeking || this.timer !== null) {
			this.onChange();
			return;
		}
		if (!next) {
			if (this.atEnd()) {
				this.playing = false;
				this.ended = true;
				this.at = this.duration;
			}
			else {
				this.waiting = true;
			}
			this.onChange();
			return;
		}
		this.waiting = false;
		const gap = next.t - this.at;
		const wait = this.skipIdle ? Math.min(gap, IDLE_CAP_MS) : gap;
		this.delay = wait / this.speed;
		this.since = this.clock.now();
		this.timer = this.clock.setTimeout(() => {
			this.timer = null;
			this.at = next.t;
			this.run();
		}, this.delay);
		this.onChange();
	}

	private reschedule(at: number): void {
		if (!this.playing) {
			this.onChange();
			return;
		}
		this.stopTimer();
		if (!this.seeking) this.at = at;
		this.run();
	}

	private stopTimer(): void {
		if (this.timer !== null) this.clock.clearTimeout(this.timer);
		this.timer = null;
	}
}

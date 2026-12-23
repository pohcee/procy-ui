/**
 * Plays a terminal recording into a terminal: output bytes as they were written (xterm.js decodes UTF-8 across
 * writes, so a character split between events comes out whole), size changes, in time. Faster speeds, long pauses
 * shortened, seeking (backwards by starting over and writing quickly up to the time). The terminal and the clock are
 * injected, so tests drive it (tests/recordingPlayer.test.ts).
 *
 * The recording is someone else's output: the terminal it plays into must be made by createReplayTerminal
 * (utils/replayTerminal.ts), which connects nothing to the outside.
 */

import type { RecordingEvent } from './recordings.ts';

export interface PlayerTerminal {
	write(data: Uint8Array): void;
	resize(cols: number, rows: number): void;
	reset(): void;
}

export interface PlayerClock {
	now(): number;
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(id: unknown): void;
}

export const SPEEDS = [1, 2, 4, 8] as const;
/** The longest pause played when idle time is skipped. */
export const IDLE_CAP_MS = 2000;
/** Larger sizes are cut to these: a recording can't make the page build a giant terminal. */
export const MAX_COLS = 1000;
export const MAX_ROWS = 500;

const browserClock: PlayerClock = {
	now: () => Date.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
};

const fit = (n: number, max: number): number | null => (Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), max) : null);

export interface PlayerOptions {
	terminal: PlayerTerminal;
	/** The size the recording starts at. */
	cols: number;
	rows: number;
	clock?: PlayerClock;
	/** The recording's length when known (it may end after its last output). */
	durationMs?: number;
	/** Something changed: playing, position, loaded events. */
	onChange?: () => void;
}

export class RecordingPlayer {
	private readonly term: PlayerTerminal;
	private readonly clock: PlayerClock;
	private readonly cols: number;
	private readonly rows: number;
	private readonly known: number;
	private readonly onChange: () => void;
	private events: RecordingEvent[] = [];
	private loaded = false;
	/** The next event to apply. */
	private index = 0;
	/** The recording's time that the screen shows. */
	private at = 0;
	private timer: unknown = null;
	/** When the timer was set, and how long it waits. */
	private since = 0;
	private delay = 0;

	playing = false;
	/** Playing, but the rest of the recording hasn't arrived yet. */
	waiting = false;
	ended = false;
	speed: number = 1;
	skipIdle = true;

	constructor(o: PlayerOptions) {
		this.term = o.terminal;
		this.clock = o.clock ?? browserClock;
		this.cols = fit(o.cols, MAX_COLS) ?? 80;
		this.rows = fit(o.rows, MAX_ROWS) ?? 24;
		this.known = o.durationMs && o.durationMs > 0 ? o.durationMs : 0;
		this.onChange = o.onChange ?? (() => {});
		this.term.resize(this.cols, this.rows);
	}

	/** More of the recording, in order. `done`: there is no more. */
	append(events: RecordingEvent[], done: boolean): void {
		this.events.push(...events);
		this.loaded = done;
		if (this.playing && this.timer === null) this.schedule();
		this.onChange();
	}

	get complete(): boolean {
		return this.loaded;
	}

	/** The length: the known one, or the time of the last event loaded so far. */
	get duration(): number {
		return Math.max(this.known, this.events.at(-1)?.t ?? 0);
	}

	/** Where playback is, in ms of the recording. */
	position(): number {
		if (this.ended) return this.duration;
		const next = this.events[this.index];
		if (!this.playing || this.timer === null || !next || this.delay <= 0) return this.at;
		const part = Math.min(1, (this.clock.now() - this.since) / this.delay);
		return this.at + (next.t - this.at) * part;
	}

	play(): void {
		if (this.playing) return;
		if (this.ended) this.seek(0);
		this.playing = true;
		this.schedule();
		this.onChange();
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
		const to = Math.max(0, Math.min(ms, this.duration));
		this.stopTimer();
		if (to < this.at || this.ended) {
			this.term.reset();
			this.term.resize(this.cols, this.rows);
			this.index = 0;
		}
		this.ended = false;
		this.at = to;
		this.applyUpTo(to);
		if (this.playing) this.schedule();
		this.onChange();
	}

	dispose(): void {
		this.stopTimer();
		this.playing = false;
	}

	// ---- inside ----

	private reschedule(at: number): void {
		if (!this.playing) return;
		this.stopTimer();
		this.at = at;
		this.schedule();
		this.onChange();
	}

	private apply(e: RecordingEvent): void {
		if ('o' in e) {
			this.term.write(e.o);
			return;
		}
		const cols = fit(e.cols, MAX_COLS);
		const rows = fit(e.rows, MAX_ROWS);
		if (cols && rows) this.term.resize(cols, rows);
	}

	private applyUpTo(ms: number): void {
		while (this.index < this.events.length && this.events[this.index]!.t <= ms) this.apply(this.events[this.index++]!);
	}

	private schedule(): void {
		this.stopTimer();
		this.waiting = false;
		this.applyUpTo(this.at);
		const next = this.events[this.index];
		if (!next) {
			if (this.loaded) {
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
		const gap = next.t - this.at;
		const wait = this.skipIdle ? Math.min(gap, IDLE_CAP_MS) : gap;
		this.delay = wait / this.speed;
		this.since = this.clock.now();
		this.timer = this.clock.setTimeout(() => {
			this.timer = null;
			this.at = next.t;
			this.schedule();
		}, this.delay);
	}

	private stopTimer(): void {
		if (this.timer !== null) this.clock.clearTimeout(this.timer);
		this.timer = null;
	}
}

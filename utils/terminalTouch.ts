/**
 * Touch on the terminal, which xterm.js leaves to the page: drag scrolls (and keeps rolling after a flick), two
 * fingers change the font size, a long press selects. A tap is left to the browser, which turns it into a click.
 * The timer, the frames and the clock are injected (tests/terminalTouch.test.ts).
 */

export interface Point { x: number; y: number }

export interface GestureHost {
	/** Scroll by pixels; positive moves towards newer output. `at` is where the finger is. */
	scroll(pixels: number, at: Point): void;
	pinchStart(): void;
	/** Finger distance relative to the start of the pinch. */
	pinch(scale: number): void;
	pinchEnd(): void;
	selectStart(at: Point): void;
	selectTo(at: Point): void;
	selectEnd(): void;
	now(): number;
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(id: unknown): void;
	requestFrame(fn: () => void): unknown;
	cancelFrame(id: unknown): void;
}

export const LONG_PRESS_MS = 450;
/** A finger is never quite still: less than this isn't a drag. */
const SLOP_PX = 9;
const FLICK_MIN = 0.25;
const STOP_AT = 0.03;
const DECAY_MS = 325;

type Mode = 'none' | 'pending' | 'scroll' | 'pinch' | 'select' | 'done';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class TouchGestures {
	private readonly host: GestureHost;
	private mode: Mode = 'none';
	private from: Point = { x: 0, y: 0 };
	private last: Point = { x: 0, y: 0 };
	private lastAt = 0;
	/** Pixels per millisecond, in the direction of `scroll`. */
	private velocity = 0;
	private span = 1;
	private press: unknown = null;
	private frame: unknown = null;

	constructor(host: GestureHost) {
		this.host = host;
	}

	/** Each of these returns true when the browser should not also make a click of the touch. */
	start(points: Point[]): boolean {
		const rolling = this.frame !== null;
		this.stopRolling();
		if (points.length === 1) {
			this.from = this.last = points[0]!;
			this.lastAt = this.host.now();
			this.velocity = 0;
			// Touching a rolling screen stops it, and means nothing else.
			this.mode = rolling ? 'scroll' : 'pending';
			if (!rolling) this.press = this.host.setTimeout(() => this.longPress(), LONG_PRESS_MS);
			return rolling;
		}
		this.cancelPress();
		if (points.length === 2 && this.mode !== 'select' && this.mode !== 'done') {
			this.mode = 'pinch';
			this.span = Math.max(1, distance(points[0]!, points[1]!));
			this.host.pinchStart();
		}
		return true;
	}

	move(points: Point[]): boolean {
		const p = points[0];
		if (!p) return false;
		if (this.mode === 'pinch') {
			if (points[1]) this.host.pinch(distance(p, points[1]) / this.span);
			return true;
		}
		if (this.mode === 'select') {
			this.host.selectTo(p);
			return true;
		}
		if (this.mode === 'pending') {
			if (distance(this.from, p) < SLOP_PX) return false;
			this.cancelPress();
			this.mode = 'scroll';
			this.last = p;
			this.lastAt = this.host.now();
			return true;
		}
		if (this.mode !== 'scroll') return this.mode === 'done';
		const now = this.host.now();
		const dy = this.last.y - p.y;
		const dt = Math.max(1, now - this.lastAt);
		this.velocity = this.velocity * 0.3 + (dy / dt) * 0.7;
		this.last = p;
		this.lastAt = now;
		if (dy) this.host.scroll(dy, p);
		return true;
	}

	/** `remaining`: the fingers still on the screen. */
	end(remaining: Point[]): boolean {
		this.cancelPress();
		const mode = this.mode;
		if (mode === 'pinch') this.host.pinchEnd();
		if (mode === 'select') this.host.selectEnd();
		if (remaining.length) {
			// One finger of a pinch is still down: it shouldn't start scrolling.
			if (mode !== 'pending') this.mode = 'done';
			return true;
		}
		this.mode = 'none';
		if (mode === 'scroll' && this.host.now() - this.lastAt < 60 && Math.abs(this.velocity) > FLICK_MIN) this.roll();
		return mode !== 'pending' && mode !== 'none';
	}

	cancel(): void {
		this.cancelPress();
		this.stopRolling();
		if (this.mode === 'pinch') this.host.pinchEnd();
		if (this.mode === 'select') this.host.selectEnd();
		this.mode = 'none';
	}

	private longPress(): void {
		this.press = null;
		this.mode = 'select';
		this.host.selectStart(this.from);
	}

	private roll(): void {
		let before = this.host.now();
		const step = () => {
			const now = this.host.now();
			const dt = Math.min(64, Math.max(1, now - before));
			before = now;
			this.host.scroll(this.velocity * dt, this.last);
			this.velocity *= Math.exp(-dt / DECAY_MS);
			this.frame = Math.abs(this.velocity) > STOP_AT ? this.host.requestFrame(step) : null;
		};
		this.frame = this.host.requestFrame(step);
	}

	private stopRolling(): void {
		if (this.frame !== null) this.host.cancelFrame(this.frame);
		this.frame = null;
	}

	private cancelPress(): void {
		if (this.press !== null) this.host.clearTimeout(this.press);
		this.press = null;
	}
}

/** Turns pixels into whole lines and keeps the rest for the next move. */
export class LineScroller {
	private rest = 0;

	lines(pixels: number, lineHeight: number): number {
		if (!(lineHeight > 0)) return 0;
		// Turning around starts at once, without using up what was left over.
		if (this.rest * pixels < 0) this.rest = 0;
		this.rest += pixels / lineHeight;
		const whole = Math.trunc(this.rest);
		this.rest -= whole;
		return whole;
	}

	reset(): void {
		this.rest = 0;
	}
}

// ---- Selecting ----

export interface Cell { col: number; row: number }

/** xterm's select(column, row, length) for everything between two cells, in either direction, both included. */
export const selectionBetween = (a: Cell, b: Cell, cols: number): { col: number; row: number; length: number } => {
	const x = a.row * cols + a.col;
	const y = b.row * cols + b.col;
	const start = Math.min(x, y);
	return { col: start % cols, row: Math.floor(start / cols), length: Math.abs(y - x) + 1 };
};

/** The word around a column: first and last column. Paths, addresses and options stay whole. */
export const wordAt = (line: string, col: number): { from: number; to: number } => {
	const isWord = (c: string | undefined) => !!c && !/[\s"'`()[\]{}<>|;,]/.test(c);
	if (!isWord(line[col])) return { from: col, to: col };
	let from = col;
	let to = col;
	while (from > 0 && isWord(line[from - 1])) from--;
	while (to < line.length - 1 && isWord(line[to + 1])) to++;
	return { from, to };
};

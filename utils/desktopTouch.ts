/**
 * Touch on a remote desktop. In both ways of working a tap clicks, a tap with two fingers or a long press clicks right,
 * a long press that then moves drags with the button held, two fingers scroll or zoom.
 * - touchpad: one finger moves the pointer, relative to where it is, wherever the finger is;
 * - direct: a tap clicks where the finger is, and one finger moves the picture, or scrolls when all of it is visible.
 * The timer and the clock are injected (tests/desktopTouch.test.ts).
 */
import type { Point } from './terminalTouch.ts';

export interface DesktopGestureHost {
	mode(): 'touchpad' | 'direct';
	/** The pointer, by pixels of the screen. */
	moveBy(dx: number, dy: number): void;
	/** The pointer, to the desktop's pixel at this point of the screen. */
	moveTo(at: Point): void;
	press(button: 'left' | 'right'): void;
	release(button: 'left' | 'right'): void;
	/** The wheel, in pixels; positive shows what is further down. */
	scroll(pixels: number): void;
	/** Moves the picture. Returns false when all of it is visible. */
	pan(dx: number, dy: number): boolean;
	zoomStart(): void;
	/** Finger distance relative to the start, and the point between the fingers. */
	zoom(scale: number, at: Point): void;
	/** The press was long enough: what follows is a drag or a right click. */
	held(): void;
	now(): number;
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(id: unknown): void;
}

export const HOLD_MS = 450;
/** A finger is never quite still: less than this isn't a movement. */
const SLOP_PX = 9;
/** Two fingers change their distance by this much before it is a pinch. */
const PINCH_PX = 24;
const TAP_MS = 350;
/** The second tap of a double click counts as on the same spot as the first. */
const DOUBLE_MS = 500;
const DOUBLE_PX = 30;

type Mode = 'none' | 'one' | 'move' | 'held' | 'drag' | 'two' | 'scroll' | 'pinch' | 'done';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** The pointer follows slow fingers exactly and fast ones further, as on a laptop's touchpad. */
export const acceleration = (pixels: number, ms: number): number => Math.min(3, Math.max(1, 0.6 + (pixels / Math.max(1, ms)) * 1.6));

export class DesktopGestures {
	private readonly host: DesktopGestureHost;
	private mode: Mode = 'none';
	private from: Point = { x: 0, y: 0 };
	private last: Point = { x: 0, y: 0 };
	private lastAt = 0;
	private startedAt = 0;
	private span = 1;
	private timer: unknown = null;
	private tapped: { at: Point; when: number } | null = null;

	constructor(host: DesktopGestureHost) {
		this.host = host;
	}

	start(points: Point[]): void {
		this.stopTimer();
		if (points.length === 1) {
			this.mode = 'one';
			this.from = this.last = points[0]!;
			this.startedAt = this.lastAt = this.host.now();
			this.timer = this.host.setTimeout(() => this.hold(), HOLD_MS);
			return;
		}
		if (this.mode === 'drag') {
			this.host.release('left');
			this.mode = 'done';
			return;
		}
		if (points.length === 2 && this.mode !== 'done') {
			this.mode = 'two';
			this.from = this.last = middle(points[0]!, points[1]!);
			this.span = Math.max(1, distance(points[0]!, points[1]!));
			return;
		}
		this.mode = 'done';
	}

	move(points: Point[]): void {
		const p = points[0];
		if (!p) return;
		if (points[1]) {
			this.moveTwo(p, points[1]);
			return;
		}
		if (this.mode === 'one') {
			if (distance(this.from, p) < SLOP_PX) return;
			this.stopTimer();
			this.mode = 'move';
			// Without the jump of the first few pixels.
			this.last = p;
			this.lastAt = this.host.now();
			return;
		}
		if (this.mode === 'held') {
			if (distance(this.from, p) < SLOP_PX) return;
			this.mode = 'drag';
			this.host.press('left');
		}
		if (this.mode !== 'move' && this.mode !== 'drag') return;
		const now = this.host.now();
		const dx = p.x - this.last.x;
		const dy = p.y - this.last.y;
		const faster = acceleration(Math.hypot(dx, dy), now - this.lastAt);
		this.last = p;
		this.lastAt = now;
		if (this.host.mode() === 'touchpad') this.host.moveBy(dx * faster, dy * faster);
		else if (this.mode === 'drag') this.host.moveTo(p);
		else if (!this.host.pan(dx, dy)) this.host.scroll(-dy);
	}

	/** `remaining`: the fingers still on the screen. */
	end(remaining: number): void {
		this.stopTimer();
		const quick = this.host.now() - this.startedAt < TAP_MS;
		const mode = this.mode;
		if (remaining > 0) {
			// The other finger of a tap with two follows; after anything else it means nothing.
			if (mode === 'drag') this.host.release('left');
			if (mode !== 'two') this.mode = 'done';
			return;
		}
		this.mode = 'none';
		if (mode === 'drag') this.host.release('left');
		else if (mode === 'held') this.click('right');
		else if (mode === 'one') this.tap();
		else if (mode === 'two' && quick) {
			this.aim(this.from);
			this.click('right');
		}
	}

	cancel(): void {
		this.stopTimer();
		if (this.mode === 'drag') this.host.release('left');
		this.mode = 'none';
	}

	private moveTwo(a: Point, b: Point): void {
		const center = middle(a, b);
		const span = distance(a, b);
		if (this.mode === 'two') {
			if (Math.abs(span - this.span) > PINCH_PX) {
				this.mode = 'pinch';
				this.span = Math.max(1, span);
				this.host.zoomStart();
			}
			else if (distance(center, this.from) > SLOP_PX) {
				this.mode = 'scroll';
			}
			else {
				return;
			}
			this.last = center;
			return;
		}
		if (this.mode === 'pinch') {
			this.host.zoom(span / this.span, center);
		}
		else if (this.mode === 'scroll') {
			const dy = this.last.y - center.y;
			if (dy) this.host.scroll(dy);
		}
		this.last = center;
	}

	private hold(): void {
		this.timer = null;
		this.mode = 'held';
		this.aim(this.from);
		this.host.held();
	}

	private tap(): void {
		const now = this.host.now();
		const twice = this.tapped && now - this.tapped.when < DOUBLE_MS && distance(this.tapped.at, this.from) < DOUBLE_PX;
		if (!twice) this.aim(this.from);
		this.tapped = { at: this.from, when: now };
		this.click('left');
	}

	private aim(at: Point): void {
		if (this.host.mode() === 'direct') this.host.moveTo(at);
	}

	private click(button: 'left' | 'right'): void {
		this.host.press(button);
		this.host.release(button);
	}

	private stopTimer(): void {
		if (this.timer !== null) this.host.clearTimeout(this.timer);
		this.timer = null;
	}
}

/** Turns scrolled pixels into turns of the mouse wheel. */
export class Wheel {
	private rest = 0;
	private readonly step: number;

	constructor(step: number) {
		this.step = step;
	}

	turns(pixels: number): number {
		// Turning around starts at once.
		if (this.rest * pixels < 0) this.rest = 0;
		this.rest += pixels;
		const whole = Math.trunc(this.rest / this.step);
		this.rest -= whole * this.step;
		// Not `-0`.
		return whole || 0;
	}
}

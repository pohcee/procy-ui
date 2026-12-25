/**
 * Plays a remote desktop's recording (GET /recordings/{id}/pictures): whole pictures of the screen, tiles drawn over
 * them, and the pointer's shape and place, each at its time. Faster speeds, long pauses shortened, jumps.
 *
 * The pictures come from the server's own encoder, but they still show someone else's screen: they arrive only as
 * data, are checked to be JPEG (screen, tiles) or PNG (pointer) by their first bytes, and are decoded only as images
 * by the injected decoder (createImageBitmap with that type, in the browser). Nothing of them is put into HTML.
 *
 * Memory stays bounded: the player keeps the page it plays and at most AHEAD_PAGES after it (a page is at most about
 * 4 MB), decodes at most PREFETCH images ahead, and gives every decoded image to the surface, which closes it once
 * drawn. Images decoded for pages that are thrown away (a jump) are closed at once.
 *
 * Jumping asks the server for the page that starts at the last whole picture before the time (`at`), and draws what
 * comes before it at once; a jump forward within what is loaded just draws on. Parts that couldn't be replayed come
 * as gaps: kept and shown on the time line and in the picture.
 *
 * The surface, the decoder, the source and the clock are injected, so tests drive it (tests/desktopReplay.test.ts).
 */

import { t } from './i18n.ts';
import { IDLE_CAP_MS, type PlayerClock } from './recordingPlayer.ts';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : null);
const unwrap = (raw: unknown): unknown => {
	const o = obj(raw);
	return o && 'data' in o ? o.data : raw;
};
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : null);

/** The format this page plays. */
export const PICTURES_VERSION = 1;
/** Larger screens aren't drawn: the server caps its own at 4096. */
export const MAX_SCREEN_SIDE = 8192;
/** Pages loaded beyond the one playing. */
export const PICTURE_PAGES_AHEAD = 1;
/** Images decoded ahead of the one being drawn. */
export const PREFETCH = 4;

export type PictureEvent
	= | { t: number; k: 'screen'; w: number; h: number; img: Uint8Array }
		| { t: number; k: 'tiles'; x: number; y: number; w: number; h: number; img: Uint8Array }
		| { t: number; k: 'pointer'; x: number; y: number; img: Uint8Array | null }
		| { t: number; k: 'place'; x: number; y: number };

export const GAP_REASONS = ['missing', 'changed', 'unreadable', 'after_gap'] as const;
export type GapReason = typeof GAP_REASONS[number];

/** Parts that couldn't be replayed: what they showed is missing from `fromT` to `toT`. */
export interface PictureGap { fromPart: number; toPart: number; fromT: number; toT: number; reason: GapReason }

export interface PicturesPage {
	version: number;
	events: PictureEvent[];
	next: number | null;
	done: boolean;
	gaps: PictureGap[];
	/** Events left out because they weren't valid (an image that isn't what it should be, a size out of range). */
	dropped: number;
}

/** A stored part (GET /recordings/{id}/index of a desktop). `screen`: it starts with a whole picture. */
export interface DesktopPart { seq: number; t: number; endT: number; screen: boolean }

const bytesOf = (s: unknown): Uint8Array | null => {
	if (typeof s !== 'string' || !s) return null;
	try {
		const bin = atob(s);
		const out = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	}
	catch {
		return null;
	}
};

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const isJpeg = (b: Uint8Array): boolean => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
export const isPng = (b: Uint8Array): boolean => b.length > PNG_MAGIC.length && PNG_MAGIC.every((v, i) => b[i] === v);

const side = (v: unknown): number | null => {
	const n = int(v);
	return n !== null && n >= 1 && n <= MAX_SCREEN_SIDE ? n : null;
};
/** A coordinate the server leaves out when it is 0. */
const coord = (v: unknown): number | null => (v === undefined ? 0 : int(v));
const place = (v: unknown): number | null => {
	if (v === undefined) return 0;
	const n = int(v);
	return n !== null && Math.abs(n) <= 1 << 20 ? n : null;
};

const parseEvent = (raw: unknown): PictureEvent | null => {
	const e = obj(raw);
	const t = int(e?.t);
	if (!e || t === null) return null;
	const at = Math.max(0, t);
	switch (e.k) {
		case 'screen': {
			const w = side(e.w);
			const h = side(e.h);
			const img = bytesOf(e.img);
			return w && h && img && isJpeg(img) ? { t: at, k: 'screen', w, h, img } : null;
		}
		case 'tiles': {
			const x = coord(e.x);
			const y = coord(e.y);
			const w = side(e.w);
			const h = side(e.h);
			const img = bytesOf(e.img);
			return x !== null && y !== null && x >= 0 && y >= 0 && w && h && img && isJpeg(img) ? { t: at, k: 'tiles', x, y, w, h, img } : null;
		}
		case 'pointer': {
			const x = place(e.x) ?? 0;
			const y = place(e.y) ?? 0;
			if (e.img === undefined || e.img === null || e.img === '') return { t: at, k: 'pointer', x, y, img: null };
			const img = bytesOf(e.img);
			return img && isPng(img) ? { t: at, k: 'pointer', x, y, img } : null;
		}
		case 'place': {
			const x = place(e.x);
			const y = place(e.y);
			return x !== null && y !== null ? { t: at, k: 'place', x, y } : null;
		}
	}
	return null;
};

export const parsePicturesPage = (raw: unknown): PicturesPage => {
	const o = obj(unwrap(raw));
	const events: PictureEvent[] = [];
	let dropped = 0;
	let last = 0;
	for (const e of Array.isArray(o?.events) ? o.events : []) {
		const ev = parseEvent(e);
		if (!ev) {
			dropped++;
			continue;
		}
		// Times never go back.
		ev.t = Math.max(ev.t, last);
		last = ev.t;
		events.push(ev);
	}
	const gaps: PictureGap[] = [];
	for (const g of Array.isArray(o?.gaps) ? o.gaps : []) {
		const e = obj(g);
		const fromPart = int(e?.from_part);
		const fromT = int(e?.from_t);
		if (!e || fromPart === null || fromT === null) continue;
		const toT = Math.max(fromT, int(e.to_t) ?? fromT);
		gaps.push({
			fromPart,
			toPart: Math.max(fromPart, int(e.to_part) ?? fromPart),
			fromT: Math.max(0, fromT),
			toT,
			reason: (GAP_REASONS as readonly unknown[]).includes(e.reason) ? e.reason as GapReason : 'missing',
		});
	}
	const next = int(o?.next);
	return {
		version: int(o?.version) ?? PICTURES_VERSION,
		events,
		next: next !== null && next >= 0 ? next : null,
		done: o?.done === true || next === null,
		gaps,
		dropped,
	};
};

/** GET /recordings/{id}/index of a desktop; null when it has no parts (a terminal, or an answer this page can't read). */
export const parseDesktopIndex = (raw: unknown): DesktopPart[] | null => {
	const o = obj(unwrap(raw));
	if (!o || !Array.isArray(o.parts)) return null;
	const parts: DesktopPart[] = [];
	for (const p of o.parts) {
		const e = obj(p);
		const seq = int(e?.seq);
		const t = int(e?.t);
		if (!e || seq === null || t === null) continue;
		parts.push({ seq, t: Math.max(0, t), endT: Math.max(t, int(e.end_t) ?? t), screen: e.screen === true });
	}
	return parts;
};

/** What a gap says, in the picture and on the time line. */
export const gapText = (g: Pick<PictureGap, 'reason'>): string => ({
	missing: () => t('Missing: this part of the recording is gone from storage.'),
	changed: () => t('Not shown: this part of the recording was changed, or doesn’t belong to it.'),
	unreadable: () => t('Not shown: this part of the recording is as it was stored, but can’t be read.'),
	after_gap: () => t('Not shown: this part can’t be drawn without the missing part before it.'),
}[g.reason])();

/** Gaps that overlap or touch, as one stretch each (with the reason of its first), by time. */
export const mergeGaps = (gaps: PictureGap[]): Pick<PictureGap, 'fromT' | 'toT' | 'reason'>[] => {
	const out: Pick<PictureGap, 'fromT' | 'toT' | 'reason'>[] = [];
	for (const g of [...gaps].sort((a, b) => a.fromT - b.fromT)) {
		const last = out[out.length - 1];
		if (last && g.fromT <= last.toT) last.toT = Math.max(last.toT, g.toT);
		else out.push({ fromT: g.fromT, toT: g.toT, reason: g.reason });
	}
	return out;
};

const unknownFormat = (): string => t('This recording is in a newer format than this page can play. Reload the page; if that doesn’t help, the server is newer than its website.');
/** The English of unknownFormat(), which tests compare with. */
export const UNKNOWN_FORMAT = 'This recording is in a newer format than this page can play. Reload the page; if that doesn’t help, the server is newer than its website.'; // i18n-ignore

// ---- the player ----

export interface DecodedImage { close(): void }

export type PictureType = 'image/jpeg' | 'image/png';

export interface PictureDecoder<I extends DecodedImage> {
	decode(bytes: Uint8Array, type: PictureType): Promise<I>;
}

/** Where the pictures go. Every image given to it is its own to close. */
export interface DesktopSurface<I extends DecodedImage> {
	/** A new, cleared screen of this size. */
	screen(w: number, h: number): void;
	/** Draws an image at x, y of the screen, then closes it. */
	draw(img: I, x: number, y: number): void;
	/** The pointer's shape with its hotspot (null: no pointer). Keeps it, and closes the one before. */
	pointer(img: I | null, hotspotX: number, hotspotY: number): void;
	/** Where the pointer's hotspot is. */
	place(x: number, y: number): void;
}

export type PictureQuery = { from: number } | { at: number };

export interface PictureSource {
	pictures(q: PictureQuery, signal: AbortSignal): Promise<PicturesPage>;
}

export interface DesktopPlayerOptions<I extends DecodedImage> {
	surface: DesktopSurface<I>;
	decoder: PictureDecoder<I>;
	source: PictureSource;
	clock?: PlayerClock;
	/** The recording's length when known. */
	durationMs?: number;
	/** The parts, when the index is known: the time line is known before it is loaded. */
	parts?: DesktopPart[] | null;
	onChange?: () => void;
	describeError?: (e: unknown) => string;
}

interface Page { events: PictureEvent[]; done: boolean }
interface Decoding<I> { state: 'pending' | 'ready' | 'failed'; img: I | null; dropped: boolean; promise: Promise<void> }

const browserClock: PlayerClock = {
	now: () => Date.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
};

const imageOf = (e: PictureEvent): { bytes: Uint8Array; type: PictureType } | null => {
	if (e.k === 'screen' || e.k === 'tiles') return { bytes: e.img, type: 'image/jpeg' };
	if (e.k === 'pointer' && e.img) return { bytes: e.img, type: 'image/png' };
	return null;
};

export class DesktopReplayer<I extends DecodedImage> {
	private readonly surface: DesktopSurface<I>;
	private readonly decoder: PictureDecoder<I>;
	private readonly source: PictureSource;
	private readonly clock: PlayerClock;
	private readonly known: number;
	private readonly onChange: () => void;
	private readonly describe: (e: unknown) => string;

	// ---- the loaded part: pages[0] is playing, idx is its next event ----
	private pages: Page[] = [];
	private idx = 0;
	/** What to ask for next; null when everything is loaded. */
	private query: PictureQuery | null = { from: 0 };
	private fetching: AbortController | null = null;
	/** Bumped when the loaded pages are thrown away, so that a late answer is ignored. */
	private windowGen = 0;
	private latest = 0;
	private decodes = new Map<PictureEvent, Decoding<I>>();

	// ---- the screen ----
	/** The recording's time that the screen shows, or is on its way to. */
	private at = 0;
	/** The time of the last event drawn (-1: none). */
	private shown = -1;
	/** Bumped by a jump, so that an old wait for an image is ignored. */
	private runGen = 0;
	/** Waiting for an image to be decoded before drawing on. */
	private decodeWait = false;
	private timer: unknown = null;
	private since = 0;
	private delay = 0;

	playing = false;
	/** Playing, but the rest of the recording hasn't arrived yet. */
	waiting = false;
	ended = false;
	/** Going to a position: loading and drawing what comes before it. */
	seeking = false;
	speed = 1;
	skipIdle = true;
	/** Loading failed; retry() tries again (not for a format this page doesn't know). */
	error = '';
	/** The format is newer than this page: nothing more is loaded. */
	unknownFormat = false;
	/** Pictures that couldn't be shown: not valid, or not decodable. */
	badPictures = 0;
	/** The screen's size, once a whole picture was drawn. */
	size: { w: number; h: number } | null = null;
	/** Gaps met so far, by time. */
	gaps: PictureGap[] = [];

	constructor(o: DesktopPlayerOptions<I>) {
		this.surface = o.surface;
		this.decoder = o.decoder;
		this.source = o.source;
		this.clock = o.clock ?? browserClock;
		let lastPart = 0;
		for (const p of o.parts ?? []) if (p.endT > lastPart) lastPart = p.endT;
		this.known = Math.max(o.durationMs && o.durationMs > 0 ? o.durationMs : 0, lastPart);
		this.onChange = o.onChange ?? (() => {});
		this.describe = o.describeError ?? (e => (e instanceof Error ? e.message : String(e)));
		this.fill();
	}

	get duration(): number {
		let end = Math.max(this.known, this.latest);
		for (const g of this.gaps) if (g.toT > end) end = g.toT;
		return end;
	}

	/** Pages held in memory: never more than 1 + PICTURE_PAGES_AHEAD. */
	get pagesHeld(): number {
		return this.pages.length;
	}

	/** Images decoded or being decoded and not yet drawn: never more than PREFETCH. */
	get imagesHeld(): number {
		return this.decodes.size;
	}

	get complete(): boolean {
		return this.query === null && !this.fetching;
	}

	position(): number {
		if (this.ended) return this.duration;
		const next = this.peek();
		if (!this.playing || this.timer === null || !next || this.delay <= 0) return this.at;
		const part = Math.min(1, (this.clock.now() - this.since) / this.delay);
		return this.at + (next.t - this.at) * part;
	}

	/** The gap the position is in, if any. */
	gapAt(ms: number): PictureGap | null {
		return this.gaps.find(g => g.fromT <= ms && ms < g.toT) ?? null;
	}

	play(): void {
		if (this.playing || this.unknownFormat) return;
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
		if (this.unknownFormat) return;
		const target = Math.max(0, Math.min(Number.isNaN(ms) ? 0 : ms, this.duration));
		this.stopTimer();
		this.runGen++;
		this.decodeWait = false;
		this.ended = false;
		this.waiting = false;
		this.error = '';
		if (!(this.shown >= 0 && target >= this.shown && this.loadedThrough(target))) {
			// From a whole picture before it: what is on the screen now stays until that arrives, without a pointer.
			this.discardPages();
			this.shown = -1;
			this.query = target === 0 ? { from: 0 } : { at: target };
			this.surface.pointer(null, 0, 0);
			this.fill();
		}
		this.at = target;
		this.seeking = true;
		this.run();
	}

	retry(): void {
		if (this.unknownFormat) return;
		this.error = '';
		this.fill();
		this.onChange();
	}

	dispose(): void {
		this.stopTimer();
		this.runGen++;
		this.discardPages();
		this.query = null;
		this.playing = false;
		this.surface.pointer(null, 0, 0);
	}

	// ---- loading ----

	/** Whether what is loaded reaches `ms` (or is all there is). */
	private loadedThrough(ms: number): boolean {
		if (this.query === null && !this.fetching) return true;
		const last = this.pages[this.pages.length - 1];
		const t = last?.events[last.events.length - 1]?.t;
		return t !== undefined && t >= ms;
	}

	private fill(): void {
		if (this.fetching || this.error || this.query === null) return;
		if (this.pages.length - 1 >= PICTURE_PAGES_AHEAD) return;
		const q = this.query;
		const gen = this.windowGen;
		const ctrl = new AbortController();
		this.fetching = ctrl;
		this.source.pictures(q, ctrl.signal).then((page) => {
			if (gen !== this.windowGen) return;
			this.fetching = null;
			if (page.version !== PICTURES_VERSION) {
				this.unknownFormat = true;
				this.error = unknownFormat();
				this.query = null;
				this.seeking = false;
				this.playing = false;
				this.onChange();
				return;
			}
			this.badPictures += page.dropped;
			this.addGaps(page.gaps);
			// A page that doesn't move on ends the recording rather than asking for it again forever.
			const stuck = 'from' in q && page.next !== null && page.next <= q.from && !page.events.length;
			const done = page.done || page.next === null || stuck;
			this.pages.push({ events: page.events, done });
			const last = page.events[page.events.length - 1]?.t ?? 0;
			if (last > this.latest) this.latest = last;
			this.query = done ? null : { from: page.next! };
			this.run();
		}, (e: unknown) => {
			if (gen !== this.windowGen) return;
			this.fetching = null;
			this.error = this.describe(e);
			this.seeking = false;
			this.onChange();
		});
	}

	private addGaps(gaps: PictureGap[]): void {
		for (const g of gaps) {
			if (this.gaps.some(o => o.fromPart === g.fromPart)) continue;
			this.gaps.push(g);
		}
		this.gaps.sort((a, b) => a.fromT - b.fromT);
	}

	private discardPages(): void {
		this.windowGen++;
		this.fetching?.abort();
		this.fetching = null;
		this.pages = [];
		this.idx = 0;
		for (const d of this.decodes.values()) this.drop(d);
		this.decodes.clear();
	}

	private drop(d: Decoding<I>): void {
		d.dropped = true;
		d.img?.close();
		d.img = null;
	}

	/** The next event, dropping played pages; undefined when it isn't loaded (or there is none). */
	private peek(): PictureEvent | undefined {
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
		return this.query === null && !this.fetching && !this.peek();
	}

	// ---- decoding ----

	private decoding(e: PictureEvent): Decoding<I> | null {
		const image = imageOf(e);
		if (!image) return null;
		let d = this.decodes.get(e);
		if (d) return d;
		const entry: Decoding<I> = { state: 'pending', img: null, dropped: false, promise: Promise.resolve() };
		entry.promise = this.decoder.decode(image.bytes, image.type).then((img) => {
			if (entry.dropped) {
				img.close();
				return;
			}
			entry.img = img;
			entry.state = 'ready';
		}, () => {
			entry.state = 'failed';
		});
		this.decodes.set(e, entry);
		d = entry;
		return d;
	}

	/** Starts decoding the next images, at most PREFETCH not yet drawn. */
	private prefetch(): void {
		let page = 0;
		let i = this.idx;
		for (let looked = 0; this.decodes.size < PREFETCH && looked < 2000; looked++) {
			const p = this.pages[page];
			if (!p) return;
			if (i >= p.events.length) {
				page++;
				i = 0;
				continue;
			}
			const e = p.events[i++]!;
			if (imageOf(e) && !this.decodes.has(e)) this.decoding(e);
		}
	}

	// ---- drawing ----

	/** Draws every event up to `at`, waiting for images to be decoded, then waits for the next one. */
	private run(): void {
		if (this.decodeWait) return;
		const gen = this.runGen;
		// Nothing on the screen yet and the first whole picture comes a little after the position (a recording's
		// first picture is usually taken after it starts): show it now, with what goes with it, rather than a blank
		// screen until play reaches it. The position stays where it is.
		let upTo = this.at;
		const first = this.peek();
		if (this.shown < 0 && first?.k === 'screen' && first.t > upTo) upTo = first.t;
		for (;;) {
			const e = this.peek();
			if (!e || e.t > upTo) break;
			const d = this.decoding(e);
			if (d?.state === 'pending') {
				this.decodeWait = true;
				this.prefetch();
				d.promise.then(() => {
					if (gen !== this.runGen) return;
					this.decodeWait = false;
					this.run();
				});
				this.onChange();
				return;
			}
			this.idx++;
			this.decodes.delete(e);
			this.apply(e, d);
		}
		this.settle();
	}

	private apply(e: PictureEvent, d: Decoding<I> | null): void {
		const img = d?.state === 'ready' ? d.img : null;
		if (d) d.img = null;
		if (d && !img) this.badPictures++;
		switch (e.k) {
			case 'screen':
				this.size = { w: e.w, h: e.h };
				this.surface.screen(e.w, e.h);
				if (img) this.surface.draw(img, 0, 0);
				break;
			case 'tiles':
				// Tiles before any screen have nothing to go on.
				if (img && this.size) this.surface.draw(img, e.x, e.y);
				else img?.close();
				break;
			case 'pointer':
				this.surface.pointer(img, e.x, e.y);
				break;
			case 'place':
				this.surface.place(e.x, e.y);
				break;
		}
		this.shown = e.t;
	}

	/** After drawing: finish a jump, load and decode ahead, and wait for the next event when playing. */
	private settle(): void {
		const next = this.peek();
		if (this.seeking && (next || this.atEnd() || this.error)) this.seeking = false;
		this.fill();
		this.prefetch();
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

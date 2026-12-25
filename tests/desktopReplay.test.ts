import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	DesktopReplayer, gapText, mergeGaps, parseDesktopIndex, parsePicturesPage, PICTURE_PAGES_AHEAD, PREFETCH, UNKNOWN_FORMAT,
	type DesktopSurface, type PictureDecoder, type PictureEvent, type PictureQuery, type PicturesPage, type PictureSource, type PictureType,
} from '../utils/desktopReplay.ts';
import { IDLE_CAP_MS, type PlayerClock } from '../utils/recordingPlayer.ts';

/** Lets answers from the source and the decoder arrive. */
const tick = async (n = 5) => {
	for (let i = 0; i < n; i++) await new Promise(done => setImmediate(done));
};

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');

class FakeClock implements PlayerClock {
	time = 0;
	private timers: { id: number; at: number; fn: () => void }[] = [];
	private next = 1;
	now = () => this.time;
	setTimeout = (fn: () => void, ms: number) => {
		this.timers.push({ id: this.next, at: this.time + ms, fn });
		return this.next++;
	};

	clearTimeout = (id: unknown) => {
		this.timers = this.timers.filter(t => t.id !== id);
	};

	async advance(ms: number) {
		const end = this.time + ms;
		for (;;) {
			await tick();
			const due = this.timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
			if (!due) break;
			this.timers = this.timers.filter(t => t !== due);
			this.time = Math.max(this.time, due.at);
			due.fn();
		}
		this.time = end;
		await tick();
	}
}

/** A decoded image: its name says which event it came from. */
class Img {
	closed = false;
	readonly name: string;
	readonly owner: FakeDecoder;
	constructor(name: string, owner: FakeDecoder) {
		this.name = name;
		this.owner = owner;
	}

	close() {
		assert.equal(this.closed, false, `${this.name} closed twice`);
		this.closed = true;
		this.owner.open--;
	}
}

class FakeDecoder implements PictureDecoder<Img> {
	open = 0;
	made: Img[] = [];
	types: PictureType[] = [];
	hold = false;
	held: (() => void)[] = [];
	fail = new Set<number>();
	decode(bytes: Uint8Array, type: PictureType): Promise<Img> {
		this.types.push(type);
		// The test pictures carry their event's time in their last byte.
		const id = bytes[bytes.length - 1]!;
		const answer = (ok: (i: Img) => void, no: (e: Error) => void) => {
			if (this.fail.has(id)) return no(new Error('not an image'));
			const img = new Img(`i${id}`, this);
			this.made.push(img);
			this.open++;
			ok(img);
		};
		return new Promise((ok, no) => {
			if (this.hold) this.held.push(() => answer(ok, no));
			else answer(ok, no);
		});
	}

	release() {
		const h = this.held;
		this.held = [];
		h.forEach(f => f());
	}
}

class FakeSurface implements DesktopSurface<Img> {
	log: string[] = [];
	pointerImg: Img | null = null;
	screen(w: number, h: number) {
		this.log.push(`screen ${w}x${h}`);
	}

	draw(img: Img, x: number, y: number) {
		this.log.push(`draw ${img.name} ${x},${y}`);
		img.close();
	}

	pointer(img: Img | null, x: number, y: number) {
		this.pointerImg?.close();
		this.pointerImg = img;
		this.log.push(`pointer ${img?.name ?? 'none'} ${x},${y}`);
	}

	place(x: number, y: number) {
		this.log.push(`place ${x},${y}`);
	}
}

/** The picture of an event at time t: its last byte names it (t in tenths of a second, mod 256). */
const pic = (t: number, base = JPEG) => {
	const b = new Uint8Array(base.length + 1);
	b.set(base);
	b[base.length] = Math.floor(t / 100) % 256;
	return b;
};
const screen = (t: number, w = 800, h = 600): PictureEvent => ({ t, k: 'screen', w, h, img: pic(t) });
const tiles = (t: number, x = 64, y = 0): PictureEvent => ({ t, k: 'tiles', x, y, w: 64, h: 64, img: pic(t) });
const place = (t: number, x: number, y: number): PictureEvent => ({ t, k: 'place', x, y });

/**
 * Parts of a recording as the server keeps them: each page is one part, `next` the part after it. A jump (`at`)
 * starts at the last part beginning with a screen at or before it.
 */
class FakeSource implements PictureSource {
	asked: string[] = [];
	fail = 0;
	hold = false;
	held: (() => void)[] = [];
	gaps = new Map<number, PicturesPage['gaps']>();
	version = 1;
	readonly parts: PictureEvent[][];
	constructor(parts: PictureEvent[][]) {
		this.parts = parts;
	}

	pictures(q: PictureQuery): Promise<PicturesPage> {
		this.asked.push('from' in q ? `from=${q.from}` : `at=${q.at}`);
		let from = 'from' in q ? q.from : 0;
		if ('at' in q) {
			this.parts.forEach((p, i) => {
				if (p[0]?.k === 'screen' && p[0].t <= q.at) from = i;
			});
		}
		const answer = (ok: (p: PicturesPage) => void, no: (e: Error) => void) => {
			if (this.fail > 0) {
				this.fail--;
				return no(new Error('the server is restarting'));
			}
			const last = from >= this.parts.length - 1;
			ok({ version: this.version, events: this.parts[from] ?? [], next: last ? null : from + 1, done: last, gaps: this.gaps.get(from) ?? [], dropped: 0 });
		};
		return new Promise((ok, no) => {
			if (this.hold) this.held.push(() => answer(ok, no));
			else answer(ok, no);
		});
	}
}

/** `before`: set up the source and decoder before the player asks for anything. */
const setup = (parts: PictureEvent[][], o: { durationMs?: number; before?: (s: FakeSource, d: FakeDecoder) => void } = {}) => {
	const clock = new FakeClock();
	const surface = new FakeSurface();
	const decoder = new FakeDecoder();
	const source = new FakeSource(parts);
	o.before?.(source, decoder);
	let changes = 0;
	const player = new DesktopReplayer({ surface, decoder, source, clock, durationMs: o.durationMs, onChange: () => changes++ });
	return { clock, surface, decoder, source, player, changes: () => changes };
};

describe('parsePicturesPage', () => {
	it('reads the contract', () => {
		const p = parsePicturesPage({
			data: {
				version: 1,
				events: [
					{ t: 0, k: 'screen', w: 1920, h: 1080, img: b64(JPEG) },
					{ t: 1000, k: 'tiles', x: 64, y: 128, w: 128, h: 64, img: b64(JPEG) },
					{ t: 1000, k: 'pointer', x: 3, y: 4, img: b64(PNG) },
					{ t: 1100, k: 'pointer', x: 0, y: 0 },
					{ t: 1200, k: 'place', x: -5, y: 2000 },
				],
				next: 3,
				done: false,
				gaps: [{ from_part: 1, to_part: 2, from_t: 500, to_t: 900, reason: 'changed' }],
			},
		});
		assert.equal(p.version, 1);
		assert.deepEqual(p.events.map(e => e.k), ['screen', 'tiles', 'pointer', 'pointer', 'place']);
		assert.deepEqual(p.events[0], { t: 0, k: 'screen', w: 1920, h: 1080, img: JPEG });
		assert.deepEqual(p.events[1], { t: 1000, k: 'tiles', x: 64, y: 128, w: 128, h: 64, img: JPEG });
		assert.deepEqual(p.events[3], { t: 1100, k: 'pointer', x: 0, y: 0, img: null });
		assert.deepEqual(p.events[4], { t: 1200, k: 'place', x: -5, y: 2000 });
		assert.deepEqual([p.next, p.done, p.dropped], [3, false, 0]);
		assert.deepEqual(p.gaps, [{ fromPart: 1, toPart: 2, fromT: 500, toT: 900, reason: 'changed' }]);
	});

	it('takes only JPEG for the screen and PNG for the pointer, in sizes a screen can have', () => {
		const p = parsePicturesPage({
			data: {
				version: 1,
				events: [
					{ t: 0, k: 'screen', w: 800, h: 600, img: b64(PNG) },
					{ t: 0, k: 'screen', w: 800, h: 600, img: b64(new TextEncoder().encode('<svg onload=alert(1)>')) },
					{ t: 0, k: 'screen', w: 100000, h: 600, img: b64(JPEG) },
					{ t: 0, k: 'screen', w: 0, h: 600, img: b64(JPEG) },
					{ t: 0, k: 'tiles', x: -1, y: 0, w: 64, h: 64, img: b64(JPEG) },
					{ t: 0, k: 'tiles', x: 0, y: 0, w: 64, h: 64, img: 'not base64!' },
					{ t: 0, k: 'pointer', x: 0, y: 0, img: b64(JPEG) },
					{ t: 0, k: 'video', img: b64(JPEG) },
					{ k: 'place', x: 1, y: 1 },
					{ t: 0, k: 'place', x: 'a', y: 1 },
					{ t: 5, k: 'screen', w: 800, h: 600, img: b64(JPEG) },
				],
				next: 1,
				done: true,
			},
		});
		assert.equal(p.events.length, 1);
		assert.equal(p.dropped, 10);
	});

	it('takes a coordinate left out as 0, as the server leaves out zeros', () => {
		const p = parsePicturesPage({ data: { version: 1, events: [
			{ t: 0, k: 'tiles', w: 64, h: 64, img: b64(JPEG) },
			{ t: 0, k: 'place', y: 5 },
			{ k: 'screen', w: 640, h: 480, img: b64(JPEG) },
		], next: 1 } });
		assert.equal(p.dropped, 1, 'an event without a time is still dropped');
		assert.deepEqual(p.events.map(e => [e.k, 'x' in e ? e.x : '-', 'y' in e ? e.y : '-']), [['tiles', 0, 0], ['place', 0, 5]]);
	});

	it('keeps times from going back, and ends without a next', () => {
		const p = parsePicturesPage({ data: { version: 1, events: [{ t: 500, k: 'place', x: 1, y: 1 }, { t: 100, k: 'place', x: 2, y: 2 }] } });
		assert.deepEqual(p.events.map(e => e.t), [500, 500]);
		assert.deepEqual([p.next, p.done], [null, true]);
		assert.equal(parsePicturesPage(null).events.length, 0);
		assert.equal(parsePicturesPage({ data: { version: 2, events: [] } }).version, 2);
	});
});

describe('parseDesktopIndex', () => {
	it('reads the parts of a desktop, and nothing of a terminal', () => {
		assert.deepEqual(parseDesktopIndex({ data: { parts: [{ seq: 0, t: 0, end_t: 59000, screen: true }, { seq: 1, t: 60000, end_t: 61000 }, { seq: 'x' }] } }), [
			{ seq: 0, t: 0, endT: 59000, screen: true },
			{ seq: 1, t: 60000, endT: 61000, screen: false },
		]);
		assert.equal(parseDesktopIndex({ data: { chunks: [{ seq: 0, t: 0 }] } }), null);
	});
});

describe('gapText', () => {
	it('names each reason', () => {
		assert.match(gapText({ reason: 'missing' }), /gone from storage/);
		assert.match(gapText({ reason: 'changed' }), /changed/);
		assert.match(gapText({ reason: 'unreadable' }), /can’t be read/);
		assert.match(gapText({ reason: 'after_gap' }), /without the missing part/);
	});
});

describe('mergeGaps', () => {
	it('makes one stretch of gaps that overlap or touch', () => {
		const g = (fromPart: number, fromT: number, toT: number, reason: 'missing' | 'after_gap' | 'changed') => ({ fromPart, toPart: fromPart, fromT, toT, reason });
		assert.deepEqual(mergeGaps([g(5, 9000, 12_000, 'changed'), g(2, 1000, 5000, 'missing'), g(3, 2000, 5000, 'after_gap'), g(4, 5000, 6000, 'after_gap')]), [
			{ fromT: 1000, toT: 6000, reason: 'missing' },
			{ fromT: 9000, toT: 12_000, reason: 'changed' },
		]);
		assert.deepEqual(mergeGaps([]), []);
	});
});

describe('DesktopReplayer', () => {
	it('draws the first picture at once, then each event at its time', async () => {
		const { clock, surface, player, decoder } = setup([[screen(0), place(0, 10, 10), tiles(1000), place(1500, 20, 20), tiles(2000, 128, 64)]]);
		await tick();
		assert.deepEqual(surface.log, ['screen 800x600', 'draw i0 0,0', 'place 10,10']);
		assert.deepEqual(player.size, { w: 800, h: 600 });
		player.play();
		await clock.advance(999);
		assert.equal(surface.log.length, 3);
		await clock.advance(1);
		assert.deepEqual(surface.log.slice(3), ['draw i10 64,0']);
		await clock.advance(1000);
		assert.deepEqual(surface.log.slice(4), ['place 20,20', 'draw i20 128,64']);
		assert.equal(player.ended, true);
		assert.equal(player.playing, false);
		assert.equal(decoder.open, 0, 'every image is closed once drawn');
		assert.ok(decoder.types.every(t => t === 'image/jpeg'));
	});

	it('shows the first picture before playing when it was taken after the start, and plays on at the right times', async () => {
		const { clock, surface, player } = setup([[screen(1200), tiles(1200), place(1200, 5, 5), tiles(2000)]]);
		await tick();
		assert.deepEqual(surface.log, ['screen 800x600', 'draw i12 0,0', 'draw i12 64,0', 'place 5,5']);
		assert.deepEqual(player.size, { w: 800, h: 600 });
		assert.equal(player.position(), 0, 'the position stays at the start');
		player.play();
		await clock.advance(1999);
		assert.equal(surface.log.length, 4);
		await clock.advance(1);
		assert.deepEqual(surface.log.slice(4), ['draw i20 64,0']);
		assert.equal(player.ended, true);
	});

	it('plays faster, and shortens long pauses unless told not to', async () => {
		const { clock, surface, player } = setup([[screen(0), tiles(60_000), tiles(60_400)]]);
		await tick();
		player.play();
		await clock.advance(IDLE_CAP_MS - 1);
		assert.equal(surface.log.length, 2);
		await clock.advance(1);
		assert.equal(surface.log.length, 3, 'a minute without change takes 2 s');
		player.setSpeed(4);
		await clock.advance(100);
		assert.equal(surface.log.length, 4, '400 ms at 4× takes 100 ms');

		const b = setup([[screen(0), tiles(60_000)]]);
		await tick();
		b.player.setSkipIdle(false);
		b.player.play();
		await b.clock.advance(59_999);
		assert.equal(b.surface.log.length, 2);
		await b.clock.advance(1);
		assert.equal(b.surface.log.length, 3);
	});

	it('pauses where it is and goes on from there', async () => {
		const { clock, surface, player } = setup([[screen(0), tiles(2000)]]);
		await tick();
		player.setSkipIdle(false);
		player.play();
		await clock.advance(1500);
		player.pause();
		assert.equal(Math.round(player.position()), 1500);
		await clock.advance(10_000);
		assert.equal(surface.log.length, 2);
		player.play();
		await clock.advance(499);
		assert.equal(surface.log.length, 2);
		await clock.advance(1);
		assert.equal(surface.log.length, 3);
	});

	it('loads page by page, holds at most the one playing and those ahead, and drops played ones', async () => {
		const parts = Array.from({ length: 6 }, (_, i) => [screen(i * 10_000), tiles(i * 10_000 + 5000)]);
		const { clock, source, player } = setup(parts);
		await tick();
		assert.deepEqual(source.asked, ['from=0', 'from=1']);
		assert.equal(player.pagesHeld, 1 + PICTURE_PAGES_AHEAD);
		player.setSkipIdle(false);
		player.play();
		let most = 0;
		for (let i = 0; i < 60; i++) {
			await clock.advance(1000);
			most = Math.max(most, player.pagesHeld);
		}
		assert.ok(most <= 1 + PICTURE_PAGES_AHEAD, `held ${most}`);
		assert.deepEqual(source.asked, ['from=0', 'from=1', 'from=2', 'from=3', 'from=4', 'from=5']);
		assert.equal(player.ended, true);
		assert.equal(player.complete, true);
	});

	it('waits for pages that haven’t arrived, and says so', async () => {
		const { clock, source, surface, player } = setup([[screen(0)], [tiles(1000)]], { before: (s) => {
			s.hold = true;
		} });
		player.play();
		await tick();
		assert.equal(player.waiting, true);
		source.held.shift()!();
		await tick();
		assert.equal(surface.log.length, 2);
		await clock.advance(1000);
		assert.equal(player.waiting, true);
		source.held.shift()!();
		await tick();
		await clock.advance(1000);
		assert.equal(surface.log.length, 3);
	});

	it('jumps back from the whole picture before, drawing what comes before the time at once', async () => {
		const parts = [[screen(0), tiles(1000)], [tiles(2000), tiles(3000)], [screen(60_000), tiles(61_000), place(62_000, 5, 5), tiles(63_000)], [tiles(64_000)]];
		const { surface, source, player, decoder } = setup(parts, { durationMs: 70_000 });
		await tick();
		player.seek(64_000);
		await tick();
		assert.equal(source.asked.at(-2), 'at=64000');
		surface.log = [];
		player.seek(62_500);
		await tick();
		assert.equal(source.asked.at(-2), 'at=62500');
		assert.deepEqual(surface.log, ['pointer none 0,0', 'screen 800x600', 'draw i88 0,0', 'draw i98 64,0', 'place 5,5']);
		assert.equal(player.seeking, false);
		assert.equal(Math.round(player.position()), 62_500);
		player.seek(0);
		await tick();
		assert.equal(source.asked.at(-2), 'from=0');
		await tick();
		assert.ok(decoder.open <= PREFETCH, 'only images decoded ahead are open');
		player.dispose();
		assert.equal(decoder.open, 0);
	});

	it('jumps forward within what is loaded without asking again', async () => {
		const { surface, source, player } = setup([[screen(0), tiles(1000), tiles(2000), tiles(3000)]]);
		await tick();
		const asked = source.asked.length;
		player.seek(2500);
		await tick();
		assert.equal(source.asked.length, asked);
		assert.deepEqual(surface.log.slice(2), ['draw i10 64,0', 'draw i20 64,0']);
	});

	it('closes images decoded for pages a jump throws away, also those that arrive late', async () => {
		const parts = [[screen(0), tiles(1000), tiles(1100), tiles(1200), tiles(1300), tiles(1400)], [screen(60_000)]];
		const { decoder, player, surface } = setup(parts, { durationMs: 61_000 });
		decoder.hold = true;
		await tick();
		assert.ok(player.imagesHeld <= PREFETCH);
		decoder.release();
		await tick();
		decoder.hold = true;
		player.seek(1300);
		await tick();
		player.seek(60_500);
		decoder.release();
		await tick();
		decoder.release();
		await tick();
		assert.equal(surface.log.at(-1), 'draw i88 0,0');
		assert.equal(decoder.open, 0, 'nothing decoded is left open');
	});

	it('never decodes more than PREFETCH images ahead', async () => {
		const events = [screen(0), ...Array.from({ length: 40 }, (_, i) => tiles(1000 + i * 100))];
		const { decoder, player, clock } = setup([events]);
		await tick();
		let most = 0;
		player.play();
		for (let i = 0; i < 60; i++) {
			await clock.advance(100);
			most = Math.max(most, player.imagesHeld, decoder.open);
		}
		assert.ok(most <= PREFETCH, `held ${most}`);
		assert.equal(decoder.open, 0);
	});

	it('draws in order while an image is slow to decode', async () => {
		const { decoder, surface } = setup([[screen(0), tiles(0, 64, 0), place(0, 1, 1), tiles(0, 128, 0)]]);
		decoder.hold = true;
		await tick();
		assert.deepEqual(surface.log, []);
		for (let i = 0; i < 4; i++) {
			decoder.release();
			await tick();
		}
		assert.deepEqual(surface.log, ['screen 800x600', 'draw i0 0,0', 'draw i0 64,0', 'place 1,1', 'draw i0 128,0']);
	});

	it('goes on past a picture that can’t be decoded, and counts it', async () => {
		const { surface, player } = setup([[screen(0), tiles(1000), tiles(2000)]], { durationMs: 2000, before: (_s, d) => d.fail.add(10) });
		player.seek(2000);
		await tick();
		assert.equal(player.badPictures, 1);
		assert.deepEqual(surface.log.filter(l => l.startsWith('draw')), ['draw i0 0,0', 'draw i20 64,0']);
	});

	it('draws pointer shapes as PNG and keeps them until the next', async () => {
		const p: PictureEvent = { t: 0, k: 'pointer', x: 2, y: 3, img: pic(0, PNG) };
		const none: PictureEvent = { t: 500, k: 'pointer', x: 0, y: 0, img: null };
		const { decoder, surface, player } = setup([[screen(0), p, none]], { durationMs: 500 });
		await tick();
		player.seek(500);
		await tick();
		assert.deepEqual(decoder.types, ['image/jpeg', 'image/png']);
		assert.deepEqual(surface.log.filter(l => l.startsWith('pointer')), ['pointer i0 2,3', 'pointer none 0,0']);
		assert.equal(decoder.open, 0);
	});

	it('keeps the gaps it meets, for the time line and the picture', async () => {
		const parts = [[screen(0), tiles(1000)], [screen(30_000), tiles(31_000)]];
		const { source, player } = setup(parts, { durationMs: 20_000 });
		source.gaps.set(1, [{ fromPart: 1, toPart: 3, fromT: 2000, toT: 30_000, reason: 'missing' }]);
		await tick();
		assert.equal(player.gaps.length, 1);
		assert.equal(player.gapAt(5000)?.reason, 'missing');
		assert.equal(player.gapAt(30_000), null);
		assert.equal(player.duration, 31_000, 'what loads makes it longer');
		player.seek(0);
		await tick();
		assert.equal(player.gaps.length, 1, 'a gap met again is kept once');
	});

	it('says what went wrong, and tries again', async () => {
		const { player, surface } = setup([[screen(0)]], { before: (s) => {
			s.fail = 1;
		} });
		await tick();
		assert.equal(player.error, 'the server is restarting');
		player.retry();
		await tick();
		assert.equal(player.error, '');
		assert.equal(surface.log.length, 2);
	});

	it('plays nothing of a format it doesn’t know', async () => {
		const { source, player, surface } = setup([[screen(0)], [screen(1000)]], { before: (s) => {
			s.version = 2;
		} });
		await tick();
		assert.equal(player.error, UNKNOWN_FORMAT);
		assert.equal(player.unknownFormat, true);
		player.retry();
		player.play();
		await tick();
		assert.deepEqual(surface.log, []);
		assert.equal(source.asked.length, 1);
	});

	it('gives the pointer back when disposed', async () => {
		const p: PictureEvent = { t: 0, k: 'pointer', x: 0, y: 0, img: pic(0, PNG) };
		const { decoder, player } = setup([[screen(0), p]]);
		await tick();
		assert.equal(decoder.open, 1);
		player.dispose();
		assert.equal(decoder.open, 0);
	});
});

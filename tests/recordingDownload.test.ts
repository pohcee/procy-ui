import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DesktopSurface, PictureDecoder, PictureEvent, PictureQuery, PicturesPage } from '../utils/desktopReplay.ts';
import type { EventsPage, Recording } from '../utils/recordings.ts';
import { canDownload, canMakeVideo, desktopVideo, downloadError, downloadFileName, downloadFormat, MIN_FRAME_MS, terminalCast, type VideoEncoderSink } from '../utils/recordingDownload.ts';

const rec = (o: Partial<Recording> = {}) => ({
	id: 'abcdef0123456789', kind: 'ssh', clientName: 'web-01', clientId: 'c1', startedAt: '2026-12-24T23:24:33Z',
	cols: 80, rows: 24, durationMs: 3000, state: 'complete', ...o,
}) as Recording;

const bytes = (s: string) => new TextEncoder().encode(s);

describe('downloadFormat, canDownload and downloadFileName', () => {
	it('names the file after the device and when it started, safely', () => {
		assert.equal(downloadFormat(rec()), 'cast');
		assert.equal(downloadFormat(rec({ kind: 'desktop' })), 'webm');
		assert.equal(canDownload(rec({ state: 'recording' })), false);
		assert.equal(canDownload(rec({ state: 'truncated' })), true);
		const name = downloadFileName(rec({ clientName: '../my server/évil' }));
		assert.match(name, /^procy-my-server-vil-\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.cast$/);
		assert.equal(downloadFileName(rec({ clientName: '', clientId: '', startedAt: null, kind: 'desktop' })), 'procy-recording-abcdef012345.webm');
	});
});

describe('downloadError and canMakeVideo', () => {
	it('says why, plainly', () => {
		assert.match(downloadError(403, ''), /administrators/);
		assert.match(downloadError(404, 'not found'), /doesn’t offer downloads yet/);
		assert.match(downloadError(409, ''), /vault is locked/);
		assert.equal(downloadError(409, 'the recording can be downloaded once the session ends'), 'Couldn’t download: the recording can be downloaded once the session ends');
		assert.equal(downloadError(0, 'out of memory'), 'Couldn’t download: out of memory');
		assert.equal(canMakeVideo(), typeof (globalThis as { VideoEncoder?: unknown }).VideoEncoder === 'function');
	});
});

describe('terminalCast', () => {
	it('writes asciicast v2: a header, output and sizes with their times, page by page', async () => {
		const pages: Record<number, EventsPage> = {
			0: { events: [{ t: 0, cols: 100, rows: 30 }, { t: 5, o: bytes('hello ') }, { t: 1250, o: new Uint8Array([0xc3]) }], next: 3, done: false },
			// é split between two events
			3: { events: [{ t: 1260, o: new Uint8Array([0xa9, 0x0a]) }], next: null, done: true },
		};
		const asked: number[] = [];
		const progress: number[] = [];
		const blob = await terminalCast(rec(), async (from) => {
			asked.push(from);
			return pages[from]!;
		}, { onProgress: p => progress.push(p) });
		assert.equal(blob.type, 'application/x-asciicast');
		const lines = (await blob.text()).trimEnd().split('\n').map(l => JSON.parse(l) as unknown);
		assert.deepEqual(lines[0], { version: 2, width: 80, height: 24, timestamp: Date.parse('2026-12-24T23:24:33Z') / 1000, title: 'web-01' });
		assert.deepEqual(lines.slice(1), [[0, 'r', '100x30'], [0.005, 'o', 'hello '], [1.26, 'o', 'é\n']]);
		assert.deepEqual(asked, [0, 3]);
		assert.equal(progress.at(-1), 1);
	});

	it('stops on a page that doesn’t move on, and when cancelled', async () => {
		let calls = 0;
		const blob = await terminalCast(rec(), async () => {
			calls++;
			return { events: [], next: 0, done: false };
		});
		assert.equal(calls, 1);
		assert.equal((await blob.text()).split('\n').filter(Boolean).length, 1);
		const ctrl = new AbortController();
		ctrl.abort();
		await assert.rejects(terminalCast(rec(), async () => ({ events: [], next: null, done: true }), { signal: ctrl.signal }), { name: 'AbortError' });
	});
});

// ---- desktop ----

class Img {
	closed = false;
	name: string;
	constructor(name: string) {
		this.name = name;
	}

	close() {
		this.closed = true;
	}
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff]);
const pic = (id: number) => new Uint8Array([...JPEG, id]);
const screen = (t: number, w = 800, h = 600): PictureEvent => ({ t, k: 'screen', w, h, img: pic(t / 100) });
const tiles = (t: number): PictureEvent => ({ t, k: 'tiles', x: 64, y: 0, w: 64, h: 64, img: pic(t / 100) });
const place = (t: number, x: number): PictureEvent => ({ t, k: 'place', x, y: 0 });

const fakeDecoder = (fail = new Set<number>()): PictureDecoder<Img> => ({
	decode: async (b) => {
		const id = b[b.length - 1]!;
		if (fail.has(id)) throw new Error('not an image');
		return new Img(`i${id}`);
	},
});

class Surface implements DesktopSurface<Img> {
	log: string[] = [];
	screen(w: number, h: number) {
		this.log.push(`screen ${w}x${h}`);
	}

	draw(img: Img, x: number, y: number) {
		this.log.push(`draw ${img.name} ${x},${y}`);
		img.close();
	}

	pointer() {}
	place(x: number) {
		this.log.push(`place ${x}`);
	}
}

/** Notes each frame with what was drawn on the surface by then. */
class Encoder implements VideoEncoderSink {
	frames: string[] = [];
	started = '';
	cancelled = false;
	finished = false;
	private readonly surface: Surface;
	constructor(surface: Surface) {
		this.surface = surface;
	}

	async start(w: number, h: number) {
		this.started = `${w}x${h}`;
	}

	async frame(at: number, dur: number) {
		this.frames.push(`${at}+${dur} after ${this.surface.log.at(-1)}`);
	}

	async finish() {
		this.finished = true;
		return new Blob(['video'], { type: 'video/webm' });
	}

	async cancel() {
		this.cancelled = true;
	}
}

const source = (parts: PicturesPage[]) => {
	const asked: string[] = [];
	return {
		asked,
		pictures: async (q: PictureQuery): Promise<PicturesPage> => {
			const from = 'from' in q ? q.from : 0;
			asked.push(`from=${from}`);
			return parts[from]!;
		},
	};
};
const page = (events: PictureEvent[], next: number | null, o: Partial<PicturesPage> = {}): PicturesPage =>
	({ version: 1, events, next, done: next === null, gaps: [], dropped: 0, ...o });

describe('desktopVideo', () => {
	it('starts with the first picture at 0, makes a frame whenever time moves on, and shows the last to the end', async () => {
		const surface = new Surface();
		const encoder = new Encoder(surface);
		const src = source([
			page([screen(1200), place(1200, 5), tiles(2000)], 1),
			page([place(2030, 6), tiles(4000)], null),
		]);
		const progress: number[] = [];
		const res = await desktopVideo({ durationMs: 6000 }, src.pictures, surface, fakeDecoder(), encoder, { onProgress: p => progress.push(p) });
		assert.equal(encoder.started, '800x600');
		assert.deepEqual(encoder.frames, [
			'0+2000 after place 5',
			// the pointer moved 30 ms after the tiles: in the same frame
			'2000+2000 after place 6',
			'4000+2000 after draw i40 64,0',
		]);
		assert.deepEqual(src.asked, ['from=0', 'from=1']);
		assert.equal(await res.video.text(), 'video');
		assert.equal(res.gaps, 0);
		assert.equal(progress.at(-1), 1);
		assert.ok(MIN_FRAME_MS > 30);
	});

	it('counts gaps and pictures that can’t be shown, and goes on', async () => {
		const surface = new Surface();
		const encoder = new Encoder(surface);
		const src = source([page([screen(0), tiles(1000)], null, {
			gaps: [{ fromPart: 2, toPart: 3, fromT: 500, toT: 900, reason: 'missing' }], dropped: 1,
		})]);
		const res = await desktopVideo({ durationMs: 1000 }, src.pictures, surface, fakeDecoder(new Set([10])), encoder);
		assert.equal(res.gaps, 1);
		assert.equal(res.badPictures, 2);
		// the tiles at 1000 couldn't be decoded: the screen stays as it was
		assert.deepEqual(encoder.frames, ['0+1000 after draw i0 0,0', `1000+${MIN_FRAME_MS} after draw i0 0,0`]);
	});

	it('closes the images it decoded when cancelled midway', async () => {
		const made: Img[] = [];
		const decoder: PictureDecoder<Img> = { decode: async (b) => {
			const img = new Img(`i${b[b.length - 1]}`);
			made.push(img);
			return img;
		} };
		const ctrl = new AbortController();
		const surface = new Surface();
		const encoder = new Encoder(surface);
		encoder.frame = async () => {
			ctrl.abort();
		};
		const src = source([page([screen(0), tiles(1000), tiles(1100), tiles(1200), tiles(1300)], null)]);
		await assert.rejects(desktopVideo({ durationMs: 2000 }, src.pictures, surface, decoder, encoder, { signal: ctrl.signal }), { name: 'AbortError' });
		await new Promise(done => setImmediate(done));
		assert.ok(made.length > 1);
		assert.ok(made.every(i => i.closed), 'every decoded image is closed');
		assert.equal(encoder.cancelled, true);
	});

	it('throws away what it made when there is no picture, the format is unknown, or it is cancelled', async () => {
		for (const [pages, signal] of [
			[[page([place(0, 1)], null)], undefined],
			[[page([screen(0)], null, { version: 2 })], undefined],
			[[page([screen(0)], null)], AbortSignal.abort()],
		] as const) {
			const surface = new Surface();
			const encoder = new Encoder(surface);
			await assert.rejects(desktopVideo({ durationMs: 1000 }, source([...pages]).pictures, surface, fakeDecoder(), encoder, { signal }));
			assert.equal(encoder.cancelled, true);
			assert.equal(encoder.finished, false);
		}
	});
});

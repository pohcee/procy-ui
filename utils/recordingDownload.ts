/**
 * Downloading a recording (administrators; POST /recordings/{id}/download puts it in the audit log first). The page
 * makes the file from the replay it already loads:
 * - a terminal's as an asciinema v2 .cast (https://docs.asciinema.org/manual/asciicast/v2/) from /events: what
 *   appeared on the screen, with its times and the terminal's sizes, as text;
 * - a remote desktop's as a video from /pictures: each picture drawn as in the player, then a frame of the screen
 *   (and the pointer) given to an encoder with its time, so making it doesn't take as long as the recording.
 * Pure, with the network, the images and the encoder given, so tests run in node (utils/desktopVideo.ts is the
 * browser's encoder).
 */

import type { DecodedImage, DesktopSurface, PictureDecoder, PictureEvent, PictureQuery, PicturesPage, PictureType } from './desktopReplay.ts';
import { PICTURES_VERSION } from './desktopReplay.ts';
import { t } from './i18n.ts';
import type { EventsPage, Recording } from './recordings.ts';

export type DownloadFormat = 'cast' | 'webm';

/** The file a recording is downloaded as: what the server expects in POST /recordings/{id}/download. */
export const downloadFormat = (r: Pick<Recording, 'kind'>): DownloadFormat => (r.kind === 'desktop' ? 'webm' : 'cast');

/** Whether this browser can encode video at all (WebCodecs): needed for a desktop's. */
export const canMakeVideo = (): boolean => typeof (globalThis as { VideoEncoder?: unknown }).VideoEncoder === 'function';

/**
 * Why a download didn't happen, plainly. `status`: the server's answer to POST /download or a page of the replay;
 * `reason`: its message, or the error's.
 */
export const downloadError = (status: number, reason: string): string => {
	if (status === 403) return t('Only administrators can download recordings.');
	if (status === 404) return t('Couldn’t download: this server doesn’t offer downloads yet, or the recording was deleted.');
	if (status === 409 && !reason) return t('Couldn’t download: the vault is locked. An administrator can unlock it.');
	return t('Couldn’t download: {reason}', { reason: reason || t('unknown error') });
};

/** Not while it is still being made: the file would end where the recording is now. */
export const canDownload = (r: Pick<Recording, 'state'>): boolean => r.state !== 'recording';

const two = (n: number) => String(n).padStart(2, '0');

/** procy-<device>-<started, local time>.<ext>: letters, digits, dots and dashes only. */
export const downloadFileName = (r: Pick<Recording, 'kind' | 'clientName' | 'clientId' | 'startedAt' | 'id'>): string => {
	const device = (r.clientName || r.clientId || 'recording').replace(/[^\w.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60) || 'recording';
	const d = r.startedAt ? new Date(r.startedAt) : null;
	const when = d && !Number.isNaN(d.getTime())
		? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}`
		: r.id.slice(0, 12);
	return `procy-${device}-${when}.${downloadFormat(r)}`;
};

/** Says how far it is: 0 to 1. */
export type Progress = (share: number) => void;

const share = (t: number, duration: number) => (duration > 0 ? Math.min(1, Math.max(0, t / duration)) : 0);

const aborted = (signal?: AbortSignal) => {
	// Never shown: a cancelled download says nothing.
	if (signal?.aborted) throw new DOMException('cancelled', 'AbortError'); // i18n-ignore
};

// ---- a terminal: asciicast v2 ----

const seconds = (ms: number) => Math.round(ms) / 1000;

/** The .cast of a terminal's recording, page by page from `events` (GET /recordings/{id}/events?from=). */
export async function terminalCast(
	r: Pick<Recording, 'cols' | 'rows' | 'startedAt' | 'clientName' | 'clientId' | 'durationMs'>,
	events: (from: number, signal?: AbortSignal) => Promise<EventsPage>,
	o: { onProgress?: Progress; signal?: AbortSignal } = {},
): Promise<Blob> {
	const started = r.startedAt ? Date.parse(r.startedAt) : Number.NaN;
	const header: Record<string, unknown> = { version: 2, width: r.cols, height: r.rows };
	if (Number.isFinite(started)) header.timestamp = Math.floor(started / 1000);
	header.title = r.clientName || r.clientId;
	const lines = [JSON.stringify(header)];
	// Output is bytes; a character can be split between two events.
	const text = new TextDecoder('utf-8');
	let last = 0;
	let from = 0;
	for (;;) {
		aborted(o.signal);
		const page = await events(from, o.signal);
		for (const e of page.events) {
			last = e.t;
			if ('o' in e) {
				const s = text.decode(e.o, { stream: true });
				if (s) lines.push(JSON.stringify([seconds(e.t), 'o', s]));
			}
			else {
				lines.push(JSON.stringify([seconds(e.t), 'r', `${e.cols}x${e.rows}`]));
			}
		}
		o.onProgress?.(share(last, r.durationMs));
		// A page that doesn't move on ends it rather than asking for it again forever.
		if (page.done || page.next === null || (page.next <= from && !page.events.length)) break;
		from = page.next;
	}
	const rest = text.decode();
	if (rest) lines.push(JSON.stringify([seconds(last), 'o', rest]));
	o.onProgress?.(1);
	return new Blob([`${lines.join('\n')}\n`], { type: 'application/x-asciicast' });
}

// ---- a remote desktop: a video ----

/** The frames of the video go to it: the screen as drawn now, shown from `atMs` for `forMs`. */
export interface VideoEncoderSink {
	/** Called once, at the first whole picture, with the screen's size. */
	start(w: number, h: number): Promise<void>;
	frame(atMs: number, forMs: number): Promise<void>;
	finish(): Promise<Blob>;
	/** Throws away what was made (cancelled, or failed). */
	cancel(): Promise<void>;
}

/** Frames come at most this often: a pointer that moves draws many events close together. */
export const MIN_FRAME_MS = 100;
/** Images decoded ahead of the one drawn. */
const DECODE_AHEAD = 8;

const imageOf = (e: PictureEvent): { bytes: Uint8Array; type: PictureType } | null => {
	if (e.k === 'screen' || e.k === 'tiles') return { bytes: e.img, type: 'image/jpeg' };
	if (e.k === 'pointer' && e.img) return { bytes: e.img, type: 'image/png' };
	return null;
};

export interface DesktopVideoResult {
	video: Blob;
	/** Parts of the recording that couldn't be had (missing, changed or unreadable): the screen stays as it was. */
	gaps: number;
	/** Pictures that couldn't be shown. */
	badPictures: number;
}

/**
 * The video of a desktop's recording, from the start: every event drawn on `surface` in order, a frame whenever time
 * moves on (at most every MIN_FRAME_MS), the last shown until the recording's end. Before the first whole picture
 * there is nothing to show: the video starts with it, at 0.
 */
export async function desktopVideo<I extends DecodedImage>(
	r: Pick<Recording, 'durationMs'>,
	pictures: (q: PictureQuery, signal?: AbortSignal) => Promise<PicturesPage>,
	surface: DesktopSurface<I>,
	decoder: PictureDecoder<I>,
	encoder: VideoEncoderSink,
	o: { onProgress?: Progress; signal?: AbortSignal } = {},
): Promise<DesktopVideoResult> {
	let started = false;
	let size: { w: number; h: number } | null = null;
	/** The time of the screen as drawn, not yet given as a frame. */
	let frameAt = 0;
	/** Where that frame starts in the video: frameAt, but 0 for the first picture. */
	let frameFrom = 0;
	let latest = 0;
	let badPictures = 0;
	const gapParts = new Set<number>();
	/** Images being decoded for the page drawn now: closed if it stops before drawing them. */
	let decodes = new Map<number, Promise<I | null>>();
	try {
		let q: PictureQuery = { from: 0 };
		for (;;) {
			aborted(o.signal);
			const page = await pictures(q, o.signal);
			if (page.version !== PICTURES_VERSION) throw new Error(t('This recording is in a newer format than this page knows. Reload the page and try again.'));
			badPictures += page.dropped;
			for (const g of page.gaps) gapParts.add(g.fromPart);
			// Decoding a few ahead while drawing in order.
			decodes = new Map<number, Promise<I | null>>();
			const decodeAt = (i: number) => {
				const e = page.events[i];
				const image = e && imageOf(e);
				if (!image || decodes.has(i)) return;
				decodes.set(i, decoder.decode(image.bytes, image.type).then(img => img, () => null));
			};
			for (let i = 0; i < page.events.length; i++) {
				for (let j = i; j < Math.min(page.events.length, i + DECODE_AHEAD); j++) decodeAt(j);
				const e = page.events[i]!;
				if (started && e.t - frameAt >= MIN_FRAME_MS) {
					await encoder.frame(frameFrom, e.t - frameFrom);
					frameAt = frameFrom = e.t;
					o.onProgress?.(share(e.t, r.durationMs));
				}
				const pending = decodes.get(i);
				decodes.delete(i);
				const img = pending ? await pending : null;
				if (pending && !img) badPictures++;
				if (o.signal?.aborted) img?.close();
				aborted(o.signal);
				if (e.t > latest) latest = e.t;
				switch (e.k) {
					case 'screen':
						if (!started) {
							await encoder.start(e.w, e.h);
							started = true;
							// The first picture is shown from the start.
							frameAt = e.t;
							frameFrom = 0;
						}
						size = { w: e.w, h: e.h };
						surface.screen(e.w, e.h);
						if (img) surface.draw(img, 0, 0);
						break;
					case 'tiles':
						if (img && size) surface.draw(img, e.x, e.y);
						else img?.close();
						break;
					case 'pointer':
						surface.pointer(img, e.x, e.y);
						break;
					case 'place':
						surface.place(e.x, e.y);
						break;
				}
			}
			const stuck = 'from' in q && page.next !== null && page.next <= q.from && !page.events.length;
			if (page.done || page.next === null || stuck) break;
			q = { from: page.next };
		}
		if (!started) throw new Error(t('There is no picture in this recording to make a video of.'));
		const end = Math.max(r.durationMs, latest);
		await encoder.frame(frameFrom, Math.max(MIN_FRAME_MS, end - frameFrom));
		const video = await encoder.finish();
		o.onProgress?.(1);
		return { video, gaps: gapParts.size, badPictures };
	}
	catch (e) {
		for (const d of decodes.values()) void d.then(img => img?.close());
		decodes.clear();
		await encoder.cancel().catch(() => {});
		throw e;
	}
}

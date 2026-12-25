/**
 * The browser's side of downloading a remote desktop's recording as a video (utils/recordingDownload.ts): the screen
 * and pointer canvases of the player, not shown, put together on a third canvas whose frames WebCodecs encodes (VP9,
 * else VP8) into a WebM file (mediabunny). Each frame has the time it was on the screen, so making the video takes
 * as long as decoding and encoding the pictures, not as long as the recording.
 */

import { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Output, QUALITY_MEDIUM, WebMOutputFormat } from 'mediabunny';
import type { VideoEncoderSink } from './recordingDownload.ts';
import { ReplayCanvas } from './desktopReplayCanvas.ts';
import { t } from './i18n.ts';

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

/** The surface to draw the recording on, and the encoder that takes frames of it. */
export function videoMaker(): { surface: ReplayCanvas; encoder: VideoEncoderSink; dispose: () => void } {
	const screen = document.createElement('canvas');
	const pointer = document.createElement('canvas');
	const frame = document.createElement('canvas');
	const surface = new ReplayCanvas(screen, pointer);
	const ctx = frame.getContext('2d', { alpha: false });
	let output: Output<WebMOutputFormat, BufferTarget> | null = null;
	let source: CanvasSource | null = null;

	/** The screen and the pointer on the frame, the screen contained in it if its size changed since the start. */
	const compose = () => {
		if (!ctx) return;
		const w = screen.width || frame.width;
		const h = screen.height || frame.height;
		const scale = Math.min(frame.width / w, frame.height / h);
		const dw = Math.round(w * scale);
		const dh = Math.round(h * scale);
		const x = Math.floor((frame.width - dw) / 2);
		const y = Math.floor((frame.height - dh) / 2);
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, frame.width, frame.height);
		ctx.drawImage(screen, x, y, dw, dh);
		ctx.drawImage(pointer, x, y, dw, dh);
	};

	const encoder: VideoEncoderSink = {
		async start(w, h) {
			frame.width = even(w);
			frame.height = even(h);
			const codec = await getFirstEncodableVideoCodec(['vp9', 'vp8'], { width: frame.width, height: frame.height });
			if (!codec) throw new Error(t('This browser can’t make a WebM video. Try a recent Chrome, Edge or Firefox.'));
			output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
			source = new CanvasSource(frame, { codec, quality: QUALITY_MEDIUM, keyFrameInterval: 5 });
			output.addVideoTrack(source);
			await output.start();
		},
		async frame(atMs, forMs) {
			compose();
			await source!.add(atMs / 1000, forMs / 1000);
		},
		async finish() {
			await output!.finalize();
			const buffer = output!.target.buffer;
			if (!buffer) throw new Error(t('The video couldn’t be made.'));
			return new Blob([buffer], { type: 'video/webm' });
		},
		async cancel() {
			if (output && output.state !== 'finalized' && output.state !== 'canceled') await output.cancel();
		},
	};

	return {
		surface,
		encoder,
		dispose: () => {
			surface.dispose();
			for (const c of [screen, pointer, frame]) c.width = c.height = 0;
		},
	};
}

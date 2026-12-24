/**
 * The browser side of desktop replay (utils/desktopReplay.ts): two canvases, the screen and the pointer above it, and
 * the decoder. Images are decoded only as images, by createImageBitmap from a Blob with the JPEG or PNG type; every
 * bitmap is closed once drawn, and the pointer's when it is replaced or the player goes.
 */

import type { DesktopSurface, PictureDecoder, PictureType } from './desktopReplay.ts';

export const bitmapDecoder: PictureDecoder<ImageBitmap> = {
	decode: (bytes: Uint8Array, type: PictureType) => createImageBitmap(new Blob([bytes as BlobPart], { type })),
};

export class ReplayCanvas implements DesktopSurface<ImageBitmap> {
	private readonly screenCanvas: HTMLCanvasElement;
	private readonly pointerCanvas: HTMLCanvasElement;
	private readonly screenCtx: CanvasRenderingContext2D | null;
	private readonly pointerCtx: CanvasRenderingContext2D | null;
	private shape: ImageBitmap | null = null;
	private hotspot = { x: 0, y: 0 };
	private at: { x: number; y: number } | null = null;

	constructor(screen: HTMLCanvasElement, pointer: HTMLCanvasElement) {
		this.screenCanvas = screen;
		this.pointerCanvas = pointer;
		this.screenCtx = screen.getContext('2d', { alpha: false });
		this.pointerCtx = pointer.getContext('2d');
	}

	screen(w: number, h: number): void {
		for (const c of [this.screenCanvas, this.pointerCanvas]) {
			if (c.width !== w) c.width = w;
			if (c.height !== h) c.height = h;
		}
		if (this.screenCtx) {
			this.screenCtx.fillStyle = '#000';
			this.screenCtx.fillRect(0, 0, w, h);
		}
		this.drawPointer();
	}

	draw(img: ImageBitmap, x: number, y: number): void {
		this.screenCtx?.drawImage(img, x, y);
		img.close();
	}

	pointer(img: ImageBitmap | null, hotspotX: number, hotspotY: number): void {
		if (this.shape !== img) this.shape?.close();
		this.shape = img;
		this.hotspot = { x: hotspotX, y: hotspotY };
		this.drawPointer();
	}

	place(x: number, y: number): void {
		this.at = { x, y };
		this.drawPointer();
	}

	dispose(): void {
		this.shape?.close();
		this.shape = null;
	}

	private drawPointer(): void {
		const ctx = this.pointerCtx;
		if (!ctx) return;
		ctx.clearRect(0, 0, this.pointerCanvas.width, this.pointerCanvas.height);
		if (this.shape && this.at) ctx.drawImage(this.shape, this.at.x - this.hotspot.x, this.at.y - this.hotspot.y);
	}
}

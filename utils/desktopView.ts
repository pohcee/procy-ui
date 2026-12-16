/**
 * Where a remote desktop's picture is on the screen: its size, scale and position. Pure functions, tested in
 * tests/desktopView.test.ts. All lengths are CSS pixels; the desktop's own pixels are the picture's.
 */
import type { Point } from './terminalTouch.ts';
import { fixedSize } from './preferences.ts';

export interface Size { width: number; height: number }

/** A picture on the screen: `x` and `y` is where its top left corner is. */
export interface View { scale: number; x: number; y: number }

/** Windows is hardly usable on a narrower desktop, so a phone shows a wider one, scaled down. */
export const MIN_DESKTOP_WIDTH = 800;
/** How far a phone can zoom in, relative to the whole desktop and to its own pixels. */
const MAX_ZOOM = 5;

/** The size to ask for. Null while the window has none, as in a hidden tab. */
export const wantedSize = (area: Size, size: string): Size | null => {
	const fixed = fixedSize(size);
	if (fixed) return fixed;
	if (area.width < 50 || area.height < 50) return null;
	const grow = Math.max(1, MIN_DESKTOP_WIDTH / area.width);
	// RDP wants an even width.
	return { width: Math.round(area.width * grow) & ~1, height: Math.round(area.height * grow) };
};

/** The scale that shows all of the picture. A little more or less than 1 would only blur it. */
export const fitScale = (area: Size, picture: Size): number => {
	if (!picture.width || !picture.height || !area.width || !area.height) return 1;
	const scale = Math.min(area.width / picture.width, area.height / picture.height);
	const spare = 1 - scale;
	return Math.abs(spare) * picture.width < 2 && Math.abs(spare) * picture.height < 2 ? 1 : scale;
};

/** No empty border where the picture could be; in the middle where it is smaller than the area. */
export const clampView = (area: Size, picture: Size, view: View): View => {
	const along = (room: number, length: number, at: number) =>
		(length <= room ? (room - length) / 2 : Math.min(0, Math.max(room - length, at)));
	return {
		scale: view.scale,
		x: along(area.width, picture.width * view.scale, view.x),
		y: along(area.height, picture.height * view.scale, view.y),
	};
};

/** Zooms to a scale, with the point under the fingers staying where it is. */
export const zoomTo = (area: Size, picture: Size, view: View, scale: number, at: Point): View => {
	const least = fitScale(area, picture);
	const next = Math.min(Math.max(least, 1) * MAX_ZOOM, Math.max(least, scale));
	const factor = next / view.scale;
	return clampView(area, picture, { scale: next, x: at.x - (at.x - view.x) * factor, y: at.y - (at.y - view.y) * factor });
};

/** Moves the picture so that a point of the desktop can be seen, with some room around it. */
export const showPoint = (area: Size, picture: Size, view: View, point: Point, margin = 40): View => {
	const move = (room: number, at: number) => {
		const edge = Math.min(margin, room / 4);
		return at < edge ? edge - at : at > room - edge ? room - edge - at : 0;
	};
	return clampView(area, picture, {
		scale: view.scale,
		x: view.x + move(area.width, view.x + point.x * view.scale),
		y: view.y + move(area.height, view.y + point.y * view.scale),
	});
};

/** The desktop's pixel at a point of the area, which is never outside of the desktop. */
export const toDesktop = (picture: Size, view: View, at: Point): Point => ({
	x: Math.max(0, Math.min(picture.width - 1, Math.floor((at.x - view.x) / view.scale))),
	y: Math.max(0, Math.min(picture.height - 1, Math.floor((at.y - view.y) / view.scale))),
});

/** Whether some of the picture is outside of the area, so that moving it does something. */
export const overflows = (area: Size, picture: Size, view: View): boolean =>
	picture.width * view.scale > area.width + 1 || picture.height * view.scale > area.height + 1;

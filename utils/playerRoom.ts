/** How high a recording's picture can be so that the player fits in the window, controls included. All in pixels. */
export interface PlayerSurroundings {
	/** Of the part of the window the page scrolls in. */
	view: number;
	/** From the top of the page to the top of the player. */
	above: number;
	/** The page's space under the player. */
	below: number;
	/** The player without its picture: title, time line, buttons, notes. */
	controls: number;
}

/** Kept free around a player that fills the window. */
const EDGE = 12;
/** With less room than this under what is above the player, the page scrolls a little instead. */
const GOOD = 280;
const LEAST = 120;

export const playerRoom = ({ view, above, below, controls }: PlayerSurroundings): number => {
	const whole = view - controls - 2 * EDGE;
	const left = view - above - below - controls;
	return Math.floor(Math.max(LEAST, Math.min(whole, Math.max(left, GOOD))));
};

/** Cells of the terminal font are at most this much higher than its size. */
const LINE = 1.2;
/** The font size at which `rows` lines fit in `height`: never larger than the user's, nor too small to read. */
export const fittingFontSize = (size: number, rows: number, height: number, smallest = 8): number =>
	Math.min(size, Math.max(smallest, Math.floor(height / (Math.max(1, rows) * LINE))));

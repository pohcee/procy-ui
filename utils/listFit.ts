/**
 * Every row of a list is one line, and the columns fit the width of the list: the longest values are cut off with "…"
 * until they do. The whole text shows on hover, focus or tap (utils/longText.ts). These are the DOM-free parts; the
 * measuring is in plugins/listScroll.client.ts and the look in assets/css/listScroll.css.
 */

export interface Column {
	/** What its longest value and its heading need, in pixels. */
	width: number;
	/** Never cut off: buttons, and values that must be read at a glance (`data-keep`). */
	keep: boolean;
	/** The one that says what the row is. It keeps more of its text than the others: NAME_SHARE times as much. */
	name?: boolean;
}

export const NAME_SHARE = 1.5;

/** Below this nothing of a value is left to read. A list that needs more room than that (a phone) scrolls sideways. */
export const MIN_CELL = 64;

/**
 * The widest a cell may be for all columns to fit, or null when they fit as they are. One limit for all columns, so
 * that only the longest ones give up room and a short value is never cut off for a long one. The name column may be
 * NAME_SHARE times as wide.
 */
export function cellLimit(columns: Column[], available: number, min = MIN_CELL): number | null {
	const total = columns.reduce((sum, c) => sum + c.width, 0);
	if (total <= available) return null;
	let room = available - columns.reduce((sum, c) => sum + (c.keep ? c.width : 0), 0);
	const rest = columns.filter(c => !c.keep)
		.map(({ width, name }) => ({ width, share: name ? NAME_SHARE : 1 }))
		.sort((a, b) => a.width / a.share - b.width / b.share);
	let shares = rest.reduce((sum, c) => sum + c.share, 0);
	for (const { width, share } of rest) {
		const limit = room / shares;
		if (width > limit * share) return Math.max(min, Math.floor(limit));
		room -= width;
		shares -= share;
	}
	return min;
}

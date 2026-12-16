/**
 * Long text stays on one line and ends in "…" (Tailwind's `truncate` or `line-clamp-*`), and the whole text shows
 * on hover, on keyboard focus, or on a tap. components/app/AppLongTextTip.vue does the showing for every such
 * element in the app, so a place with long text only needs the class. These are its DOM-free parts.
 */

interface Extent { width: number; height: number }
interface Box extends Extent { left: number; top: number }

type Measured = Pick<HTMLElement, 'scrollWidth' | 'clientWidth' | 'scrollHeight' | 'clientHeight'>;
type ClipStyle = Pick<CSSStyleDeclaration, 'textOverflow' | 'webkitLineClamp'>;

/** Text is hidden behind an ellipsis right now: the same element with room to spare needs no tip. */
export function isCutOff(el: Measured, style: () => ClipStyle): boolean {
	const wide = el.scrollWidth > el.clientWidth;
	const tall = el.scrollHeight > el.clientHeight;
	// Measure first: the style is only worth reading for the few elements that overflow.
	if (!wide && !tall) return false;
	const { textOverflow, webkitLineClamp } = style();
	if (wide && textOverflow === 'ellipsis') return true;
	return tall && !!webkitLineClamp && webkitLineClamp !== 'none';
}

const squash = (text: string) => text.replace(/\s+/g, ' ').trim();

/** What the element's own `title` adds to its text; '' when it only repeats the text. */
export function extraHint(text: string, title: string | null | undefined): string {
	return title && squash(title) !== squash(text) ? title.trim() : '';
}

/** Above the text and lined up with its start; below when there is no room above. Always inside the window. */
export function placeTip(anchor: Box, tip: Extent, view: Extent, gap = 6, margin = 8): { left: number; top: number } {
	const clamp = (value: number, max: number) => Math.max(margin, Math.min(value, max));
	const above = anchor.top - gap - tip.height;
	const below = anchor.top + anchor.height + gap;
	return {
		left: clamp(anchor.left, view.width - tip.width - margin),
		top: above >= margin ? above : clamp(below, view.height - tip.height - margin),
	};
}

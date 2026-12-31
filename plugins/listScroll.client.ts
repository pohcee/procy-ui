import type { ObjectDirective } from 'vue';
import { cellLimit } from '~/utils/listFit';

/**
 * v-list-scroll: the one size limit for lists and tables. Every list that grows with the data gets it on the element
 * around its rows (the `<ul>`, or the `<div>` around a `<table>`), so that a long list scrolls inside its card and
 * never makes the page long. Headers, filters and pagers stay outside of it. The look is in assets/css/listScroll.css;
 * tests/listScroll.test.ts fails when a table goes without.
 *
 * A table in it also fits the width: each row is one line, and the longest values end in "…" (utils/listFit.ts), with
 * the whole text on hover. Its cells need no classes for that. Buttons in the last column are never cut off; put
 * `data-keep` on the `<td>` of any other value that must be read at a glance, and only then. The name of the row (the
 * first column) keeps more of its text than the rest; `data-wide` on a `<td>` gives its column the same.
 *
 * Give a paged list its page number (`v-list-scroll="page"`): it goes back to the top when that changes.
 */
type Watched = HTMLElement & { listScroll?: { measure: () => void; stop: () => void } };

/** Cells that are never cut off. The same as in assets/css/listScroll.css. */
const KEEP = '[data-keep], :last-child:has(button)';
/** The name of the row: the first column, or the one after the checkboxes; and columns marked data-wide. */
const NAME = '[data-wide], :first-child:not(:has(input)), :first-child:has(input) + td';

/** Sets how wide a cell may be, so that the columns fit the list. */
function fit(el: HTMLElement) {
	const table = el.firstElementChild;
	if (!(table instanceof HTMLTableElement) || !el.clientWidth) return;
	const rows = [...table.tBodies].flatMap(body => [...body.rows]).filter(row => !row.querySelector(':scope > [colspan]'));
	const heads = [...(table.tHead?.rows ?? [])].at(-1)?.cells ?? rows[0]?.cells;
	if (!heads) return;
	// As wide as it wants to be, for the time of measuring: nothing is painted in between.
	const { scrollLeft } = el;
	table.dataset.measuring = '';
	const columns = [...heads].map((head, i) => ({
		width: head.getBoundingClientRect().width,
		keep: rows.some(row => row.cells[i]?.matches(KEEP)),
		name: rows.some(row => row.cells[i]?.matches(NAME)),
	}));
	delete table.dataset.measuring;
	const limit = cellLimit(columns, el.clientWidth);
	const value = limit === null ? 'none' : `${limit}px`;
	if (table.style.getPropertyValue('--cell-max') !== value) table.style.setProperty('--cell-max', value);
	el.scrollLeft = scrollLeft;
}

const listScroll: ObjectDirective<Watched, unknown> = {
	mounted(el) {
		el.dataset.listScroll = '';
		// A list that brings its own tab stop keeps it.
		const ownTabStop = el.hasAttribute('tabindex');
		const mark = () => {
			const scrolls = el.scrollHeight - el.clientHeight > 1;
			el.toggleAttribute('data-more', scrolls && el.scrollTop + el.clientHeight < el.scrollHeight - 4);
			// Room for the scrollbars, which the fade at the end leaves alone.
			el.style.setProperty('--list-bar-x', `${el.offsetHeight - el.clientHeight}px`);
			el.style.setProperty('--list-bar-y', `${el.offsetWidth - el.clientWidth}px`);
			// The keyboard can scroll it too.
			if (!ownTabStop) {
				if (scrolls) el.tabIndex = 0;
				else el.removeAttribute('tabindex');
			}
		};
		const measure = () => {
			fit(el);
			mark();
		};
		const resized = new ResizeObserver(measure);
		const observe = () => {
			resized.disconnect();
			resized.observe(el);
			// The table (or the last row) changes size when rows do.
			if (el.firstElementChild) resized.observe(el.firstElementChild);
			if (el.lastElementChild) resized.observe(el.lastElementChild);
		};
		const changed = new MutationObserver(() => {
			observe();
			measure();
		});
		el.addEventListener('scroll', mark, { passive: true });
		changed.observe(el, { childList: true, characterData: true, subtree: true });
		observe();
		measure();
		el.listScroll = {
			measure,
			stop: () => {
				el.removeEventListener('scroll', mark);
				resized.disconnect();
				changed.disconnect();
			},
		};
	},
	updated(el, { value, oldValue }) {
		if (value !== oldValue) el.scrollTop = 0;
		el.listScroll?.measure();
	},
	unmounted(el) {
		el.listScroll?.stop();
	},
};

export default defineNuxtPlugin(({ vueApp }) => {
	vueApp.directive('list-scroll', listScroll);
});

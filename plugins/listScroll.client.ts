import type { ObjectDirective } from 'vue';

/**
 * v-list-scroll: the one size limit for lists and tables. Every list that grows with the data gets it on the element
 * around its rows (the `<ul>`, or the `<div>` around a `<table>`), so that a long list scrolls inside its card and
 * never makes the page long. Headers, filters and pagers stay outside of it. The look is in assets/css/listScroll.css;
 * tests/listScroll.test.ts fails when a table goes without.
 *
 * Give a paged list its page number (`v-list-scroll="page"`): it goes back to the top when that changes.
 */
type Watched = HTMLElement & { listScroll?: { measure: () => void; stop: () => void } };

const listScroll: ObjectDirective<Watched, unknown> = {
	mounted(el) {
		el.dataset.listScroll = '';
		// A list that brings its own tab stop keeps it.
		const ownTabStop = el.hasAttribute('tabindex');
		const measure = () => {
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
		el.addEventListener('scroll', measure, { passive: true });
		changed.observe(el, { childList: true, subtree: true });
		observe();
		measure();
		el.listScroll = {
			measure,
			stop: () => {
				el.removeEventListener('scroll', measure);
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

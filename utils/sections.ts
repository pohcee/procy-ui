/**
 * Sections of a page that people can close (components/app/SectionToggle.vue). Which ones are closed is one of the
 * user's preferences: a list of keys, the latest last.
 */

/** More than anyone closes by hand; the oldest go first. */
export const CLOSED_SECTIONS_MAX = 200;
const KEY_MAX = 160;

/** The page and the section. Counts and dates in a title ("Invoices · 3", "3 devices") aren't part of what it is. */
export const sectionKey = (page: string, id: string): string =>
	`${page}:${id.replace(/\s+·.*$/s, '').replace(/\d+/g, '').replace(/\s+/g, ' ').trim()}`.slice(0, KEY_MAX);

export const parseClosedSections = (raw: unknown): string[] =>
	(Array.isArray(raw) ? [...new Set(raw.filter((k): k is string => typeof k === 'string' && !!k && k.length <= KEY_MAX))].slice(-CLOSED_SECTIONS_MAX) : []);

export const withSection = (closed: readonly string[], key: string, open: boolean): string[] => {
	const others = closed.filter(k => k !== key);
	return open ? others : [...others, key].slice(-CLOSED_SECTIONS_MAX);
};

/** Opens the section at or in an element, for links that lead to it. */
export const openSection = (el: Element | null | undefined) => {
	const section = el?.matches('section') ? el : el?.querySelector('section') ?? el?.closest('section');
	section?.dispatchEvent(new CustomEvent('section-open'));
};

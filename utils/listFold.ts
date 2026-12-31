import { t } from '~/utils/i18n';

/**
 * Lists of cards, and tables on a phone: each entry is one line, and a button at its end opens the rest of it.
 * v-list-scroll calls these (plugins/listScroll.client.ts); the look is in assets/css/listScroll.css.
 *
 * An entry (`<li>`) keeps its markup. Its first text becomes the line, cut off with "…". What stands beside it (an
 * icon, a status, buttons) stays, and what stands below it waits until the entry is opened. An entry with a form in it
 * is always open (`data-open-only` hides a part of the line until then). `data-cards` on the list leaves its entries alone.
 */

const ATTRIBUTES = ['data-folded', 'data-row', 'data-line', 'data-rest'];
const TOGGLE = 'data-fold-toggle';
/** Less room than this for the text, and the buttons beside it go below it. */
const MIN_LINE = 130;
/** Below this width a table shows its first two columns, and the rest when a row is opened. */
export const PHONE = 560;

const isToggle = (el: Element) => el.hasAttribute(TOGGLE);
const shown = (el: Element) => getComputedStyle(el).display !== 'none' && !el.classList.contains('sr-only');
const childrenOf = (el: Element) => [...el.children].filter((c): c is HTMLElement => c instanceof HTMLElement || c instanceof SVGElement ? !isToggle(c) && shown(c) : false);
const stacks = (el: Element) => {
	const { display, flexDirection } = getComputedStyle(el);
	return !display.includes('flex') || flexDirection.startsWith('column');
};
const hasText = (el: Element) => el.getAttribute('aria-hidden') !== 'true' && !!el.textContent?.trim() && !el.matches('button, [data-fold-toggle]');

function setToggle(entry: HTMLElement, wanted: boolean, make: () => HTMLElement = () => document.createElement('span')) {
	let holder = [...entry.children].find(isToggle);
	if (!wanted) {
		holder?.remove();
		entry.removeAttribute('data-open');
		return;
	}
	const open = entry.hasAttribute('data-open');
	if (!holder) {
		holder = make();
		holder.setAttribute(TOGGLE, '');
		const button = document.createElement('button');
		button.type = 'button';
		button.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
		button.addEventListener('click', (event) => {
			event.stopPropagation();
			const opened = entry.toggleAttribute('data-open');
			label(button, opened);
		});
		holder.append(button);
		entry.append(holder);
	}
	label(holder.querySelector('button')!, open);
}

function label(button: HTMLButtonElement, open: boolean) {
	const text = open ? t('Hide details') : t('Show details');
	if (button.getAttribute('aria-label') !== text) button.setAttribute('aria-label', text);
	if (button.getAttribute('aria-expanded') !== String(open)) button.setAttribute('aria-expanded', String(open));
}

interface Line { entry: HTMLElement; row: HTMLElement[]; line: HTMLElement; rest: HTMLElement[]; beside: HTMLElement[]; link: boolean }

function plan(entry: HTMLElement): Line | null {
	if (entry.matches('[data-cards]') || entry.querySelector('form, textarea, select, input:not([type="checkbox"])')) return null;
	const row: HTMLElement[] = [];
	const rest: HTMLElement[] = [];
	const beside: HTMLElement[] = [];
	let box = entry;
	const own = entry.matches('button');
	if (own && entry.getAttribute('aria-expanded') === 'true') return null;
	let link = own;
	for (let depth = 0; depth < 4; depth++) {
		const kids = childrenOf(box);
		if (!kids.length) break;
		if (kids.length === 1 && !(stacks(box) && !kids[0]!.children.length)) {
			link ||= kids[0]!.matches('a, button');
			row.push(box);
			box = kids[0]!;
			continue;
		}
		if (stacks(box)) {
			// The entry itself: its first child with text is the line, and an icon above it goes beside it. Stacked text further in runs on in the line.
			const first = kids.findIndex(hasText);
			if (first < 0 || (box !== entry && !link)) break;
			row.push(box);
			rest.push(...kids.slice(first + 1));
			box = kids[first]!;
			continue;
		}
		// A status with its own fixed width can come first: the text is what takes the room that is left.
		const text = kids.find(k => hasText(k) && parseFloat(getComputedStyle(k).flexGrow) > 0) ?? kids.find(hasText);
		if (!text) return null;
		row.push(box);
		beside.push(...kids.filter(k => k !== text && (k.matches('button, a') || k.querySelector('button, a'))));
		// A name that links to the page of the entry: that page has the rest.
		link ||= text.matches('a');
		// An icon, stacked text and a status inside a link of their own: one level further.
		if (!stacks(text) && childrenOf(text).some(k => stacks(k) && k.childElementCount > 1)) {
			box = text;
			continue;
		}
		return { entry, row, line: text, rest, beside, link };
	}
	return row.includes(box) ? null : { entry, row: row.length ? row : [], line: box, rest, beside, link };
}

/** Lists of cards: one line per entry. */
export function foldEntries(list: HTMLElement) {
	// The entries of a list, or of its groups (`<section>`).
	// An entry whose first part is a button that opens the rest does the opening itself: only that button is folded.
	const items = [...list.querySelectorAll<HTMLElement>(':scope > li, :scope > section > ul > li')];
	const entries = items.map(item => item.querySelector<HTMLElement>(':scope > button[aria-expanded]:first-child') ?? item);
	for (const item of items) {
		for (const el of [item, ...item.querySelectorAll<HTMLElement>('[data-folded], [data-row], [data-line], [data-rest]')]) if (el.closest('[data-list-scroll]') === list) for (const a of ATTRIBUTES) el.removeAttribute(a);
	}
	if (list.matches('[data-cards]')) return;
	// First read all of them, then change them: the browser lays the list out only once in between.
	const lines = entries.map(plan);
	entries.forEach((entry, i) => {
		const line = lines[i];
		if (!line) return setToggle(entry, false);
		entry.dataset.folded = '';
		for (const el of line.row) el.dataset.row = '';
		if (line.line !== entry) line.line.dataset.line = '';
		else entry.dataset.line = '';
		for (const el of line.rest) el.dataset.rest = '';
	});
	const cramped = lines.map(line => !!line && !line.link && line.beside.length > 0 && line.line.clientWidth < MIN_LINE && !line.entry.hasAttribute('data-open'));
	lines.forEach((line, i) => {
		if (cramped[i]) for (const el of line!.beside) el.dataset.rest = '';
	});
	const cut = lines.map(line => !!line && (line.entry.hasAttribute('data-open') || line.line.scrollWidth > line.line.clientWidth || !!line.entry.querySelector('[data-rest], [data-open-only]')));
	lines.forEach((line, i) => {
		if (line) setToggle(line.entry, cut[i]! && !line.link && line.line !== line.entry);
	});
}

/** Tables on a phone: the first two columns, the rest under the row when it is opened. True when it did. */
export function foldRows(table: HTMLTableElement, rows: HTMLTableRowElement[], narrow: boolean): boolean {
	const wanted = narrow && rows.some(row => row.cells.length > 2);
	table.toggleAttribute('data-phone', wanted);
	const heads = [...(table.tHead?.rows ?? [])].at(-1)?.cells;
	for (const row of rows) {
		setToggle(row, wanted, () => document.createElement('td'));
		if (!wanted) continue;
		[...row.cells].forEach((cell, i) => {
			const text = heads?.[i]?.textContent?.trim() ?? '';
			if (!isToggle(cell) && cell.dataset.label !== text) cell.dataset.label = text;
		});
	}
	return wanted;
}

/** A tap anywhere on an entry opens or closes it, unless it is on something that does a thing of its own. */
export function tapEntry(event: MouseEvent) {
	if ((event as PointerEvent).pointerType !== 'touch' || !(event.target instanceof Element)) return;
	if (event.target.closest('a, button, input, select, textarea, label, summary, [role="button"]')) return;
	event.target.closest('li[data-folded], [data-phone] > tbody > tr')?.querySelector<HTMLElement>(':scope > [data-fold-toggle] > button')?.click();
}

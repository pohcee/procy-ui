/** Keys a phone's keyboard lacks, sticky Ctrl and Alt, and pasted text. */

export interface Modifiers { ctrl?: boolean; alt?: boolean; shift?: boolean }

export type KeyName
	= | 'Escape' | 'Tab' | 'Enter' | 'Backspace' | 'ArrowUp' | 'ArrowDown' | 'ArrowRight' | 'ArrowLeft' | 'Home' | 'End'
		| 'PageUp' | 'PageDown' | 'Insert' | 'Delete' | `F${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

const ESC = '\x1b';
const CURSOR: Partial<Record<KeyName, string>> = {
	ArrowUp: 'A', ArrowDown: 'B', ArrowRight: 'C', ArrowLeft: 'D', Home: 'H', End: 'F',
};
const SS3: Partial<Record<KeyName, string>> = { F1: 'P', F2: 'Q', F3: 'R', F4: 'S' };
const TILDE: Partial<Record<KeyName, number>> = {
	Insert: 2, Delete: 3, PageUp: 5, PageDown: 6, F5: 15, F6: 17, F7: 18, F8: 19, F9: 20, F10: 21, F11: 23, F12: 24,
};
const PLAIN: Partial<Record<KeyName, string>> = { Escape: ESC, Tab: '\t', Enter: '\r', Backspace: '\x7f' };

/** What a terminal sends for a key. `appCursor`: the program asked for application cursor keys (vim, less). */
export const keySequence = (key: KeyName, mods: Modifiers = {}, appCursor = false): string => {
	const plain = PLAIN[key];
	if (plain !== undefined) {
		if (key === 'Tab' && mods.shift) return `${mods.alt ? ESC : ''}${ESC}[Z`;
		return `${mods.alt ? ESC : ''}${plain}`;
	}
	const mod = 1 + (mods.shift ? 1 : 0) + (mods.alt ? 2 : 0) + (mods.ctrl ? 4 : 0);
	const final = CURSOR[key] ?? SS3[key];
	if (final) {
		if (mod > 1) return `${ESC}[1;${mod}${final}`;
		return `${ESC}${SS3[key] || appCursor ? 'O' : '['}${final}`;
	}
	return `${ESC}[${TILDE[key]}${mod > 1 ? `;${mod}` : ''}~`;
};

/** Ctrl with a character, as a terminal sends it; the character itself where Ctrl means nothing. */
export const controlChar = (ch: string): string => {
	const c = ch.toUpperCase().charCodeAt(0);
	if (ch === ' ' || ch === '2') return '\0';
	if (c >= 64 && c <= 95) return String.fromCharCode(c - 64);
	if (ch === '?' || ch === '8') return '\x7f';
	if (ch === '/' || ch === '7' || ch === '-') return '\x1f';
	const digits: Record<string, string> = { 3: '\x1b', 4: '\x1c', 5: '\x1d', 6: '\x1e' };
	return digits[ch] ?? ch;
};

// eslint-disable-next-line no-control-regex
const CURSOR_KEY = /^\x1b[[O]([ABCDHF])$/;
const CURSOR_NAMES: Record<string, KeyName> = {
	A: 'ArrowUp', B: 'ArrowDown', C: 'ArrowRight', D: 'ArrowLeft', H: 'Home', F: 'End', // i18n-ignore: key names
};

/**
 * Applies the sticky modifiers to what the terminal is about to send. `used` is false when the data wasn't typed
 * (mouse reports, answers to the program), so the modifier stays on for the next key.
 */
export const applySticky = (data: string, mods: Modifiers): { data: string; used: boolean } => {
	if ((!mods.ctrl && !mods.alt) || !data) return { data, used: false };
	const cursor = CURSOR_KEY.exec(data);
	if (cursor) return { data: keySequence(CURSOR_NAMES[cursor[1]!]!, mods), used: true };
	if (data.startsWith(ESC) && data.length > 1) return { data, used: false };
	const [first = '', ...rest] = Array.from(data);
	const ctrl = mods.ctrl ? controlChar(first) : first;
	return { data: `${mods.alt ? ESC : ''}${ctrl}${rest.join('')}`, used: true };
};

/**
 * Answers the terminal gives to a program on its own (device attributes, cursor position, colours, focus). When old
 * output is replayed after a reload, the questions in it were answered long ago, and a second answer would land in the
 * shell as if it had been typed.
 */
export const isTerminalReply = (data: string): boolean =>
	// eslint-disable-next-line no-control-regex
	/^\x1b(\[[?>=]?[\d;]*\$?[cnRty]|\[[IO]$|P|\])/.test(data);

// ---- Paste ----

/**
 * Text as it goes to the shell: line ends as Enter. Control characters are dropped, so that copied text can't end the
 * bracketed paste early and have the rest run as commands.
 */
export const preparePaste = (text: string, bracketed: boolean): string => {
	const clean = text
		.replace(/\r?\n/g, '\r')
		// eslint-disable-next-line no-control-regex
		.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\x80-\x9f]/g, '');
	return bracketed ? `${ESC}[200~${clean}${ESC}[201~` : clean;
};

export const pasteLines = (text: string): number => text.replace(/(\r\n|\r|\n)$/, '').split(/\r\n|\r|\n/).length;

/** Any line break can run what comes before it, also the one at the end of a single line. */
export const needsPasteWarning = (text: string): boolean => /[\r\n]/.test(text);

// ---- Phone keyboards ----

/** The change from one content of the input field to the next: how many characters to delete, then what to type. */
export const inputDelta = (before: string, after: string): { deletes: number; text: string } => {
	const a = Array.from(before);
	const b = Array.from(after);
	let same = 0;
	while (same < a.length && same < b.length && a[same] === b[same]) same++;
	return { deletes: a.length - same, text: b.slice(same).join('') };
};

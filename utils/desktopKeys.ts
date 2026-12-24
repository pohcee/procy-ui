import { t } from './i18n.ts';

/** Keys of a remote desktop as X11 keysyms, which is what guacd takes. Tested in tests/desktopKeys.test.ts. */

export const KEY = {
	BackSpace: 0xFF08, Tab: 0xFF09, Return: 0xFF0D, Escape: 0xFF1B, Home: 0xFF50, Left: 0xFF51, Up: 0xFF52, Right: 0xFF53,
	Down: 0xFF54, PageUp: 0xFF55, PageDown: 0xFF56, End: 0xFF57, Print: 0xFF61, Insert: 0xFF63, F1: 0xFFBE,
	Shift: 0xFFE1, Ctrl: 0xFFE3, Alt: 0xFFE9, Windows: 0xFFEB, Delete: 0xFFFF,
} as const;

export const functionKey = (n: number): number => KEY.F1 + n - 1;

/** The keysym of a character. */
export const keysymOf = (char: string): number => {
	const code = char.codePointAt(0)!;
	if (code === 10 || code === 13) return KEY.Return;
	if (code === 9) return KEY.Tab;
	if (code === 8) return KEY.BackSpace;
	return (code >= 0x20 && code <= 0x7E) || (code >= 0xA0 && code <= 0xFF) ? code : 0x01000000 + code;
};

/** Keys that are pressed in order and released in reverse, such as Ctrl+Alt+Del. */
export interface Chord { label: string; keys: number[] }

export const CTRL_ALT_DEL: Chord = { label: 'Ctrl+Alt+Del', keys: [KEY.Ctrl, KEY.Alt, KEY.Delete] };
export const WINDOWS_KEY: Chord = {
	get label() {
		return t('Windows key');
	},
	keys: [KEY.Windows],
};
/** What a browser or the computer keeps for itself. */
export const CHORDS: Chord[] = [
	CTRL_ALT_DEL,
	WINDOWS_KEY,
	{ label: 'Alt+Tab', keys: [KEY.Alt, KEY.Tab] },
	{ label: 'Alt+F4', keys: [KEY.Alt, functionKey(4)] },
	{ label: 'Windows+L', keys: [KEY.Windows, keysymOf('l')] },
	{ label: 'Ctrl+Shift+Esc', keys: [KEY.Ctrl, KEY.Shift, KEY.Escape] },
	{ label: 'Ctrl+W', keys: [KEY.Ctrl, keysymOf('w')] },
	{ label: 'Ctrl+T', keys: [KEY.Ctrl, keysymOf('t')] },
	{ label: 'Ctrl+N', keys: [KEY.Ctrl, keysymOf('n')] },
	{ label: 'F11', keys: [functionKey(11)] },
	{
		get label() {
			return t('Print screen');
		},
		keys: [KEY.Print],
	},
];

export const isMeta = (keysym: number): boolean => keysym === 0xFFE7 || keysym === 0xFFE8 || keysym === 0xFFEB || keysym === 0xFFEC;

const CMD_LETTERS = new Set(['a', 'c', 'v', 'x', 'z'].map(keysymOf));

/** On a Mac, Command with these letters does what Ctrl does on the desktop. Elsewhere it would be the Windows key. */
export const commandAsCtrl = (mac: boolean, meta: boolean, keysym: number): boolean => mac && meta && CMD_LETTERS.has(keysym);

/**
 * What a phone's keyboard changed in a text field, as characters to erase and to type. Such keyboards don't say which
 * key was pressed, and replace whole words.
 */
export const textChange = (before: string, after: string): { erase: number; insert: string } => {
	const a = [...before];
	const b = [...after];
	let same = 0;
	while (same < a.length && same < b.length && a[same] === b[same]) same++;
	return { erase: a.length - same, insert: b.slice(same).join('') };
};

/** Text for the desktop's clipboard, and from it: Windows ends lines with \r\n, the clipboard of a browser with \n. */
export const normalLines = (text: string): string => text.replace(/\r\n?/g, '\n');

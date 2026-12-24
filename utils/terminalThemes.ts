/** Colours of the terminal. The ids are what the `terminal.colors` preference stores. */
import type { ITheme } from '@xterm/xterm';
import { t } from './i18n.ts';

/** A colour scheme, named in the language shown now. */
const colors = <Id extends string>(id: Id, label: () => string): { id: Id; label: string } => ({
	id,
	get label() {
		return label();
	},
});

export const TERMINAL_COLORS = [
	colors('match', () => t('Match Procy')),
	colors('dark', () => t('Dark')),
	colors('light', () => t('Light')),
	colors('black', () => t('Black')),
	colors('solarized-dark', () => t('Solarized dark')),
	colors('solarized-light', () => t('Solarized light')),
] as const;

/** Smallest and largest font size, also for a pinch. */
export const MIN_FONT = 8;
export const MAX_FONT = 32;

export type TerminalColors = typeof TERMINAL_COLORS[number]['id'];

// The dark and light surfaces of the app (assets/css/tailwind.css), with ANSI colours readable on each.
const dark: ITheme = {
	background: '#0B0F14', foreground: '#E6EBF2', cursor: '#7DB2FF', cursorAccent: '#0B0F14',
	selectionBackground: '#2F5FB880', selectionInactiveBackground: '#2F5FB850',
	scrollbarSliderBackground: '#8E99A840', scrollbarSliderHoverBackground: '#8E99A866', scrollbarSliderActiveBackground: '#8E99A880',
	black: '#2A3442', red: '#F87171', green: '#4ADE80', yellow: '#F5C451', blue: '#6CA8FF', magenta: '#C9A2FF', cyan: '#4FD1D9', white: '#C2CAD6',
	brightBlack: '#7D8796', brightRed: '#FCA5A5', brightGreen: '#86EFAC', brightYellow: '#FCD97D', brightBlue: '#9DC4FF', brightMagenta: '#DDC5FF', brightCyan: '#8BE6EB', brightWhite: '#FFFFFF',
};

const light: ITheme = {
	background: '#FFFFFF', foreground: '#14171C', cursor: '#1D4ED8', cursorAccent: '#FFFFFF',
	selectionBackground: '#2563EB40', selectionInactiveBackground: '#2563EB26',
	scrollbarSliderBackground: '#5B647240', scrollbarSliderHoverBackground: '#5B647266', scrollbarSliderActiveBackground: '#5B647280',
	black: '#14171C', red: '#B91C1C', green: '#15803D', yellow: '#A16207', blue: '#1D4ED8', magenta: '#7E22CE', cyan: '#0E7490', white: '#6B7380',
	brightBlack: '#5B6472', brightRed: '#DC2626', brightGreen: '#16803C', brightYellow: '#B45309', brightBlue: '#2563EB', brightMagenta: '#9333EA', brightCyan: '#0891B2', brightWhite: '#3B4452',
};

const solarized: ITheme = {
	black: '#073642', red: '#DC322F', green: '#859900', yellow: '#B58900', blue: '#268BD2', magenta: '#D33682', cyan: '#2AA198', white: '#EEE8D5',
	brightBlack: '#586E75', brightRed: '#CB4B16', brightGreen: '#93A1A1', brightYellow: '#839496', brightBlue: '#657B83', brightMagenta: '#6C71C4', brightCyan: '#93A1A1', brightWhite: '#FDF6E3',
};

const themes: Record<Exclude<TerminalColors, 'match'>, ITheme> = {
	dark,
	light,
	'black': { ...dark, background: '#000000', foreground: '#F2F2F2', cursor: '#F2F2F2', cursorAccent: '#000000' },
	'solarized-dark': { ...solarized, background: '#002B36', foreground: '#93A1A1', cursor: '#93A1A1', cursorAccent: '#002B36', selectionBackground: '#268BD250' },
	'solarized-light': { ...solarized, background: '#FDF6E3', foreground: '#586E75', cursor: '#586E75', cursorAccent: '#FDF6E3', selectionBackground: '#268BD240' },
};

/** The theme of a preference; "match" (and anything unknown) follows the app's light or dark mode. */
export const terminalTheme = (colors: string, appIsDark: boolean): ITheme =>
	themes[colors as keyof typeof themes] ?? (appIsDark ? dark : light);

/** Programs pick colours for the background they assume: keep text readable on a light one. */
export const minimumContrast = (theme: ITheme): number => {
	const hex = theme.background ?? '#000000';
	const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
	return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? 4.5 : 1;
};

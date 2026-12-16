/** Choices of the remote desktop's settings, for its window and for the preferences. */
import { DESKTOP_KEYBOARDS, keyboardForLanguages, keyboardLabel } from './desktopKeyboards.ts';
import { DESKTOP_SIZES, type DesktopPreferences } from './preferences.ts';

const sizeLabel = (size: string): string => size.replace('x', ' × ');

/** With the current one, also when it isn't one of the usual sizes. */
export const sizeOptions = (current: string): { value: string; label: string }[] => [
	{ value: 'window', label: 'Fit the window' },
	...[...new Set([...DESKTOP_SIZES, ...(current === 'window' ? [] : [current])])]
		.sort((a, b) => parseInt(a) - parseInt(b) || parseInt(a.split('x')[1]!) - parseInt(b.split('x')[1]!))
		.map(value => ({ value, label: sizeLabel(value) })),
];

/** The first one, '', follows the browser's language. */
export const keyboardOptions = (languages: readonly string[]): { value: string; label: string }[] => [
	{ value: '', label: `Browser language: ${keyboardLabel(keyboardForLanguages(languages))}` },
	...DESKTOP_KEYBOARDS,
];

export const QUALITY_OPTIONS: { value: DesktopPreferences['quality']; label: string }[] = [
	{ value: 'low', label: 'Low bandwidth' }, { value: 'balanced', label: 'Balanced' }, { value: 'best', label: 'Best' },
];

export const TOUCH_OPTIONS: { value: DesktopPreferences['touch']; label: string }[] = [
	{ value: 'touchpad', label: 'Move the pointer' }, { value: 'direct', label: 'Touch directly' },
];

/** Choices of the remote desktop's settings, for its window and for the preferences. */
import { t } from './i18n.ts';
import { DESKTOP_KEYBOARDS, keyboardForLanguages, keyboardLabel } from './desktopKeyboards.ts';
import { DESKTOP_SIZES, type DesktopPreferences } from './preferences.ts';

const sizeLabel = (size: string): string => size.replace('x', ' × ');

/** With the current one, also when it isn't one of the usual sizes. */
export const sizeOptions = (current: string): { value: string; label: string }[] => [
	{ value: 'window', label: t('Fit the window') },
	...[...new Set([...DESKTOP_SIZES, ...(current === 'window' ? [] : [current])])]
		.sort((a, b) => parseInt(a) - parseInt(b) || parseInt(a.split('x')[1]!) - parseInt(b.split('x')[1]!))
		.map(value => ({ value, label: sizeLabel(value) })),
];

/** The first one, '', follows the browser's language. */
export const keyboardOptions = (languages: readonly string[]): { value: string; label: string }[] => [
	{ value: '', label: t('Browser language: {layout}', { layout: keyboardLabel(keyboardForLanguages(languages)) }) },
	...DESKTOP_KEYBOARDS,
];

/** A choice, named in the language shown now. */
const option = <V>(value: V, label: () => string): { value: V; label: string } => ({
	value,
	get label() {
		return label();
	},
});

export const QUALITY_OPTIONS: { value: DesktopPreferences['quality']; label: string }[] = [
	option('low', () => t('Low bandwidth')), option('balanced', () => t('Balanced')), option('best', () => t('Best')),
];

export const TOUCH_OPTIONS: { value: DesktopPreferences['touch']; label: string }[] = [
	option('touchpad', () => t('Move the pointer')), option('direct', () => t('Touch directly')),
];

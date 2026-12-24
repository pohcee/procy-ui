/** Keyboard layouts a remote desktop can have: the ones guacd knows, as the server does (server/remotedesktop). */

import { t } from './i18n.ts';

/** A layout, named in the language shown now. */
const layout = (value: string, label: () => string): { value: string; label: string } => ({
	value,
	get label() {
		return label();
	},
});

export const DESKTOP_KEYBOARDS: { value: string; label: string }[] = [
	layout('cs-cz-qwertz', () => t('Czech')),
	layout('da-dk-qwerty', () => t('Danish')),
	layout('en-gb-qwerty', () => t('English (UK)')),
	layout('en-us-qwerty', () => t('English (US)')),
	layout('fr-fr-azerty', () => t('French')),
	layout('fr-be-azerty', () => t('French (Belgian)')),
	layout('fr-ca-qwerty', () => t('French (Canadian)')),
	layout('fr-ch-qwertz', () => t('French (Swiss)')),
	layout('de-de-qwertz', () => t('German')),
	layout('de-ch-qwertz', () => t('German (Swiss)')),
	layout('hu-hu-qwertz', () => t('Hungarian')),
	layout('it-it-qwerty', () => t('Italian')),
	layout('ja-jp-qwerty', () => t('Japanese')),
	layout('no-no-qwerty', () => t('Norwegian')),
	layout('pl-pl-qwerty', () => t('Polish')),
	layout('pt-pt-qwerty', () => t('Portuguese')),
	layout('pt-br-qwerty', () => t('Portuguese (Brazilian)')),
	layout('ro-ro-qwerty', () => t('Romanian')),
	layout('es-es-qwerty', () => t('Spanish')),
	layout('es-latam-qwerty', () => t('Spanish (Latin American)')),
	layout('sv-se-qwerty', () => t('Swedish')),
	layout('tr-tr-qwerty', () => t('Turkish-Q')),
	layout('failsafe', () => t('Another layout (Unicode)')),
];

export const DEFAULT_KEYBOARD = 'en-us-qwerty';

/** Where the region matters, and languages that share a layout. */
const BY_LANGUAGE: Record<string, string> = {
	'en-gb': 'en-gb-qwerty', 'en-ie': 'en-gb-qwerty', 'en': 'en-us-qwerty',
	'fr-be': 'fr-be-azerty', 'fr-ca': 'fr-ca-qwerty', 'fr-ch': 'fr-ch-qwertz', 'fr': 'fr-fr-azerty',
	'nl-be': 'fr-be-azerty', 'nl': 'en-us-qwerty',
	'de-ch': 'de-ch-qwertz', 'de-li': 'de-ch-qwertz', 'de': 'de-de-qwertz',
	'es-es': 'es-es-qwerty', 'es': 'es-latam-qwerty',
	'pt-br': 'pt-br-qwerty', 'pt': 'pt-pt-qwerty',
	'no': 'no-no-qwerty', 'nb': 'no-no-qwerty', 'nn': 'no-no-qwerty', 'fi': 'sv-se-qwerty', 'sv': 'sv-se-qwerty',
	'cs': 'cs-cz-qwertz', 'da': 'da-dk-qwerty', 'hu': 'hu-hu-qwertz', 'it': 'it-it-qwerty', 'ja': 'ja-jp-qwerty',
	'pl': 'pl-pl-qwerty', 'ro': 'ro-ro-qwerty', 'tr': 'tr-tr-qwerty',
};

/** A browser says "es" for Spain too, and can't say which keyboard is plugged in: this is only where to start. */
export const keyboardForLanguages = (languages: readonly string[]): string => {
	for (const language of languages) {
		const l = language.toLowerCase();
		if (l === 'es') return 'es-es-qwerty';
		const found = BY_LANGUAGE[l] ?? BY_LANGUAGE[l.split('-')[0]!];
		if (found) return found;
	}
	return DEFAULT_KEYBOARD;
};

export const isDesktopKeyboard = (v: unknown): v is string => DESKTOP_KEYBOARDS.some(k => k.value === v);

export const keyboardLabel = (value: string): string => DESKTOP_KEYBOARDS.find(k => k.value === value)?.label ?? value;

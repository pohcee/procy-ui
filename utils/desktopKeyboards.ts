/** Keyboard layouts a remote desktop can have: the ones guacd knows, as the server does (server/remotedesktop). */

export const DESKTOP_KEYBOARDS: { value: string; label: string }[] = [
	{ value: 'cs-cz-qwertz', label: 'Czech' },
	{ value: 'da-dk-qwerty', label: 'Danish' },
	{ value: 'en-gb-qwerty', label: 'English (UK)' },
	{ value: 'en-us-qwerty', label: 'English (US)' },
	{ value: 'fr-fr-azerty', label: 'French' },
	{ value: 'fr-be-azerty', label: 'French (Belgian)' },
	{ value: 'fr-ca-qwerty', label: 'French (Canadian)' },
	{ value: 'fr-ch-qwertz', label: 'French (Swiss)' },
	{ value: 'de-de-qwertz', label: 'German' },
	{ value: 'de-ch-qwertz', label: 'German (Swiss)' },
	{ value: 'hu-hu-qwertz', label: 'Hungarian' },
	{ value: 'it-it-qwerty', label: 'Italian' },
	{ value: 'ja-jp-qwerty', label: 'Japanese' },
	{ value: 'no-no-qwerty', label: 'Norwegian' },
	{ value: 'pl-pl-qwerty', label: 'Polish' },
	{ value: 'pt-pt-qwerty', label: 'Portuguese' },
	{ value: 'pt-br-qwerty', label: 'Portuguese (Brazilian)' },
	{ value: 'ro-ro-qwerty', label: 'Romanian' },
	{ value: 'es-es-qwerty', label: 'Spanish' },
	{ value: 'es-latam-qwerty', label: 'Spanish (Latin American)' },
	{ value: 'sv-se-qwerty', label: 'Swedish' },
	{ value: 'tr-tr-qwerty', label: 'Turkish-Q' },
	{ value: 'failsafe', label: 'Another layout (Unicode)' },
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

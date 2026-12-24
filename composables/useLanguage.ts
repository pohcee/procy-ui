import { createSharedComposable, useLocalStorage, useSessionStorage } from '@vueuse/core';
import { type Catalog, type LanguageCode, language, parseLanguage, pickLanguage, setLanguage } from '~/utils/i18n';
import { homeLanguage } from '~/utils/homePath';
import type { LanguagePreference } from '~/utils/preferences';

const files = import.meta.glob<Catalog>('../locales/*/*.json', { import: 'default' });

const loadCatalog = async (code: LanguageCode): Promise<Catalog> => {
	if (code === 'en') return {};
	const own = Object.entries(files).filter(([path]) => path.includes(`/locales/${code}/`));
	return Object.assign({}, ...await Promise.all(own.map(([, load]) => load())));
};

/**
 * The language: the user's choice (kept by stores/preferences.ts), else that of the website address opened in this
 * tab (/de), else the browser's. On a website address, that address decides.
 */
const _useLanguage = () => {
	/** This browser's copy of the choice. */
	const choice = useLocalStorage<LanguagePreference>('profile_language', 'auto', { writeDefaults: false });
	/** The language of a website address opened in this tab. */
	const visited = useSessionStorage<string>('procy_language', '', { writeDefaults: false });
	const here = ref<LanguageCode | null>(null);

	const preferred = (): LanguageCode =>
		parseLanguage(choice.value) ?? pickLanguage(visited.value, ...(navigator.languages ?? [navigator.language]));

	let asked = 0;
	/** Shows the language that is wanted now. Stays with the old one when the new one can't be loaded. */
	const apply = async () => {
		const code = here.value ?? preferred();
		const mine = ++asked;
		if (code !== language()) {
			const catalog = await loadCatalog(code).catch(() => null);
			if (mine !== asked || !catalog) return;
			setLanguage(code, catalog);
		}
		document.documentElement.lang = code;
	};
	// Chosen here, loaded from the server, or changed in another tab.
	watch(choice, () => void apply());

	/** The page changed: a website address brings its language along. */
	const enter = (path: string): Promise<void> => {
		here.value = homeLanguage(path);
		if (here.value && here.value !== 'en') visited.value = here.value;
		return apply();
	};

	return { choice, preferred, enter };
};

export const useLanguage = createSharedComposable(_useLanguage);

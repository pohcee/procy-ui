/**
 * The addresses of the public home page: "/" in English, "/de", "/pt-br", … in the other languages. The routes are
 * the page's aliases (pages/index.vue) and are prerendered (nuxt.config.ts); tests/homePath.test.ts keeps them equal.
 */
import { type LanguageCode, LANGUAGES } from './i18n.ts';

const clean = (path: string): string => (path.split(/[?#]/)[0] || '/').replace(/\/+$/, '').toLowerCase() || '/';

export const homePath = (code: LanguageCode): string => (code === 'en' ? '/' : `/${code.toLowerCase()}`);

/** Its address as the server serves it, for links between the languages and for search engines (/de leads to /de/). */
export const homeAddress = (code: LanguageCode): string => homePath(code).replace(/\/?$/, '/');

export const HOME_PATHS: readonly string[] = LANGUAGES.map(l => homePath(l.code));

/** The language of a home page address, or null for any other page. */
export const homeLanguage = (path: string): LanguageCode | null =>
	LANGUAGES.find(l => homePath(l.code) === clean(path))?.code ?? null;

export const isHomePath = (path: string): boolean => homeLanguage(path) !== null;

/** The languages as link previews name them. */
export const OG_LOCALES: Record<LanguageCode, string> = {
	'en': 'en_US', 'de': 'de_DE', 'fr': 'fr_FR', 'es': 'es_ES', 'pt-BR': 'pt_BR', 'ja': 'ja_JP', 'it': 'it_IT',
};

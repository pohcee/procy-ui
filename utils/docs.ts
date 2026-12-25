import { type LanguageCode, language } from './i18n.ts';

/** A page of the docs in the reader's language: "/docs/hosted/" → "/docs/de/hosted/". The docs have every page in every language. */
export const docsPath = (path: string, code: LanguageCode = language()): string =>
	(code === 'en' ? path : path.replace(/^((?:https:\/\/procy\.sh)?\/docs\/)/, `$1${code.toLowerCase()}/`));

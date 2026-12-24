/**
 * The languages of the UI. The English text itself is the key: `t('Sign in')` looks it up in the catalog of the
 * current language (locales/<code>/*.json) and shows the English when there is no translation.
 *
 * Rules (checked by `yarn i18n`): literal texts only; one sentence is one text, with {placeholders}; never call these
 * outside a function (the language can change), so use computed, a getter or a function. Markup inside a sentence:
 * components/app/AppRich.vue. Tested in tests/i18n.test.ts.
 */
import { shallowRef } from 'vue';

export type LanguageCode = 'en' | 'de' | 'fr' | 'es' | 'pt-BR' | 'ja' | 'it';

/** Beta until a native speaker has checked the sign-in, access approval, deletion and billing texts. */
export const LANGUAGES: readonly { code: LanguageCode; name: string; beta: boolean }[] = [
	{ code: 'en', name: 'English', beta: false },
	{ code: 'de', name: 'Deutsch', beta: true },
	{ code: 'fr', name: 'Français', beta: true },
	{ code: 'es', name: 'Español', beta: true },
	{ code: 'pt-BR', name: 'Português (Brasil)', beta: true },
	{ code: 'ja', name: '日本語', beta: true },
	{ code: 'it', name: 'Italiano', beta: true },
];

export type Params = Record<string, string | number>;
/** "text", "text@@context" or "one||other" (a form per plural category). */
export type Catalog = Record<string, string | Partial<Record<Intl.LDMLPluralRule, string>>>;

interface Current {
	code: LanguageCode;
	catalog: Catalog;
	plurals: Intl.PluralRules;
	numbers: Intl.NumberFormat;
}

const make = (code: LanguageCode, catalog: Catalog): Current => ({
	code, catalog, plurals: new Intl.PluralRules(code), numbers: new Intl.NumberFormat(code === 'en' ? undefined : code),
});

const current = shallowRef<Current>(make('en', {}));

/** Switches the language: everything shown through t() follows. */
export const setLanguage = (code: LanguageCode, catalog: Catalog = {}): void => {
	current.value = make(code, catalog);
};

export const language = (): LanguageCode => current.value.code;

const fill = (text: string, params?: Params): string => {
	if (!params) return text;
	return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
		if (!Object.hasOwn(params, name)) return whole;
		const v = params[name]!;
		return typeof v === 'number' ? current.value.numbers.format(v) : v;
	});
};

const find = (key: string) => (Object.hasOwn(current.value.catalog, key) ? current.value.catalog[key] : undefined);

/** The text in the current language. */
export const t = (text: string, params?: Params): string => {
	const found = find(text);
	return fill(typeof found === 'string' && found ? found : text, params);
};

/** Like t(), for an English text that means different things: tc('state', 'Open') is not the button "Open". */
export const tc = (context: string, text: string, params?: Params): string => {
	const found = find(`${text}@@${context}`);
	return fill(typeof found === 'string' && found ? found : text, params);
};

/** A text with a count, which is {n}: tn('{n} device', '{n} devices', count). */
export const tn = (one: string, other: string, n: number, params?: Params): string => {
	const found = find(`${one}||${other}`);
	const forms = typeof found === 'object' ? found : undefined;
	const text = forms?.[current.value.plurals.select(n)] || forms?.other || (n === 1 ? one : other);
	return fill(text, { n, ...params });
};

/** What AppRich shows: the pieces of a text, and the slots between them. */
export const richParts = (text: string): ({ text: string } | { slot: string })[] =>
	text.split(/(\{\w+\})/).filter(Boolean).map((p) => {
		const m = /^\{(\w+)\}$/.exec(p);
		return m ? { slot: m[1]! } : { text: p };
	});

/** One of our languages for "de", "de-AT" or "PT_br", else null. */
export const parseLanguage = (raw: unknown): LanguageCode | null => {
	if (typeof raw !== 'string' || !raw) return null;
	const tag = raw.toLowerCase().replaceAll('_', '-');
	const exact = LANGUAGES.find(l => l.code.toLowerCase() === tag);
	if (exact) return exact.code;
	const base = tag.split('-')[0];
	return LANGUAGES.find(l => l.code.toLowerCase().split('-')[0] === base)?.code ?? null;
};

/** The first candidate we have, else English. */
export const pickLanguage = (...candidates: unknown[]): LanguageCode => {
	for (const c of candidates) {
		const code = parseLanguage(c);
		if (code) return code;
	}
	return 'en';
};

/**
 * The locale for Intl and toLocaleString. English: `english`, or the browser's own when that is left out. Another
 * language: the browser's variant of it (de-AT), else the language.
 */
export const intlLocale = (english?: string): string | undefined => {
	const { code } = current.value;
	if (code === 'en') return english;
	const own = typeof navigator === 'undefined' ? [] : navigator.languages ?? [];
	return own.find(l => l.includes('-') && parseLanguage(l) === code) ?? code;
};

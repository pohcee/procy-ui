/**
 * Writes translations into the catalogs: yarn i18n-fill <area> <file.json>, where the file holds
 * { "English": [de, fr, es, pt-BR, ja, it] } (the order of LANGUAGES). A plural ("one||other") takes [one, other] per
 * language, or only the general form where the language has one form (Japanese). Entries are added to
 * locales/<code>/<area>.json, sorted; null removes one.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { type Catalog, LANGUAGES } from '../utils/i18n.ts';

const [area, file] = process.argv.slice(2);
if (!area || !file || !/^[a-z]+$/.test(area)) throw new Error('usage: yarn i18n-fill <area> <file.json>');
const input = JSON.parse(readFileSync(file, 'utf8')) as Record<string, (string | string[])[] | null>;
const codes = LANGUAGES.map(l => l.code).filter(c => c !== 'en');

codes.forEach((code, i) => {
	mkdirSync(`locales/${code}`, { recursive: true });
	const path = `locales/${code}/${area}.json`;
	const catalog: Catalog = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as Catalog : {};
	for (const [key, values] of Object.entries(input)) {
		if (values === null) {
			// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
			delete catalog[key];
			continue;
		}
		if (values.length !== codes.length) throw new Error(`${JSON.stringify(key)} has ${values.length} translations, not ${codes.length}`);
		const v = values[i]!;
		if (!key.includes('||')) {
			if (typeof v !== 'string') throw new Error(`${JSON.stringify(key)} (${code}) isn't one text`);
			catalog[key] = v;
		}
		else if (Array.isArray(v) && v.length === 2) catalog[key] = { one: v[0]!, other: v[1]! };
		else catalog[key] = { other: Array.isArray(v) ? v[0]! : v };
	}
	const sorted = Object.fromEntries(Object.entries(catalog).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
	writeFileSync(path, `${JSON.stringify(sorted, null, '\t')}\n`);
});
console.log(`${Object.keys(input).length} entries in ${area}.json`);

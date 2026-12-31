import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../assets/css/listScroll.css', import.meta.url), 'utf8');
const fold = readFileSync(new URL('../utils/listFold.ts', import.meta.url), 'utf8');

// The script marks the parts of an entry, the stylesheet hides and shows them: a name in only one of them breaks lists.
for (const name of ['data-folded', 'data-row', 'data-line', 'data-rest', 'data-open', 'data-open-only', 'data-phone', 'data-label', 'data-fold-toggle']) {
	test(`${name} is in the script and in the stylesheet`, () => {
		assert.ok(css.includes(`[${name}`), 'stylesheet');
		const camel = name.slice(5).replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
		assert.ok(fold.includes(name) || fold.includes(`dataset.${camel}`), 'script');
	});
}

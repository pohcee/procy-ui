import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * The standard for long lists (plugins/listScroll.client.ts): every table scrolls inside a box with the shared maximum
 * height, so no page grows with its data.
 */
const files = ['components', 'pages'].flatMap(dir =>
	readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.vue')).map(f => `${dir}/${f}`));

// Text pages, and the numbers behind a chart, which have a small box of their own.
const EXCEPT = ['pages/privacy.vue', 'components/operator/console/ConsoleChart.vue', 'components/usage/UsageTransferChart.vue'];

/** The tag right before each table. */
const wrappers = (source: string) => [...source.matchAll(/<table\b/g)].map((m) => {
	const before = source.slice(0, m.index).trimEnd();
	return before.slice(before.lastIndexOf('<'));
});

describe('long lists', () => {
	const tables = files.filter(f => !EXCEPT.includes(f) && readFileSync(f, 'utf8').includes('<table'));
	it('finds the tables', () => assert.ok(tables.length > 20));
	for (const file of tables) {
		it(`${file} puts its tables in v-list-scroll`, () => {
			for (const tag of wrappers(readFileSync(file, 'utf8'))) assert.match(tag, /v-list-scroll/);
		});
	}
	// Rows are one line and the columns fit the list (utils/listFit.ts): a minimum width would bring the sideways scrolling back.
	for (const file of tables) {
		it(`${file} gives its tables no minimum width`, () => {
			for (const [tag] of readFileSync(file, 'utf8').matchAll(/<table\b[^>]*>/g)) assert.doesNotMatch(tag, /min-w-/);
		});
	}
});

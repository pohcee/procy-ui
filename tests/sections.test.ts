import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fittingFontSize, playerRoom } from '../utils/playerRoom.ts';
import { CLOSED_SECTIONS_MAX, parseClosedSections, sectionKey, withSection } from '../utils/sections.ts';

describe('closed sections', () => {
	it('keys leave out counts', () => {
		assert.equal(sectionKey('Users', 'Invoices · 3'), 'Users:Invoices');
		assert.equal(sectionKey('Users', '12 pending'), sectionKey('Users', '3 pending'));
		assert.notEqual(sectionKey('Users', 'Members'), sectionKey('Billing', 'Members'));
	});
	it('closes and opens', () => {
		assert.deepEqual(withSection(['a'], 'b', false), ['a', 'b']);
		assert.deepEqual(withSection(['a', 'b'], 'a', false), ['b', 'a']);
		assert.deepEqual(withSection(['a', 'b'], 'a', true), ['b']);
	});
	it('reads only what it wrote, and not without end', () => {
		assert.deepEqual(parseClosedSections('x'), []);
		assert.deepEqual(parseClosedSections(['a', 1, '', 'a', null]), ['a']);
		const many = Array.from({ length: CLOSED_SECTIONS_MAX + 1 }, (_, i) => `s${i}`);
		assert.equal(parseClosedSections(many).length, CLOSED_SECTIONS_MAX);
		assert.equal(withSection(many, 'new', false).at(-1), 'new');
	});
	// The heading must be in the section's first element: everything after it is hidden (assets/css/sections.css).
	for (const f of ['components', 'pages'].flatMap(d => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter(n => n.endsWith('.vue')).map(n => `${d}/${n}`))) {
		const source = readFileSync(f, 'utf8');
		if (!source.includes('<SectionToggle') || f.endsWith('/SectionToggle.vue')) continue;
		it(`${f} has its toggles in headings`, () => {
			for (const m of source.matchAll(/<SectionToggle\b/g)) assert.match(source.slice(0, m.index).trimEnd(), /<h[23]\b(?:[^>"]|"[^"]*")*>$/);
		});
	}
});

describe('the player fits in the window', () => {
	const at = (view: number, above: number) => ({ view, above, below: 32, controls: 180 });
	it('uses what is left under the page’s top', () => assert.equal(playerRoom(at(1200, 500)), 488));
	it('scrolls a little sooner than showing a tiny picture', () => assert.equal(playerRoom(at(800, 500)), 280));
	it('never grows past the window, controls included', () => {
		for (const view of [420, 600, 800, 1300]) assert.ok(playerRoom(at(view, 0)) + 180 <= view);
	});
	it('makes a tall terminal’s font smaller, within reason', () => {
		assert.equal(fittingFontSize(14, 24, 600), 14);
		assert.equal(fittingFontSize(14, 50, 600), 10);
		assert.equal(fittingFontSize(14, 200, 600), 8);
		assert.equal(fittingFontSize(6, 200, 600), 6);
	});
});

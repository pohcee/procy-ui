import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isActiveItem, isCurrentTab, shownSections, tabbedItem, type NavSection } from '../utils/navigation.ts';

const menu = (shown: { activity?: boolean; usage?: boolean; billing?: boolean } = {}): NavSection[] => [
	{ key: 'operate', items: [
		{ label: 'Overview', icon: null, to: '/operator', exact: true },
		{ label: 'Tunnels', icon: null, tabs: [
			{ label: 'Tunnels', to: '/tunnels' },
			{ label: 'Tunnel activity', to: '/tunnel-activity', shown: shown.activity ?? true },
		] },
	] },
	{ key: 'manage', items: [
		{ label: 'Usage & billing', icon: null, tabs: [
			{ label: 'Usage', to: '/usage', shown: shown.usage ?? false },
			{ label: 'Billing', to: '/billing', shown: shown.billing ?? false },
		] },
	] },
	{ key: 'help', items: [{ label: 'Docs', icon: null, to: 'https://example.com/', external: true }] },
];

describe('the main menu', () => {
	it('opens an item with tabs at the first tab offered', () => {
		const items = shownSections(menu({ usage: true, billing: true })).flatMap(s => s.items);
		assert.deepEqual(items.map(i => [i.label, i.to, i.tabs.length]), [
			['Overview', '/operator', 0], ['Tunnels', '/tunnels', 2], ['Usage & billing', '/usage', 2], ['Docs', 'https://example.com/', 0],
		]);
	});
	it('shows the only tab left under its own name', () => {
		const item = shownSections(menu({ billing: true })).find(s => s.key === 'manage')!.items[0]!;
		assert.deepEqual([item.label, item.to], ['Billing', '/billing']);
	});
	it('leaves out items without tabs, sections without items and hidden items', () => {
		assert.deepEqual(shownSections(menu()).map(s => s.key), ['operate', 'help']);
		assert.deepEqual(shownSections([{ key: 'a', items: [{ label: 'x', icon: null, to: '/x', shown: false }] }]), []);
	});
	it('marks an item on its tabs and the pages below them', () => {
		const [overview, tunnels] = shownSections(menu())[0]!.items;
		assert.equal(isActiveItem(tunnels!, '/tunnel-activity'), true);
		assert.equal(isActiveItem(tunnels!, '/Tunnel-Activity/'), true);
		assert.equal(isActiveItem(tunnels!, '/tunnels/abc'), true);
		assert.equal(isActiveItem(tunnels!, '/tunnelsx'), false);
		assert.equal(isActiveItem(overview!, '/operator'), true);
		assert.equal(isActiveItem(overview!, '/operator/servers'), false);
	});
	it('shows tabs on the pages themselves, not below them, and only when there are several', () => {
		const sections = shownSections(menu());
		assert.equal(tabbedItem(sections, '/Tunnel-Activity/')?.label, 'Tunnels');
		assert.equal(tabbedItem(sections, '/tunnels/abc'), null);
		assert.equal(tabbedItem(sections, '/operator'), null);
		assert.equal(tabbedItem(shownSections(menu({ activity: false })), '/tunnels'), null);
		assert.equal(isCurrentTab({ label: '', to: '/tunnels' }, '/tunnels/'), true);
	});
});

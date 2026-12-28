import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { offeredTabs, sectionOf, tabOfSection, type DeviceTab } from '../utils/deviceTabs.ts';

const tab = (id: string, ...sections: string[]): DeviceTab => ({ id, label: `tab ${id}`, sections: sections.map(s => ({ id: s, label: s })) });
const all = [tab('overview', 'overview'), tab('run', 'run', 'schedules'), tab('files', 'files', 'drives', 'storage'), tab('settings', 'settings', 'meta-data')];
const without = (...hidden: string[]) => offeredTabs(all, section => !hidden.includes(section));

describe('the tabs of a device', () => {
	it('open the section of links from before the sections were grouped', () => {
		assert.equal(sectionOf(all, 'drives'), 'drives');
		assert.equal(tabOfSection(all, 'drives')?.id, 'files');
		assert.equal(sectionOf(all, 'meta-data'), 'meta-data');
		assert.equal(sectionOf(all, 'inventory'), 'overview');
		assert.equal(sectionOf(all, 'scripts'), 'run');
	});
	it('fall back to the overview', () => {
		for (const query of [undefined, 'nope', 'constructor']) assert.equal(sectionOf(all, query), 'overview');
		assert.equal(sectionOf(without('drives'), 'drives'), 'overview');
	});
	it('hide what the server does not offer', () => {
		assert.deepEqual(without('files', 'drives', 'storage').map(t => t.id), ['overview', 'run', 'settings']);
		assert.deepEqual(tabOfSection(without('files'), 'drives')?.sections.map(s => s.id), ['drives', 'storage']);
	});
	it('name a tab after the only section left in it', () => {
		assert.equal(tabOfSection(without('settings'), 'meta-data')?.label, 'meta-data');
		assert.equal(tabOfSection(without('files'), 'drives')?.label, 'tab files');
		assert.equal(tabOfSection(all, 'overview')?.label, 'tab overview');
	});
});

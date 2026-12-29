import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deviceSuggestions, matchSuggestions, settleSuggestion, toSuggestions } from '../utils/suggest.ts';
import { actionsOf, parseAuditValues, parseConnectionValues, parseRecordingValues } from '../utils/filterValues.ts';

const apps = toSuggestions(['client.tunnel', 'vault', 'client', '', null, 'vault', 'organization.recordings']);
const devices = deviceSuggestions([{ id: 'id-1', name: 'web-10' }, { id: 'id-2', name: 'web-9' }, { id: 'id-3' }, { id: 'id-1', name: 'old' }]);

describe('the choices of a filter field', () => {
	it('lists each value once, sorted', () => {
		assert.deepEqual(apps.map(o => o.value), ['client', 'client.tunnel', 'organization.recordings', 'vault']);
		assert.deepEqual(devices, [
			{ value: 'id-3', label: 'id-3' },
			{ value: 'id-2', label: 'web-9', meta: 'id-2' },
			{ value: 'id-1', label: 'web-10', meta: 'id-1' },
		]);
	});
	it('narrows down, the best match first', () => {
		assert.deepEqual(matchSuggestions(apps, 'CLIENT').map(o => o.value), ['client', 'client.tunnel']);
		assert.deepEqual(matchSuggestions(apps, 'rec').map(o => o.value), ['organization.recordings']);
		assert.deepEqual(matchSuggestions(devices, 'id-2').map(o => o.label), ['web-9'], 'by ID too');
		assert.equal(matchSuggestions(apps, ' ').length, 4);
		assert.deepEqual(matchSuggestions(apps, 'zzz'), []);
	});
});

describe('a typed text', () => {
	it('takes the best match of a complete list, or leaves what was chosen', () => {
		assert.equal(settleSuggestion(devices, 'web', '', { strict: true }), 'id-2');
		assert.equal(settleSuggestion(devices, 'WEB-10', '', { strict: true }), 'id-1');
		assert.equal(settleSuggestion(devices, 'nope', 'id-3', { strict: true }), 'id-3');
		assert.equal(settleSuggestion(devices, ' ', 'id-3', { strict: true }), '', 'empty is no filter');
	});
	it('counts as it is when the list isn’t complete', () => {
		const ips = toSuggestions(['10.0.0.12']);
		assert.equal(settleSuggestion(ips, ' 10.0.0.1 ', ''), '10.0.0.1');
		assert.equal(settleSuggestion(devices, 'Web-9', ''), 'id-2', 'but a name is its device');
	});
	it('keeps wildcards where the server takes them', () => {
		assert.equal(settleSuggestion(apps, 'client.*', '', { strict: true, wildcards: true }), 'client.*');
		assert.equal(settleSuggestion(apps, 'client*', 'vault', { strict: true }), 'vault');
	});
});

describe('the values from the server', () => {
	it('reads them', () => {
		assert.deepEqual(parseAuditValues({ data: {
			usernames: ['admin', 1], operations: [{ application: 'client', action: 'create' }], devices: [{ id: 'c1', hostname: 'web' }, { hostname: 'x' }], truncated: true,
		} }), { usernames: ['admin'], operations: [{ application: 'client', action: 'create' }], devices: [{ id: 'c1', name: 'web' }], truncated: true });
		assert.deepEqual(parseConnectionValues({ data: { usernames: ['a'], source_ips: ['::1'], node_ids: ['n1'] } }), { usernames: ['a'], sourceIps: ['::1'], nodeIds: ['n1'], truncated: false });
		assert.deepEqual(parseRecordingValues({ data: { usernames: ['a'], devices: [{ id: 'c1', name: 'web' }] } }), { usernames: ['a'], devices: [{ id: 'c1', name: 'web' }], truncated: false });
		assert.deepEqual(parseAuditValues(null), { usernames: [], operations: [], devices: [], truncated: false });
	});
	it('gives the actions of the chosen application', () => {
		const ops = [{ application: 'client', action: 'create' }, { application: 'vault', action: 'reveal' }];
		assert.deepEqual(actionsOf(ops, 'vault'), ['reveal']);
		for (const any of ['', 'cl*', 'unknown']) assert.deepEqual(actionsOf(ops, any), ['create', 'reveal'], any);
	});
});

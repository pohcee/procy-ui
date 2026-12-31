import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { $Fetch } from 'ofetch';
import { parseDirectDevice, type WebTunnel } from '../utils/direct.ts';
import { parseDoor, type Door } from '../utils/doors.ts';
import {
	betweenLink, deviceTabOf, emptyPart, filterFor, filterOfQuery, loadPart, localDoorsTarget, mergeTunnels, newTunnelKinds, partOffered, webLink,
	tunnelFilters, viewOfQuery, type TunnelListRow, type TunnelPart,
} from '../utils/tunnelList.ts';

const { default: DoorsModule } = await import('../repository/modules/doors.ts');

const tunnel = (client_name: string, lport: number, id = '1') => ({ id, client_id: `id-${client_name}`, client_name, lport });
const door = (id: string, name: string, exit: string): Door =>
	parseDoor({ id, name, entry_client_id: 'e', exit_client_id: `id-${exit}`, exit_name: exit, listen: '192.0.2.20:104', target: '127.0.0.1:104' })!;
const web = (name: string, device: string): WebTunnel =>
	parseDirectDevice({ client_id: `id-${device}`, client_name: device, connected: true, supported: true, tunnel: { name, target: '127.0.0.1:8090', enabled: true } }) as WebTunnel;
const failure = (status: number) => Object.assign(new Error(`status ${status}`), { name: 'FetchError', response: { status } });
const failing = (e: unknown) => async () => {
	throw e;
};
const names = (rows: TunnelListRow[]) => rows.map(r => (r.kind === 'device' ? `${r.tunnel.client_name}:${r.tunnel.lport}` : r.kind === 'between' ? r.door.name : `${r.web.clientName}/${r.web.tunnel.name}`));

describe('the merged list', () => {
	const tunnels = [tunnel('web-10', 20002), tunnel('web-2', 20010, '2'), tunnel('web-2', 20001, '1')];
	const doors = [door('d1', 'Warehouse to ERP', 'web-2'), door('d2', 'Label printer', 'alpha')];

	it('puts both kinds together, by the device they lead to', () => {
		assert.deepEqual(names(mergeTunnels(tunnels, doors)), ['Label printer', 'web-2:20001', 'web-2:20010', 'Warehouse to ERP', 'web-10:20002']);
	});
	it('shows one kind with a filter', () => {
		assert.deepEqual(mergeTunnels(tunnels, doors, 'device').map(r => r.kind), ['device', 'device', 'device']);
		assert.deepEqual(names(mergeTunnels(tunnels, doors, 'between')), ['Label printer', 'Warehouse to ERP']);
	});
	it('has the tunnels from web pages too', () => {
		const webs = [web('Files', 'web-2')];
		assert.deepEqual(names(mergeTunnels(tunnels, doors, 'all', webs)), ['Label printer', 'web-2:20001', 'web-2:20010', 'web-2/Files', 'Warehouse to ERP', 'web-10:20002']);
		assert.deepEqual(names(mergeTunnels(tunnels, doors, 'web', webs)), ['web-2/Files']);
		assert.deepEqual(names(mergeTunnels(tunnels, doors, 'between', webs)), ['Label printer', 'Warehouse to ERP']);
	});
	it('keeps tunnels apart that have the same number on two devices', () => {
		const keys = mergeTunnels([tunnel('a', 1), tunnel('b', 2)], []).map(r => r.key);
		assert.equal(new Set(keys).size, 2);
	});
	it('leaves what it was given as it was', () => {
		const given = [...tunnels];
		mergeTunnels(tunnels, doors);
		assert.deepEqual(tunnels, given);
	});
});

describe('loading one kind', () => {
	it('waits, then has the tunnels', async () => {
		assert.equal(emptyPart().state, 'loading');
		assert.deepEqual(await loadPart('device', async () => [1, 2]), { state: 'ready', items: [1, 2], error: '' });
	});
	it('doesn’t mention tunnels between devices where the server has none', async () => {
		assert.deepEqual(await loadPart('between', failing(failure(404)), [1]), { state: 'absent', items: [], error: '' });
	});
	it('doesn’t mention a kind that the user may not see', async () => {
		for (const kind of ['device', 'between'] as const) {
			assert.deepEqual(await loadPart(kind, failing(failure(403)), [1]), { state: 'forbidden', items: [], error: '' });
		}
	});
	it('says which kind failed, and keeps what was there', async () => {
		const between = await loadPart('between', failing(failure(503)), ['old']);
		assert.equal(between.state, 'failed');
		assert.deepEqual(between.items, ['old']);
		assert.match(between.error, /^Couldn’t load the tunnels between devices: .*\.$/);
		const device = await loadPart('device', failing(failure(404)));
		assert.equal(device.state, 'failed');
		assert.match(device.error, /the tunnels to a device/);
	});
	it('takes the web page of an older server for a server without them', async () => {
		const api = new DoorsModule((async () => '<!DOCTYPE html>') as unknown as $Fetch);
		assert.equal((await loadPart('between', () => api.list())).state, 'absent');
	});
});

describe('the filter', () => {
	const at = (state: TunnelPart<unknown>['state']) => ({ state });
	it('is read from the URL', () => {
		assert.equal(filterOfQuery({}), 'all');
		assert.equal(filterOfQuery({ kind: 'between' }), 'between');
		assert.equal(filterOfQuery({ kind: ['device', 'between'] }), 'device');
		assert.equal(filterOfQuery({ kind: 'doors' }), 'all');
		assert.equal(filterOfQuery({ kind: 'drives' }), 'drives');
		assert.equal(viewOfQuery({ kind: 'drives' }), 'list');
	});
	it('offers drives where the server has them', () => {
		const values = (offer: Parameters<typeof tunnelFilters>[0]) => tunnelFilters(offer).map(f => `${f.value}:${f.label}`);
		assert.deepEqual(values(undefined), ['all:All', 'device:To a device', 'between:Between devices']);
		assert.deepEqual(values({ device: true, between: false, drives: false }), []);
		assert.deepEqual(values({ device: true, between: true, drives: true }), ['all:All tunnels', 'device:To a device', 'between:Between devices', 'drives:Drives']);
		assert.deepEqual(values({ device: true, between: false, drives: true }), ['all:Tunnels', 'drives:Drives']);
	});
	it('keeps drives, which aren’t tunnels', () => {
		assert.equal(filterFor('drives', at('ready'), at('absent')), 'drives');
		assert.deepEqual(mergeTunnels([{ id: '1', client_id: 'a', client_name: 'a', lport: 1 }], [], 'drives'), []);
	});
	it('is offered once both kinds are there, also when one failed', () => {
		assert.deepEqual((['ready', 'failed', 'loading', 'absent', 'forbidden'] as const).map(s => partOffered(at(s))), [true, true, false, false, false]);
	});
	it('gives way where its kind isn’t there', () => {
		assert.equal(filterFor('between', at('ready'), at('absent')), 'device');
		assert.equal(filterFor('all', at('ready'), at('forbidden')), 'device');
		assert.equal(filterFor('device', at('forbidden'), at('ready')), 'between');
		assert.equal(filterFor('all', at('forbidden'), at('absent')), 'all');
	});
	it('stays while its kind is loading, and after a failure', () => {
		for (const state of ['loading', 'failed', 'ready'] as const) assert.equal(filterFor('between', at('ready'), at(state)), 'between');
	});
	it('shows the list, whatever view was used last', () => {
		assert.equal(viewOfQuery({}), null);
		assert.equal(viewOfQuery({ kind: 'between' }), 'list');
		assert.equal(viewOfQuery({ view: 'map' }), 'map');
		assert.equal(viewOfQuery({ view: 'x' }), null);
	});
});

describe('old addresses', () => {
	it('/local-doors leads to the list, one tunnel, or the form', () => {
		assert.equal(localDoorsTarget({}), '/tunnels?kind=between');
		assert.equal(localDoorsTarget({ door: '0b6f-d1' }), '/tunnels/0b6f-d1');
		assert.equal(localDoorsTarget({ door: 'a/b?c' }), '/tunnels/a%2Fb%3Fc');
		assert.equal(localDoorsTarget({ new: 'c&1' }), '/tunnels?kind=between&new=between&device=c%261');
		assert.equal(localDoorsTarget({ new: '' }), '/tunnels?kind=between&new=between');
		assert.equal(localDoorsTarget({ new: null }), '/tunnels?kind=between&new=between');
		assert.equal(localDoorsTarget({ door: '' }), '/tunnels?kind=between');
	});
	it('a device’s tab of doors is its tab of tunnels', () => {
		assert.equal(deviceTabOf('doors'), 'tunnels');
		assert.equal(deviceTabOf('scripts'), 'run');
		assert.equal(deviceTabOf('tunnels'), 'tunnels');
		assert.equal(deviceTabOf(undefined), '');
		assert.equal(deviceTabOf('constructor'), 'constructor');
	});
	it('one tunnel has its own page', () => {
		assert.equal(betweenLink('d 1'), '/tunnels/d%201');
	});
});

describe('a new tunnel', () => {
	it('asks where it starts only if there is a choice', () => {
		assert.deepEqual(newTunnelKinds({ device: true, between: true }), ['device', 'between']);
		assert.deepEqual(newTunnelKinds({ device: true, between: false }), ['device']);
		assert.deepEqual(newTunnelKinds({ device: false, between: true }), ['between']);
		assert.deepEqual(newTunnelKinds({ device: false, between: false }), []);
	});
});

describe('tunnels from web pages', () => {
	const there = { state: 'ready' as const };
	const absent = { state: 'absent' as const };
	it('are a choice of their own where the server has them', () => {
		assert.deepEqual(tunnelFilters({ device: true, between: true, web: true, drives: false }).map(f => f.value), ['all', 'device', 'between', 'web']);
		assert.deepEqual(tunnelFilters({ device: true, between: true, drives: false }).map(f => f.value), ['all', 'device', 'between']);
		assert.equal(filterFor('web', there, there, there), 'web');
		assert.equal(filterFor('web', there, there), 'all');
		assert.equal(filterFor('all', absent, absent, there), 'web');
	});
	it('have an address of their own', () => {
		assert.equal(filterOfQuery({ kind: 'web' }), 'web');
		assert.equal(viewOfQuery({ kind: 'web' }), 'list');
		assert.equal(webLink('a b'), '/tunnels/web?device=a%20b');
	});
	it('are created by those who may', () => {
		assert.deepEqual(newTunnelKinds({ device: true, between: true, web: true }), ['device', 'between', 'web']);
		assert.deepEqual(newTunnelKinds({ device: true, between: false }), ['device']);
	});
});

import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { $Fetch } from 'ofetch';
import {
	cardLine, formFromSettings, formProblems, movedIds, parseDeviceSettings, parseProfiles, profileErrorMessage, setsNothing, settingLines,
	settingRows, settingsFromForm, SETTINGS_STATES, stateText, stateWord, targetsText,
} from '../utils/deviceProfiles.ts';

const { default: DeviceProfilesModule } = await import('../repository/modules/deviceProfiles.ts');

const settings = {
	monitoring: {
		enabled: false, interval_s: 300, fs_type_include: ['ext4', 'xfs'], fs_path_exclude: [],
		network: { mode: 'cards' as const, lan: { name: 'eth0', max_mbps: 100 }, wan: { name: 'eth1' } },
	},
};

const view = (over: Record<string, unknown> = {}) => parseDeviceSettings({
	state: 'applied', message: '', own: {}, profiles: [{ id: 'p1', name: 'Branches' }],
	effective: [
		{ setting: 'monitoring.interval_s', value: 300, source: 'profile', profile_id: 'p1', profile_name: 'Branches' },
		{ setting: 'monitoring.network', value: { mode: 'auto' }, source: 'device' },
		{ setting: 'monitoring.later', value: 1, source: 'device' },
	],
	running: { monitoring: { enabled: true, interval_s: 300, fs_type_include: ['ext4'], fs_path_exclude: ['/mnt/*'], lan: { name: 'ens3', max_mbps: 1000 } } },
	network_cards: [{ name: 'ens3', addresses: ['10.0.0.5'], up: true, default_route: true, speed_mbps: 1000 }, { name: 'ens4', up: false }],
	problems: [], applied_at: '2026-12-27T10:00:00Z', ...over,
})!;

describe('the settings form', () => {
	it('gives back what it was filled from', () => {
		assert.deepEqual(settingsFromForm(formFromSettings(settings), settings), settings);
	});
	it('sets nothing when nothing is ticked', () => {
		assert.deepEqual(settingsFromForm(formFromSettings({})), {});
		assert.equal(setsNothing({ monitoring: {} }), true);
	});
	it('leaves out the cards when they are not chosen by name', () => {
		const f = formFromSettings(settings);
		f.network.mode = 'auto';
		assert.deepEqual(settingsFromForm(f).monitoring?.network, { mode: 'auto' });
	});
	it('keeps settings that it doesn’t know', () => {
		const newer = { monitoring: { interval_s: 60, disks: true }, tunnels: [1] };
		const f = formFromSettings(newer);
		f.interval.on = false;
		assert.deepEqual(settingsFromForm(f, newer), { monitoring: { disks: true }, tunnels: [1] });
	});
	it('checks only what is ticked', () => {
		const f = formFromSettings({});
		f.interval.value = 'x';
		f.fsTypes.value = [];
		assert.deepEqual(formProblems(f), {});
		f.interval.on = f.fsTypes.on = f.network.on = true;
		f.network.mode = 'cards';
		assert.deepEqual(Object.keys(formProblems(f)), ['monitoring.interval_s', 'monitoring.fs_type_include', 'monitoring.network']);
	});
	it('takes 60 to 3600 whole seconds', () => {
		const f = formFromSettings(settings);
		for (const [value, ok] of [['59', false], ['60', true], ['3600', true], ['3601', false], ['60.5', false], ['', false]] as const) {
			f.interval.value = value;
			assert.equal(!formProblems(f)['monitoring.interval_s'], ok, value);
		}
	});
	it('wants a card for a speed, and a whole speed', () => {
		const f = formFromSettings(settings);
		f.network.lan = { name: 'eth0', mbps: '1.5' };
		assert.match(formProblems(f)['monitoring.network']!, /whole number/);
		f.network.lan = { name: ' ', mbps: '100' };
		assert.match(formProblems(f)['monitoring.network']!, /belongs to/);
		f.network.lan = { name: '', mbps: '' };
		assert.deepEqual(formProblems(f), {});
	});
});

describe('the words', () => {
	it('says what a profile sets', () => {
		assert.deepEqual(settingLines(settings).map(l => l.value), ['Off', '5 minutes', 'ext4, xfs', 'None', 'LAN: eth0 (100 Mbit/s) · WAN: eth1']);
	});
	it('says what a profile is for', () => {
		assert.equal(targetsText({ groupIds: ['a', 'b'], clientIds: ['x', 'y'] }), 'a, b, and 2 single devices');
		assert.equal(targetsText({ groupIds: [], clientIds: [] }), '');
	});
	it('has words for every state', () => {
		for (const s of SETTINGS_STATES) assert.ok(stateWord(s) !== 'Unknown' && stateText(s), s);
		assert.equal(stateWord(''), 'Unknown');
	});
	it('describes a network card', () => {
		assert.deepEqual(view().networkCards.map(cardLine), ['ens3 · 10.0.0.5 · default route · 1,000 Mbit/s', 'ens4 · off']);
	});
	it('says the server’s refusals', () => {
		const refused = (code: string) => ({ data: { errors: [{ code, title: 'x' }] } });
		assert.equal(profileErrorMessage(refused('name_taken')), 'Another device profile has this name.');
		assert.equal(profileErrorMessage(refused('too_many')), 'An organization can have at most 100 device profiles.');
	});
});

describe('a device’s settings', () => {
	it('says each value and where it comes from', () => {
		const rows = Object.fromEntries(settingRows(view()).map(r => [r.setting, r]));
		assert.equal(rows['monitoring.enabled']!.value, 'On');
		assert.equal(rows['monitoring.enabled']!.source, 'file');
		assert.deepEqual(rows['monitoring.interval_s']!.profile, { id: 'p1', name: 'Branches' });
		assert.equal(rows['monitoring.network']!.source, 'device');
		assert.equal(rows['monitoring.network']!.detail, 'LAN: ens3 (1,000 Mbit/s)');
		assert.equal(Object.keys(rows).length, 5);
	});
	it('doesn’t claim the file’s values while the device runs something else', () => {
		const rows = settingRows(view({ state: 'offline' }));
		assert.equal(rows[0]!.value, '');
		assert.equal(rows[1]!.value, '5 minutes');
	});
	it('puts a problem next to its setting', () => {
		const rows = settingRows(view({ state: 'problem', problems: [{ setting: 'monitoring.network', message: 'no card' }] }));
		assert.deepEqual(rows.map(r => r.problem), ['', '', '', '', 'no card']);
	});
	it('reads a device that never answered', () => {
		const v = view({ state: 'needs_update', running: null, network_cards: null, problems: null });
		assert.equal(v.running, null);
		assert.deepEqual(v.networkCards, []);
		assert.ok(settingRows(v).every(r => r.value === '' && r.source === 'file' && !r.profile));
	});
	it('refuses an answer that is none', () => {
		assert.equal(parseDeviceSettings('<html>'), null);
		assert.equal(parseProfiles('<html>'), null);
	});
});

describe('the order', () => {
	it('moves a profile by one', () => {
		assert.deepEqual(movedIds(['a', 'b', 'c'], 1, -1), ['b', 'a', 'c']);
		assert.deepEqual(movedIds(['a', 'b', 'c'], 1, 1), ['a', 'c', 'b']);
		assert.equal(movedIds(['a', 'b'], 0, -1), null);
		assert.equal(movedIds(['a', 'b'], 1, 1), null);
	});
});

describe('the API', () => {
	const moduleWith = (answer: unknown) => {
		const calls: { url: string; method: unknown; body: unknown }[] = [];
		const fetcher = (async (url: string, o: Record<string, unknown>) => {
			calls.push({ url, method: o.method, body: o.body });
			return answer;
		}) as unknown as $Fetch;
		return { api: new DeviceProfilesModule(fetcher), calls };
	};
	const profile = { id: 'p1', name: 'Branches', description: '', client_group_ids: ['g'], client_ids: null, settings, num_devices: 1, devices: [{ client_id: 'c1', name: '', state: 'applied' }] };

	it('reads a profile with its devices', async () => {
		const { api, calls } = moduleWith({ data: profile });
		const p = await api.get('p 1');
		assert.equal(calls[0]!.url, '/api/v1/device-profiles/p%201');
		assert.deepEqual(p.devices, [{ clientId: 'c1', name: 'c1', state: 'applied' }]);
		assert.deepEqual(p.clientIds, []);
	});
	it('sets the order and reads the list from the answer', async () => {
		const { api, calls } = moduleWith({ data: [profile] });
		assert.equal((await api.setOrder(['p1'])).length, 1);
		assert.deepEqual(calls, [{ url: '/api/v1/device-profiles-order', method: 'PUT', body: { ids: ['p1'] } }]);
	});
	it('replaces a device’s own settings', async () => {
		const { api, calls } = moduleWith({ data: { state: 'pending' } });
		assert.equal((await api.saveDeviceSettings('c1', {})).state, 'pending');
		assert.deepEqual(calls, [{ url: '/api/v1/clients/c1/settings', method: 'PUT', body: {} }]);
	});
	it('takes a web page for no answer', async () => {
		await assert.rejects(moduleWith('<html>').api.list());
	});
});

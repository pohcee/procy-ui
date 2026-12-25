import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	clientGroupSavePayload, describeRules, formFromParams, formProblem, newRow, paramsFromForm, reachText, reportedFieldsOnly,
	sameParams, suggestionsFor, labelKeysOf, switchMode, unsupportedReason, type DeviceValues, type RawParams,
} from '../utils/clientGroup.ts';

/** What the server sends: every rule key, null where unset. */
const stored = (rules: RawParams): RawParams => ({
	client_id: null, name: null, os: null, os_arch: null, os_family: null, os_kernel: null, hostname: null, ipv4: null, ipv6: null,
	tag: null, version: null, address: null, client_auth_id: null, connection_state: null, ...rules,
});

const roundTrip = (rules: RawParams) => paramsFromForm(formFromParams(rules), rules);

describe('rules → form', () => {
	it('opens a list of device IDs as chosen devices', () => {
		const form = formFromParams(stored({ client_id: ['web-01', 'web-02'] }));
		assert.equal(form.mode, 'devices');
		assert.deepEqual(form.clientIds, ['web-01', 'web-02']);
	});
	it('opens a tag rule as devices with tags, any or all', () => {
		assert.deepEqual([formFromParams({ tag: ['ci'] }).mode, formFromParams({ tag: ['ci'] }).tagOperator], ['tags', 'or']);
		const all = formFromParams({ tag: { and: ['ci', 'linux'] } });
		assert.equal(all.mode, 'tags');
		assert.equal(all.tagOperator, 'and');
		assert.deepEqual(all.tags, ['ci', 'linux']);
		const capitals = formFromParams({ tag: { OR: ['a'] } });
		assert.equal(capitals.mode, 'json', 'an operator in capitals matches no device (pohcee/procy#112)');
		assert.match(capitals.jsonReason, /“OR” is in capitals/);
		assert.equal(describeRules({ tag: { AND: ['a', 'b'] } }).text, 'A tag rule with “AND” in capitals — matches no device');
		assert.equal(describeRules({ tag: { AND: ['a', 'b'] } }).matchesNothing, true);
	});
	it('opens device ID patterns as custom rules, not chosen devices', () => {
		const form = formFromParams(stored({ client_id: ['web-*'] }));
		assert.equal(form.mode, 'custom');
		assert.deepEqual(form.rows.map(r => [r.field, r.values]), [['client_id', ['web-*']]]);
	});
	it('opens several rules as custom rows, one per label key', () => {
		const form = formFromParams(stored({ tag: ['ci'], os_family: ['linux*'], label: { site: ['lab-*'], rack: ['r1'] } }));
		assert.equal(form.mode, 'custom');
		assert.deepEqual(form.rows.map(r => [r.field, r.key, r.values]), [
			['tag', '', ['ci']], ['label', 'site', ['lab-*']], ['label', 'rack', ['r1']], ['os_family', '', ['linux*']],
		]);
	});
	it('opens a group without rules as an empty device choice', () => {
		const form = formFromParams(stored({}));
		assert.equal(form.mode, 'devices');
		assert.deepEqual(form.clientIds, []);
		assert.equal(formFromParams(null).mode, 'devices');
	});
	it('opens rules it can’t show as JSON, with the reason', () => {
		for (const rules of [{ serial: ['x'] }, { tag: { and: ['a'], or: ['b'] } }, { os: 'linux' }, { label: { site: 'lab' } }, { tag: { not: ['a'] } }]) {
			const form = formFromParams(rules);
			assert.equal(form.mode, 'json', JSON.stringify(rules));
			assert.ok(form.jsonReason);
			assert.deepEqual(JSON.parse(form.json), rules);
		}
		assert.equal(unsupportedReason({ tag: ['a'], label: { k: ['v'] } }), '');
	});
});

describe('form → rules', () => {
	it('round-trips every kind of rule without changing it', () => {
		const cases: RawParams[] = [
			{ client_id: ['web-01'] },
			{ client_id: [] },
			{ tag: ['ci', 'web'] },
			{ tag: { or: ['ci'] } },
			{ tag: { and: ['ci', 'linux'] } },
			{ tag: { AND: ['ci'] } },
			{ tag: [] },
			{ tag: ['ci'], os_family: ['linux*'], hostname: [] },
			{ label: { site: ['lab-*'] } },
			{ label: { site: ['lab-*'], rack: [] }, version: ['1.*'] },
			{ connection_state: ['connected'], client_auth_id: ['ci-*'] },
		];
		for (const rules of cases) {
			assert.ok(sameParams(roundTrip(rules), rules), JSON.stringify(rules));
			assert.deepEqual(roundTrip(rules), rules, `exact shape: ${JSON.stringify(rules)}`);
		}
	});
	it('ignores the null rules the server sends: they stay absent', () => {
		const rules = stored({ tag: ['ci'], os: ['linux'] });
		assert.deepEqual(roundTrip(rules), { tag: ['ci'], os: ['linux'] });
		assert.ok(sameParams(roundTrip(rules), rules));
	});
	it('keeps an emptied rule as an empty list (matches nothing), never drops it (matches everything)', () => {
		const form = formFromParams({ tag: ['ci'], os: ['linux'] });
		form.rows.find(r => r.field === 'os')!.values = [];
		assert.deepEqual(paramsFromForm(form), { tag: ['ci'], os: [] });
		const devices = formFromParams({ client_id: ['web-01'] });
		devices.clientIds = [];
		assert.deepEqual(paramsFromForm(devices), { client_id: [] });
	});
	it('leaves untouched rules alone when another one changes', () => {
		const original: RawParams = { tag: { or: ['ci'] }, label: { site: ['lab-*'] }, os_family: ['linux*'] };
		const form = formFromParams(original);
		form.rows.find(r => r.field === 'os_family')!.values.push('darwin*');
		assert.deepEqual(paramsFromForm(form, original), { tag: { or: ['ci'] }, label: { site: ['lab-*'] }, os_family: ['linux*', 'darwin*'] });
	});
	it('writes any/all for tags, keeping a plain list for any', () => {
		const form = formFromParams({ tag: ['ci'] });
		form.tagOperator = 'and';
		assert.deepEqual(paramsFromForm(form, { tag: ['ci'] }), { tag: { and: ['ci'] } });
		form.tagOperator = 'or';
		assert.deepEqual(paramsFromForm(form, { tag: ['ci'] }), { tag: ['ci'] });
		form.tags.push('web');
		assert.deepEqual(paramsFromForm(form, { tag: { and: ['ci'] } }), { tag: ['ci', 'web'] });
	});
	it('collects label rows under one label rule and skips rows without a key', () => {
		const form = formFromParams({ os: ['linux'] });
		form.rows.push(newRow('label', ['lab-*'], 'site'), newRow('label', ['r1'], 'rack'), newRow('label', ['x'], ''));
		assert.deepEqual(paramsFromForm(form), { os: ['linux'], label: { site: ['lab-*'], rack: ['r1'] } });
		assert.match(formProblem(form), /label key/);
	});
	it('reports two rows for one rule', () => {
		const form = formFromParams({ os: ['linux'], tag: ['ci'] });
		form.rows.push(newRow('os', ['windows']));
		assert.match(formProblem(form), /OS has two rules/);
	});
	it('parses JSON, and says what is wrong with it', () => {
		const form = formFromParams({ serial: ['x'] });
		assert.deepEqual(paramsFromForm(form), { serial: ['x'] });
		form.json = '{"tag": [';
		assert.throws(() => paramsFromForm(form), /valid JSON/);
		assert.match(formProblem(form), /valid JSON/);
		form.json = '["ci"]';
		assert.throws(() => paramsFromForm(form), /JSON object/);
		form.json = '';
		assert.deepEqual(paramsFromForm(form), {});
	});
});

describe('switching how devices are chosen', () => {
	it('carries tags and device IDs into custom rows and back', () => {
		const tags = formFromParams({ tag: { and: ['ci', 'linux'] } });
		const custom = switchMode(tags, 'custom', { tag: { and: ['ci', 'linux'] } });
		assert.deepEqual(custom.rows.map(r => [r.field, r.operator, r.values]), [['tag', 'and', ['ci', 'linux']]]);
		const devices = switchMode(formFromParams({ client_id: ['web-01'] }), 'custom');
		assert.deepEqual(devices.rows.map(r => [r.field, r.values]), [['client_id', ['web-01']]]);
	});
	it('never drops a rule when going to a shortcut and back', () => {
		const original = { client_id: ['a'], os_family: ['linux*'] };
		const custom = formFromParams(original);
		const devices = switchMode(custom, 'devices', original);
		assert.deepEqual(devices.clientIds, ['a']);
		devices.clientIds = ['a', 'b'];
		const back = switchMode(devices, 'custom', original);
		assert.deepEqual(paramsFromForm(back, original), { client_id: ['a', 'b'], os_family: ['linux*'] });
		const tagged = formFromParams({ tag: ['ci'], os: ['x'] });
		assert.deepEqual(paramsFromForm(switchMode(switchMode(tagged, 'tags'), 'custom')), { tag: ['ci'], os: ['x'] });
	});
	it('starts the form from edited JSON', () => {
		const json = switchMode(formFromParams({ tag: ['ci'] }), 'json');
		json.json = '{"hostname": ["web-*"], "os": ["linux"]}';
		const custom = switchMode(json, 'custom');
		assert.deepEqual(paramsFromForm(custom), { hostname: ['web-*'], os: ['linux'] });
		json.json = '{"tag": ["db"]}';
		assert.deepEqual(switchMode(json, 'tags').tags, ['db']);
	});
	it('refuses a tag rule without tags, which the server refuses', () => {
		const tags = formFromParams({ tag: ['ci'] });
		tags.tags = [];
		assert.match(formProblem(tags), /at least one tag/);
		const custom = formFromParams({ tag: ['ci'], os: ['x'] });
		custom.rows.find(r => r.field === 'tag')!.values = [];
		assert.match(formProblem(custom), /tag rule/);
	});
	it('starts custom rules with an empty tag row when nothing carries over', () => {
		const custom = switchMode(formFromParams({}), 'custom');
		assert.equal(custom.rows.length, 1);
		assert.equal(custom.rows[0]!.field, 'tag');
	});
	it('fills JSON from the current rules', () => {
		const json = switchMode(formFromParams({ tag: ['ci'] }), 'json');
		assert.deepEqual(JSON.parse(json.json), { tag: ['ci'] });
		assert.equal(json.jsonReason, '');
	});
	it('does not change the form it switches from', () => {
		const tags = formFromParams({ tag: ['ci'] });
		const custom = switchMode(tags, 'custom');
		custom.rows[0]!.values.push('web');
		assert.deepEqual(tags.tags, ['ci']);
	});
});

describe('rules in words', () => {
	it('says what devices a group takes', () => {
		assert.equal(describeRules({ tag: ['ci'], os_family: ['linux*'] }).text, 'Tagged ci and OS family linux*');
		assert.equal(describeRules({ client_id: ['a', 'b', 'c'] }).text, '3 chosen devices');
		assert.equal(describeRules({ client_id: ['web-01'] }).text, '1 chosen device');
		assert.equal(describeRules({ client_id: ['web-*'] }).text, 'Device ID web-*');
		assert.equal(describeRules({ client_id: ['web-*', 'db-01'] }).text, 'Device ID web-* or db-01');
		assert.equal(describeRules({ tag: ['ci', 'web', 'db'] }).text, 'Tagged ci, web or db');
		assert.equal(describeRules({ tag: { and: ['ci', 'linux'] } }).text, 'Tagged all of ci, linux');
		assert.equal(describeRules({ label: { site: ['lab-*'] } }).text, 'Label site = lab-*');
		assert.equal(describeRules({ os: ['linux'], client_id: ['a', 'b'] }).text, 'One of 2 chosen devices and OS linux');
		assert.equal(describeRules(stored({ hostname: ['web-*'] })).text, 'Hostname web-*');
	});
	it('warns about a group that matches no device', () => {
		for (const rules of [null, {}, stored({}), { client_id: [] }, { tag: ['ci'], os: [] }, { label: { site: [] } }]) {
			const s = describeRules(rules);
			assert.equal(s.matchesNothing, true, JSON.stringify(rules));
			assert.match(s.text, /matches no device/);
		}
		assert.equal(describeRules({}).text, 'No rules — matches no device');
		assert.equal(describeRules({ tag: ['ci'] }).matchesNothing, false);
	});
	it('names rules it doesn’t know', () => {
		assert.match(describeRules({ serial: ['x'] }).text, /serial x/i);
	});
	it('says administrators only for an empty list of user groups', () => {
		assert.equal(reachText([]), 'Administrators only');
		assert.equal(reachText(undefined), 'Administrators only');
		assert.equal(reachText(['dev', 'support']), 'dev, support');
	});
});

describe('the warning for groups that need approval', () => {
	it('is about groups matching only what devices report', () => {
		assert.equal(reportedFieldsOnly({ hostname: ['web-*'] }), true);
		assert.equal(reportedFieldsOnly(stored({ os_family: ['linux'], connection_state: ['connected'] })), true);
	});
	it('leaves tags, labels, device IDs and credentials alone: people set those', () => {
		assert.equal(reportedFieldsOnly({ tag: ['ci'] }), false);
		assert.equal(reportedFieldsOnly({ hostname: ['web-*'], tag: ['ci'] }), false);
		assert.equal(reportedFieldsOnly({ label: { site: ['lab'] } }), false);
		assert.equal(reportedFieldsOnly({ client_id: ['web-01'] }), false);
		assert.equal(reportedFieldsOnly({ client_auth_id: ['ci'], name: ['x'] }), false);
	});
	it('leaves the connection state alone (its own warning) and groups without rules', () => {
		assert.equal(reportedFieldsOnly({ connection_state: ['connected'] }), false);
		assert.equal(reportedFieldsOnly({}), false);
	});
});

describe('the body of a save', () => {
	const input = { id: ' ci-runners ', description: 'CI', allowedUserGroups: ['dev'], params: { tag: ['ci'] } };
	it('a new group sends the rules it built', () => {
		assert.deepEqual(clientGroupSavePayload(input, false), { id: 'ci-runners', description: 'CI', allowed_user_groups: ['dev'], params: { tag: ['ci'] } });
	});
	it('a new group without rules says so', () => {
		assert.deepEqual(clientGroupSavePayload({ ...input, params: {} }, false).params, {});
	});
	it('an edit leaves the rules out when they didn’t change, so the server keeps them as stored', () => {
		const payload = clientGroupSavePayload({ ...input, original: stored({ tag: ['ci'] }) }, true);
		assert.equal('params' in payload, false);
		assert.deepEqual(payload.allowed_user_groups, ['dev']);
	});
	it('an edit sends the rules when they changed', () => {
		const payload = clientGroupSavePayload({ ...input, params: { tag: ['ci'], os: ['linux'] }, original: { tag: ['ci'] } }, true);
		assert.deepEqual(payload.params, { tag: ['ci'], os: ['linux'] });
		assert.deepEqual(clientGroupSavePayload({ ...input, params: { tag: [] }, original: { tag: ['ci'] } }, true).params, { tag: [] });
	});
	it('an empty list of user groups is sent as one (administrators only)', () => {
		assert.deepEqual(clientGroupSavePayload({ ...input, allowedUserGroups: [] }, false).allowed_user_groups, []);
	});
});

describe('suggestions', () => {
	const devices: DeviceValues[] = [
		{ id: 'web-01', os_family: 'linux', tags: ['web', 'ci'], labels: { site: 'lab-1' }, ipv4: ['10.0.0.1'] },
		{ id: 'web-02', os_family: 'linux', tags: ['web'], labels: { site: 'lab-2', rack: 'r1' } },
		{ id: 'db-01', os_family: 'windows', tags: null, labels: null },
	];
	it('lists distinct values', () => {
		assert.deepEqual(suggestionsFor('tag', devices), ['ci', 'web']);
		assert.deepEqual(suggestionsFor('os_family', devices), ['linux', 'windows']);
		assert.deepEqual(suggestionsFor('client_id', devices), ['db-01', 'web-01', 'web-02']);
		assert.deepEqual(suggestionsFor('ipv4', devices), ['10.0.0.1']);
		assert.deepEqual(suggestionsFor('label', devices, 'site'), ['lab-1', 'lab-2']);
		assert.deepEqual(suggestionsFor('connection_state', []), ['connected', 'disconnected']);
		assert.deepEqual(labelKeysOf(devices), ['rack', 'site']);
	});
});

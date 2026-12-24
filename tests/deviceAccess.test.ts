import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { $Fetch } from 'ofetch';
import {
	addableGroups, afterOwnListRemoval, allowedWords, approvalWords, canRemoveFromGroup, deviceGroupLink, durationWords, groupTakesWords,
	labelsUsedBy, losingWithGroup, memberReason, notMemberReason, otherPathsOf, ownListOfDevice, ownListPayload, parseDeviceAccess,
	ruleFailWords, ruleMatchWords, ruleNeedWords, sortGroups, splitTags, tagEditErrorMessage, tagEditState, tagSuggestions,
	tagsGroupsAskFor, tagsToJoin, tagsUsedBy, viaWords, type DeviceAccessGroup, type RuleResult,
} from '../utils/deviceAccess.ts';

const { default: DeviceAccessModule } = await import('../repository/modules/deviceAccess.ts');

const rule = (over: Partial<RuleResult>): RuleResult => ({
	rule: 'tag', key: '', operator: 'or', patterns: [], values: [], matched: false, matched_values: [], ...over,
});
const group = (over: Partial<DeviceAccessGroup>): DeviceAccessGroup => ({
	id: 'g', description: '', member: false, held: false, no_rules: false, list_group: false, rules: [], allowed_user_groups: [],
	approval: null, ...over,
});

const ciRunners = group({
	id: 'ci-runners', member: true, allowed_user_groups: ['dev'],
	rules: [rule({ patterns: ['ci*'], values: ['ci', 'linux'], matched: true, matched_values: ['ci'] })],
	approval: { approver_group: 'leads', max_minutes: 60, recorded_only: false, recorded_kind: '' },
});
const webList = group({ id: 'web', member: true, list_group: true, allowed_user_groups: [], rules: [rule({ rule: 'client_id', operator: '', patterns: ['web-01'], values: ['web-01'], matched: true, matched_values: ['web-01'] })] });
const spare = group({ id: 'spare', list_group: true, no_rules: true });
const winOnly = group({ id: 'windows', rules: [rule({ rule: 'os_family', operator: '', patterns: ['windows*'], values: ['linux'] })] });

const sample = {
	data: {
		client_id: 'web-01', admins_only: false, own_list: ['support'],
		groups: [ciRunners, webList, spare, winOnly, { nope: true }],
		user_groups: [
			{ name: 'dev', via: [{ kind: 'client_group', id: 'ci-runners' }, { kind: 'device' }], approval: null },
			{ name: 'support', via: [{ kind: 'device' }, { kind: 'mystery' }], approval: null },
			{ name: 'ops', via: [{ kind: 'client_group', id: 'web' }], approval: { approver_group: '', max_minutes: 240, recorded_only: true, recorded_kind: 'recorded_desktop' } },
		],
		you: { admin: true, via: [], approval: null },
	},
};

describe('reading the access answer', () => {
	it('reads the contract shape, inside or outside its data envelope, and drops what it can’t read', () => {
		const a = parseDeviceAccess(sample)!;
		assert.equal(a.client_id, 'web-01');
		assert.deepEqual(a.own_list, ['support']);
		assert.equal(a.groups.length, 4);
		assert.deepEqual(a.user_groups[1]!.via, [{ kind: 'device' }]);
		assert.equal(a.user_groups[2]!.approval?.recorded_only, true);
		assert.equal(a.you?.admin, true);
		assert.equal(parseDeviceAccess(sample.data)?.groups.length, 4);
	});
	it('is null for anything else', () => {
		assert.equal(parseDeviceAccess('<!DOCTYPE html>'), null);
		assert.equal(parseDeviceAccess({ data: {} }), null);
		assert.equal(parseDeviceAccess({ data: { groups: [] } })?.you, null);
	});
});

describe('rules in words', () => {
	it('says why a rule matched', () => {
		assert.equal(ruleMatchWords(ciRunners.rules[0]!), 'tagged ci');
		assert.equal(ruleMatchWords(rule({ operator: 'and', matched: true, matched_values: ['ci', 'web'] })), 'tagged ci and web');
		assert.equal(ruleMatchWords(rule({ rule: 'os_family', operator: '', matched: true, matched_values: ['linux'] })), 'OS family linux');
		assert.equal(ruleMatchWords(rule({ rule: 'label', key: 'site', operator: '', matched: true, matched_values: ['lab-1'] })), 'label site=lab-1');
		assert.equal(ruleMatchWords(webList.rules[0]!), 'on its list of devices');
	});
	it('says what a rule asks for', () => {
		assert.equal(ruleNeedWords(rule({ patterns: ['ci', 'web', 'db'] })), 'tagged ci, web or db');
		assert.equal(ruleNeedWords(rule({ operator: 'and', patterns: ['ci', 'web'] })), 'tagged ci and web');
		assert.equal(ruleNeedWords(rule({ rule: 'label', key: 'site', operator: '', patterns: ['lab-*'] })), 'with label site=lab-*');
		assert.equal(ruleNeedWords(rule({ rule: 'os_family', operator: '', patterns: ['linux*', 'darwin'] })), 'with OS family linux* or darwin');
		assert.equal(ruleNeedWords(rule({ rule: 'hostname', operator: '', patterns: [] })), 'with no hostname allowed');
	});
	it('says why a rule failed, with what the device has', () => {
		assert.equal(ruleFailWords(rule({ patterns: ['ci'], values: ['linux'] })), 'takes devices tagged ci — this device’s tags: linux');
		assert.equal(ruleFailWords(rule({ patterns: ['ci'] })), 'takes devices tagged ci — this device has no tags');
		assert.equal(ruleFailWords(rule({ rule: 'label', key: 'site', operator: '', patterns: ['lab-*'] })), 'takes devices with label site=lab-* — this device has no label site');
		assert.equal(notMemberReason(winOnly), 'takes devices with OS family windows* — this device has linux');
		assert.equal(notMemberReason(spare), 'has no rules yet, so it takes no devices');
	});
	it('explains membership and what a group takes', () => {
		assert.equal(memberReason(ciRunners), 'tagged ci');
		assert.equal(memberReason(group({ member: true, rules: [ciRunners.rules[0]!, rule({ rule: 'os', operator: '', matched: true, matched_values: ['ubuntu'] })] })), 'tagged ci and OS ubuntu');
		assert.match(memberReason(group({ held: true, member: true })), /^held — no longer matches; an administrator can release it/);
		assert.equal(groupTakesWords(ciRunners), 'ci-runners takes devices tagged ci*');
		assert.equal(groupTakesWords(webList), 'web takes devices chosen one by one');
	});
});

describe('paths and approvals in words', () => {
	it('names each path', () => {
		const groups = parseDeviceAccess(sample)!.groups;
		assert.equal(viaWords({ kind: 'client_group', id: 'ci-runners' }, groups), 'through device group ci-runners — tagged ci');
		assert.equal(viaWords({ kind: 'device' }, groups), 'on this device’s own list');
		assert.equal(viaWords({ kind: 'client_group', id: 'gone' }, groups), 'through device group gone');
	});
	it('says what an approval needs', () => {
		assert.equal(approvalWords(ciRunners.approval), 'needs approval from leads, up to 60 min');
		assert.equal(approvalWords({ approver_group: 'leads', max_minutes: 60, recorded_only: true, recorded_kind: '' }), 'needs approval from leads, up to 60 min, recorded terminal only');
		assert.equal(approvalWords({ approver_group: '', max_minutes: 240, recorded_only: true, recorded_kind: 'recorded_session' }), 'needs approval from an administrator, up to 4 h, recorded terminal or remote desktop only');
		assert.equal(approvalWords(null), '');
		assert.deepEqual([90, 150, 2880, 1440].map(durationWords), ['90 min', '150 min', '2 days', '1 day']);
	});
	it('says who a group lets in', () => {
		assert.equal(allowedWords(ciRunners), 'lets in dev');
		assert.equal(allowedWords(group({ allowed_user_groups: ['dev', 'ops', 'qa'] })), 'lets in dev, ops and qa');
		assert.equal(allowedWords(webList), 'Administrators only');
	});
});

describe('device-list groups', () => {
	const groups = [ciRunners, webList, spare, winOnly, group({ id: 'b-list', list_group: true }), group({ id: 'held-list', list_group: true, held: true })];
	it('offers only device-list groups the device isn’t in, by name', () => {
		assert.deepEqual(addableGroups(groups).map(g => g.id), ['b-list', 'spare']);
	});
	it('removes only from device-list groups it is on', () => {
		assert.equal(canRemoveFromGroup(webList), true);
		assert.equal(canRemoveFromGroup(ciRunners), false, 'rule-based');
		assert.equal(canRemoveFromGroup(spare), false, 'not a member');
	});
	it('sorts members first (held last), then the others', () => {
		const s = sortGroups([winOnly, group({ id: 'a-held', held: true, member: true }), webList, ciRunners, spare]);
		assert.deepEqual(s.members.map(g => g.id), ['ci-runners', 'web', 'a-held']);
		assert.deepEqual(s.others.map(g => g.id), ['spare', 'windows']);
	});
	it('tells who loses access with the group', () => {
		const access = parseDeviceAccess(sample);
		assert.deepEqual(losingWithGroup('web', access), ['ops']);
		assert.deepEqual(losingWithGroup('ci-runners', access), [], 'dev is also on the own list');
	});
	it('links to the device group', () => {
		assert.equal(deviceGroupLink('ci runners'), '/device-groups#ci%20runners');
	});
});

describe('getting into a rule-based group by a tag', () => {
	it('offers the tag of a plain tag rule', () => {
		assert.deepEqual(tagsToJoin(group({ rules: [rule({ patterns: ['ci'] })] }), []), ['ci']);
		assert.deepEqual(tagsToJoin(group({ rules: [rule({ patterns: ['ci*', 'build'] })] }), []), ['build'], 'the first plain one');
		assert.deepEqual(tagsToJoin(group({ rules: [rule({ operator: 'and', patterns: ['ci', 'web'] })] }), ['CI']), ['web'], 'what is missing');
	});
	it('offers nothing when a tag alone can’t do it', () => {
		assert.equal(tagsToJoin(group({ rules: [rule({ patterns: ['ci*'] })] }), []), null);
		assert.equal(tagsToJoin(group({ rules: [rule({ operator: 'and', patterns: ['ci', 'w*'] })] }), []), null);
		assert.equal(tagsToJoin(group({ rules: [rule({ patterns: ['ci'] }), winOnly.rules[0]!] }), []), null);
		assert.equal(tagsToJoin(winOnly, []), null);
		assert.equal(tagsToJoin(ciRunners, ['ci']), null, 'a member already');
	});
});

describe('tags and labels', () => {
	const labelled = group({ id: 'lab', member: true, rules: [rule({ rule: 'label', key: 'site', operator: '', patterns: ['lab-*'], values: ['lab-1'], matched: true, matched_values: ['lab-1'] })] });
	it('shows which groups use a tag or label', () => {
		assert.deepEqual(tagsUsedBy([ciRunners, winOnly, group({ id: 'ci-2', member: true, rules: [rule({ patterns: ['c*'], matched: true, matched_values: ['ci'] })] })]), { ci: ['ci-runners', 'ci-2'] });
		assert.deepEqual(labelsUsedBy([labelled, ciRunners]), { site: ['lab'] });
	});
	it('suggests tags of other devices and of groups, not the device’s own', () => {
		assert.deepEqual(tagsGroupsAskFor([ciRunners, group({ rules: [rule({ patterns: ['build', 'x*'] })] })]), ['build']);
		assert.deepEqual(tagSuggestions([['web', 'CI'], ['db', ' ']], ['build'], ['ci']), ['build', 'db', 'web']);
	});
	it('splits tags typed with commas', () => {
		assert.deepEqual(splitTags(' ci, web ,,ci'), ['ci', 'web']);
	});
	it('edits offline only where the server keeps them', () => {
		assert.deepEqual(tagEditState({ serverAttributes: true, online: false, needsRequest: false }), { can: true, reason: '' });
		assert.equal(tagEditState({ serverAttributes: false, online: true, needsRequest: false }).can, true);
		const off = tagEditState({ serverAttributes: false, online: false, needsRequest: false });
		assert.equal(off.can, false);
		assert.match(off.reason, /online/);
		assert.equal(tagEditState({ serverAttributes: true, online: true, needsRequest: true }).can, false);
	});
	it('explains the older server’s refusals', () => {
		assert.match(tagEditErrorMessage({ status: 404 }, false), /offline/);
		assert.match(tagEditErrorMessage({ response: { status: 409 }, data: { errors: [{ title: 'attributes file path not set' }] } }, false), /configuration file/);
		assert.equal(tagEditErrorMessage({ status: 400, data: { errors: [{ title: 'bad tag' }] } }, true), 'Couldn’t save the tags and labels: bad tag');
	});
});

describe('the device’s own list', () => {
	it('sends each name once, trimmed and sorted, never Administrators', () => {
		assert.deepEqual(ownListPayload([' support', 'dev', 'support', '', 'Administrators']), { allowed_user_groups: ['dev', 'support'] });
		assert.deepEqual(ownListPayload([]), { allowed_user_groups: [] });
	});
	it('reads it from the device payload of an older server', () => {
		assert.deepEqual(ownListOfDevice({ allowed_user_groups: ['dev'] }), ['dev']);
		assert.deepEqual(ownListOfDevice({ allowed_user_groups: null }), []);
		assert.deepEqual(ownListOfDevice(undefined), []);
	});
	it('says whether a user group keeps access when taken off it', () => {
		const access = parseDeviceAccess(sample);
		assert.deepEqual(afterOwnListRemoval('dev', access), { keeps: true, through: ['ci-runners'] });
		assert.deepEqual(afterOwnListRemoval('support', access), { keeps: false, through: [] });
		assert.deepEqual(otherPathsOf('dev', access), ['ci-runners']);
	});
});

describe('the calls', () => {
	const moduleWith = (answer: unknown) => {
		const calls: { url: string; options: Record<string, unknown> }[] = [];
		const fetcher = (async (url: string, options: Record<string, unknown>) => {
			calls.push({ url, options });
			if (answer instanceof Error) throw answer;
			return answer;
		}) as unknown as $Fetch;
		return { api: new DeviceAccessModule(fetcher), calls };
	};
	it('reads the access of a device', async () => {
		const { api, calls } = moduleWith(sample);
		const a = await api.access('web/01');
		assert.equal(calls[0]!.url, '/api/v1/clients/web%2F01/access');
		assert.equal(calls[0]!.options.method, 'GET');
		assert.equal(a.groups[0]!.id, 'ci-runners');
	});
	it('refuses an answer it can’t read', async () => {
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.access('web-01'));
	});
	it('saves the own list, adds to and removes from a group', async () => {
		const { api, calls } = moduleWith(undefined);
		await api.setOwnList('web-01', ['support', 'dev', 'dev']);
		await api.addToGroup('ci runners', 'web-01');
		await api.removeFromGroup('ci runners', 'web/01');
		assert.deepEqual(calls.map(c => [c.options.method, c.url, c.options.body]), [
			['POST', '/api/v1/clients/web-01/acl', { allowed_user_groups: ['dev', 'support'] }],
			['POST', '/api/v1/client-groups/ci%20runners/clients', { client_id: 'web-01' }],
			['DELETE', '/api/v1/client-groups/ci%20runners/clients/web%2F01', undefined],
		]);
	});
});

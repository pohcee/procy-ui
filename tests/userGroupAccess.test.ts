import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import { PERMISSION_INFO, clientGroupsAllowing, deleteConsequences, membersOf, permissionLabel, reachesText, sameSet } from '../utils/userGroupAccess.ts';

describe('user groups and device groups', () => {
	it('lists the members and the device groups that allow a user group', () => {
		const users = [{ username: 'bob', groups: ['support'] }, { username: 'alice', groups: ['support', 'dev'] }, { username: 'eve', groups: null }];
		assert.deepEqual(membersOf(users, 'support'), ['alice', 'bob']);
		assert.deepEqual(membersOf(users, 'none'), []);
		const groups = [{ id: 'web', allowed_user_groups: ['support'] }, { id: 'ci-runners', allowed_user_groups: ['support', 'dev'] }, { id: 'db', allowed_user_groups: null }];
		assert.deepEqual(clientGroupsAllowing(groups, 'support'), ['ci-runners', 'web']);
	});
	it('compares lists as sets', () => {
		assert.equal(sameSet(['a', 'b'], ['b', 'a']), true);
		assert.equal(sameSet(['a'], ['a', 'b']), false);
		assert.equal(sameSet([], []), true);
	});
	it('says how many devices a group reaches', () => {
		assert.equal(reachesText(3, 'support'), '3 devices');
		assert.equal(reachesText(1, 'support'), '1 device');
		assert.equal(reachesText(0, 'support'), 'No devices');
		assert.equal(reachesText(undefined, 'support'), '—');
		assert.equal(reachesText(0, 'Administrators'), 'Every device');
	});
});

describe('deleting a user group', () => {
	const usage = { members: ['alice', 'bob'], clientGroups: ['ci-runners'], devices: [{ id: 'web-01', name: 'web-01' }] };
	it('lists where it is used and says those references are removed', () => {
		const lines = deleteConsequences(usage, true);
		assert.match(lines[0]!, /2 members lose the permissions/);
		assert.match(lines[1]!, /removed from 1 device group: ci-runners/);
		assert.match(lines[2]!, /own list of 1 device: web-01/);
	});
	it('warns on an older server, which keeps the name on device groups', () => {
		const lines = deleteConsequences({ ...usage, devices: [] }, false);
		assert.match(lines[1]!, /still name it: ci-runners.*new group with this name/);
		assert.equal(lines.length, 2);
	});
	it('says when nothing uses it', () => {
		assert.deepEqual(deleteConsequences({ members: [], clientGroups: [], devices: [] }, true), ['It has no members and no device access.']);
	});
	it('shortens long device lists', () => {
		const devices = Array.from({ length: 7 }, (_, i) => ({ id: `d${i}`, name: '' }));
		assert.match(deleteConsequences({ members: [], clientGroups: [], devices }, true)[0]!, /d0, d1, d2, d3, d4 and 2 more/);
	});
});

test('permissionLabel: words for known permissions, the key otherwise', () => {
	assert.equal(permissionLabel('tunnels'), 'Connect');
	assert.equal(permissionLabel('commands'), 'Run commands and scripts');
	assert.equal(permissionLabel('something_new'), 'something_new');
	for (const key of ['tunnels', 'commands', 'uploads', 'monitoring', 'scheduler', 'vault', 'auditlog', 'recordings']) {
		assert.ok(PERMISSION_INFO[key]?.help, key);
	}
});

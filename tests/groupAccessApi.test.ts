import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { $Fetch } from 'ofetch';

const { default: GroupAccessModule } = await import('../repository/modules/groupAccess.ts');

const moduleWith = (...answers: unknown[]) => {
	const calls: { url: string; options: Record<string, unknown> }[] = [];
	const fetcher = (async (url: string, options: Record<string, unknown>) => {
		calls.push({ url, options });
		const answer = answers.length > 1 ? answers.shift() : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	}) as unknown as $Fetch;
	return { api: new GroupAccessModule(fetcher), calls };
};

describe('the device group preview', () => {
	it('posts the rules, and the group being edited', async () => {
		const preview = { total: 2, connected: 1, clients: [], truncated: false, leaving: [] };
		const { api, calls } = moduleWith({ data: preview });
		assert.deepEqual(await api.preview({ tag: ['ci'] }, 'ci-runners'), preview);
		assert.equal(calls[0]!.url, '/api/v1/client-groups/preview');
		assert.equal(calls[0]!.options.method, 'POST');
		assert.deepEqual(calls[0]!.options.body, { params: { tag: ['ci'] }, group_id: 'ci-runners' });
	});
	it('leaves group_id out for a new group', async () => {
		const { api, calls } = moduleWith({ data: { total: 0 } });
		await api.preview({});
		assert.deepEqual(calls[0]!.options.body, { params: {} });
	});
});

describe('user group access', () => {
	it('reads what a group reaches, with the name escaped', async () => {
		const { api, calls } = moduleWith({ data: { members: ['alice'], client_groups: [], devices: [], num_devices: 0 } });
		assert.deepEqual((await api.userGroupAccess('ops team')).members, ['alice']);
		assert.equal(calls[0]!.url, '/api/v1/user-groups/ops%20team/access');
	});
	it('sets members and device groups with PUT', async () => {
		const { api, calls } = moduleWith({});
		await api.setMembers('support', ['alice@example.com']);
		await api.setClientGroups('support', ['ci-runners']);
		assert.deepEqual(calls.map(c => [c.options.method, c.url, c.options.body]), [
			['PUT', '/api/v1/user-groups/support/members', { users: ['alice@example.com'] }],
			['PUT', '/api/v1/user-groups/support/client-groups', { client_groups: ['ci-runners'] }],
		]);
	});
});

describe('lists', () => {
	it('pages through device groups until the count is reached', async () => {
		const page = Array.from({ length: 500 }, (_, i) => ({ id: `g${i}` }));
		const { api, calls } = moduleWith({ data: page, meta: { count: 501 } }, { data: [{ id: 'last' }], meta: { count: 501 } });
		assert.equal((await api.allClientGroups()).length, 501);
		assert.equal(calls.length, 2);
		assert.match(decodeURIComponent(calls[1]!.url), /page\[offset\]=500/);
		assert.match(decodeURIComponent(calls[0]!.url), /fields\[client_groups\]=.*num_clients_connected/);
	});
	it('asks devices for every value rules match on', async () => {
		const { api, calls } = moduleWith({ data: [{ id: 'web-01' }], meta: { count: 1 } });
		await api.devicesForRules();
		assert.match(decodeURIComponent(calls[0]!.url), /fields\[clients\]=.*hostname.*labels/);
	});
});

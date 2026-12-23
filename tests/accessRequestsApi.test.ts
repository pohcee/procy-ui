import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { $Fetch } from 'ofetch';

const { default: AccessRequestsModule } = await import('../repository/modules/accessRequests.ts');

const moduleWith = (answer: unknown) => {
	const calls: { url: string; options: Record<string, unknown> }[] = [];
	const fetcher = (async (url: string, options: Record<string, unknown>) => {
		calls.push({ url, options });
		if (answer instanceof Error) throw answer;
		return answer;
	}) as unknown as $Fetch;
	return { api: new AccessRequestsModule(fetcher), calls };
};
const failure = (status: number) => Object.assign(new Error(`${status}`), { name: 'FetchError', response: { status } });

describe('whether the server has access requests', () => {
	it('asks once for the policies', async () => {
		const { api, calls } = moduleWith({ data: [] });
		assert.deepEqual(await api.policies(), []);
		assert.equal(calls.length, 1);
		assert.equal(calls[0]!.url, '/api/v1/access-requests/policies');
	});
	it('is no on an older server', async () => {
		assert.equal(await moduleWith(failure(404)).api.policies(), null);
		assert.equal(await moduleWith('<!DOCTYPE html>').api.policies(), null);
	});
	it('is unknown after any other failure', async () => {
		await assert.rejects(moduleWith(failure(503)).api.policies());
	});
});

describe('the calls', () => {
	it('save a policy and read the public ports that stay open', async () => {
		const { api, calls } = moduleWith({ data: { policy: { group_id: 'g/1', approver_group: 'ops', max_minutes: 60 }, closed_public_tunnels: [{ client_id: 'c', client_name: 'n', tunnel_id: 't', port: 20001 }] } });
		const out = await api.savePolicy('g/1', { approver_group: 'ops', max_minutes: 60 });
		assert.equal(calls[0]!.url, '/api/v1/access-requests/policies/g%2F1');
		assert.equal(calls[0]!.options.method, 'PUT');
		assert.equal(out.policy?.approver_group, 'ops');
		assert.equal(out.closedPublicTunnels[0]?.port, 20001);
		assert.deepEqual(out.doorsIntoDevices, [], 'none, also from a server before them');
	});
	it('read the tunnels between devices into devices that need approval', async () => {
		const saved = moduleWith({ data: { policy: { group_id: 'g' }, doors_into_devices: [{ id: 'd1', name: 'RDP', exit_client_id: 'c1' }, { nope: 1 }] } });
		assert.deepEqual((await saved.api.savePolicy('g', { approver_group: '', max_minutes: 60 })).doorsIntoDevices, [{ id: 'd1', name: 'RDP', exit_client_id: 'c1' }]);
		const { api, calls } = moduleWith({ data: [{ id: 'd1', name: 'RDP', exit_client_id: 'c1' }] });
		assert.deepEqual((await api.doorsInto())?.map(d => d.id), ['d1']);
		assert.equal(calls[0]!.url, '/api/v1/access-requests/doors');
		assert.equal(await moduleWith(failure(404)).api.doorsInto(), null, 'an older server');
		assert.equal(await moduleWith(failure(403)).api.doorsInto(), null, 'not an administrator');
	});
	it('approve with a shorter time, deny and end by ID', async () => {
		const { api, calls } = moduleWith({ data: { id: 'r1', state: 'approved' } });
		assert.equal((await api.approve('r1', { minutes: 30 }))?.state, 'approved');
		await api.deny('r1');
		await api.end('r1');
		assert.deepEqual(calls.map(c => [c.options.method, c.url]), [
			['POST', '/api/v1/access-requests/r1/approve'],
			['POST', '/api/v1/access-requests/r1/deny'],
			['POST', '/api/v1/access-requests/r1/end'],
		]);
		assert.deepEqual(calls[0]!.options.body, { minutes: 30 });
	});
	it('approve an agent\'s request with the hash of the details shown', async () => {
		const { api, calls } = moduleWith({ data: { id: 'r1', state: 'approved' } });
		await api.approve('r1', { details_hash: 'h1' });
		assert.deepEqual(calls[0]!.options.body, { details_hash: 'h1' });
	});
	it('list by state', async () => {
		const { api, calls } = moduleWith({ data: [{ id: 'r1', state: 'pending', can_decide: true }] });
		const list = await api.list('pending');
		assert.equal(calls[0]!.url, '/api/v1/access-requests?state=pending');
		assert.equal(list[0]?.can_decide, true);
	});
	it('list held devices and release one', async () => {
		const { api, calls } = moduleWith({ data: [{ group_id: 'g/1', client_id: 'c 1', client_name: 'n', since: 's', left_at: 'l' }] });
		assert.deepEqual((await api.held())?.map(h => h.client_id), ['c 1']);
		assert.equal(calls[0]!.url, '/api/v1/access-requests/held');
		await api.release('g/1', 'c 1');
		assert.deepEqual([calls[1]!.options.method, calls[1]!.url], ['POST', '/api/v1/access-requests/held/g%2F1/c%201/release']);
		assert.equal(await moduleWith(failure(404)).api.held(), null, 'an older server');
		assert.equal(await moduleWith(failure(403)).api.held(), null, 'not an administrator');
		await assert.rejects(moduleWith(failure(503)).api.held());
	});
	it('count a web page instead of a list as a server without them', async () => {
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.devices(), { status: 404 });
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.list(), { status: 404 });
	});
});

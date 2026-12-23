import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { $Fetch } from 'ofetch';

const { default: DoorsModule } = await import('../repository/modules/doors.ts');

const moduleWith = (answer: unknown) => {
	const calls: { url: string; options: Record<string, unknown> }[] = [];
	const fetcher = (async (url: string, options: Record<string, unknown>) => {
		calls.push({ url, options });
		if (answer instanceof Error) throw answer;
		return answer;
	}) as unknown as $Fetch;
	return { api: new DoorsModule(fetcher), calls };
};
const failure = (status: number) => Object.assign(new Error(`${status}`), { name: 'FetchError', response: { status } });

describe('whether the server has doors', () => {
	it('asks once, with a question that is cheap to answer', async () => {
		const { api, calls } = moduleWith({ data: [] });
		assert.equal(await api.available(), true);
		assert.equal(calls.length, 1);
		assert.match(decodeURIComponent(calls[0]!.url), /^\/api\/v1\/doors\?filter\[client_id\]=/);
		assert.ok(calls[0]!.options.timeout, 'an answer that never comes is given up');
	});
	it('is no when doors are off, the server is older, or the user may not see them', async () => {
		assert.equal(await moduleWith(failure(404)).api.available(), false);
		assert.equal(await moduleWith(failure(403)).api.available(), false);
		assert.equal(await moduleWith('<!DOCTYPE html>').api.available(), false);
	});
	it('is unknown after any other failure, which isn’t tried again at once', async () => {
		const { api, calls } = moduleWith(failure(503));
		await assert.rejects(api.available());
		assert.equal(calls.length, 1);
	});
});

describe('the calls', () => {
	it('escape the ID and send whole doors', async () => {
		const input = {
			name: 'n', entry_client_id: 'a', entry_client_ids: ['a'], listen: '192.0.2.1:1', sources: ['192.0.2.2'], exit_client_id: 'b', exit_client_ids: ['b'],
			target: '127.0.0.1:1', enabled: false,
		};
		const { api, calls } = moduleWith({ data: { id: 'a/b', ...input } });
		assert.equal((await api.update('a/b', input)).id, 'a/b');
		assert.equal(calls[0]!.url, '/api/v1/doors/a%2Fb');
		assert.equal(calls[0]!.options.method, 'PUT');
		assert.deepEqual(calls[0]!.options.body, input);
	});
	it('send all entry and exit devices in order, and read the state of each', async () => {
		const input = {
			name: 'n', entry_client_id: 'e1', entry_client_ids: ['e1', 'e2'], listen: '192.0.2.1:1', sources: ['192.0.2.2'],
			exit_client_id: 'x1', exit_client_ids: ['x1', 'x2', 'x3'], target: '127.0.0.1:1', enabled: true,
		};
		const devices = ['e1', 'e2', 'x1', 'x2', 'x3'].map(id => ({ client_id: id, role: id[0] === 'e' ? 'entry' : 'exit', name: id, status: id[0] === 'e' ? 'listening' : 'ready' }));
		const { api, calls } = moduleWith({ data: { id: 'd1', ...input, status: 'degraded', devices } });
		const door = await api.create(input);
		assert.equal(calls[0]!.options.method, 'POST');
		assert.deepEqual(calls[0]!.options.body, input);
		assert.equal(door.status, 'degraded');
		assert.deepEqual(door.exitIds, ['x1', 'x2', 'x3']);
		assert.deepEqual(door.devices.map(d => d.role), ['entry', 'entry', 'exit', 'exit', 'exit']);
	});
	it('count a web page instead of a list as a server without them', async () => {
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.list(), { status: 404 });
	});
	it('refuse an answer that isn’t a door', async () => {
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.list(), /doesn’t answer/);
	});
});

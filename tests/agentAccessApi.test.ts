import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { $Fetch } from 'ofetch';

const { default: AgentAccessModule } = await import('../repository/modules/agentAccess.ts');
const { newTool } = await import('../utils/agentAccess.ts');

const moduleWith = (answer: unknown) => {
	const calls: { url: string; options: Record<string, unknown> }[] = [];
	const fetcher = (async (url: string, options: Record<string, unknown>) => {
		calls.push({ url, options });
		if (answer instanceof Error) throw answer;
		return answer;
	}) as unknown as $Fetch;
	return { api: new AgentAccessModule(fetcher), calls };
};
const failure = (status: number) => Object.assign(new Error(`${status}`), { name: 'FetchError', response: { status } });

describe('whether the server has agent access', () => {
	it('asks once for the settings', async () => {
		const { api, calls } = moduleWith({ data: { enabled: false } });
		assert.equal((await api.settings())?.enabled, false);
		assert.equal(calls.length, 1);
		assert.equal(calls[0]!.url, '/api/v1/agent-access/settings');
	});
	it('is no on an older server', async () => {
		assert.equal(await moduleWith(failure(404)).api.settings(), null);
		assert.equal(await moduleWith('<!DOCTYPE html>').api.settings(), null);
	});
	it('is unknown after any other failure', async () => {
		await assert.rejects(moduleWith(failure(503)).api.settings());
		await assert.rejects(moduleWith(failure(403)).api.settings());
	});
});

describe('the calls', () => {
	it('turn the switch', async () => {
		const { api, calls } = moduleWith({ data: { enabled: false, updated_by: 'admin' } });
		const s = await api.saveSettings(false);
		assert.equal(s.updated_by, 'admin');
		assert.equal(calls[0]!.options.method, 'PUT');
		assert.deepEqual(calls[0]!.options.body, { enabled: false });
	});
	it('manage agents by ID', async () => {
		const { api, calls } = moduleWith({ data: { id: 'a/1', name: 'bot' } });
		await api.createAgent({ name: 'bot', description: '', enabled: true, rate_per_minute: 30, max_concurrent: 2 });
		await api.saveAgent('a/1', { name: 'bot', description: '', enabled: false, rate_per_minute: 30, max_concurrent: 2 });
		await api.deleteAgent('a/1');
		assert.deepEqual(calls.map(c => [c.options.method, c.url]), [
			['POST', '/api/v1/agent-access/agents'],
			['PUT', '/api/v1/agent-access/agents/a%2F1'],
			['DELETE', '/api/v1/agent-access/agents/a%2F1'],
		]);
	});
	it('create a token and read it once', async () => {
		const { api, calls } = moduleWith({ data: { id: 't1', name: 'x', token: 'secret' } });
		assert.equal((await api.createToken('a1', { name: 'x' })).token, 'secret');
		await api.deleteToken('a1', 't1');
		assert.equal(calls[0]!.url, '/api/v1/agent-access/agents/a1/tokens');
		assert.equal(calls[1]!.url, '/api/v1/agent-access/agents/a1/tokens/t1');
	});
	it('save a tool with the body of its kind', async () => {
		const { api, calls } = moduleWith({ data: { id: 't1', name: 'x', kind: 'http' } });
		await api.saveTool('t1', { ...newTool('http'), name: 'x' });
		assert.equal(calls[0]!.url, '/api/v1/agent-access/tools/t1');
		assert.equal('script' in (calls[0]!.options.body as object), false);
	});
	it('read the definition agents see', async () => {
		const { api, calls } = moduleWith({ data: { name: 'x', inputSchema: {} } });
		assert.deepEqual(await api.definition('t1'), { name: 'x', inputSchema: {} });
		assert.equal(calls[0]!.url, '/api/v1/agent-access/tools/t1/definition');
	});
	it('list calls with filters', async () => {
		const { api, calls } = moduleWith({ data: [{ id: 'k', state: 'done' }] });
		const list = await api.calls({ agent_id: 'a', limit: 50 });
		assert.equal(calls[0]!.url, '/api/v1/agent-access/calls?agent_id=a&limit=50');
		assert.equal(list[0]?.state, 'done');
	});
	it('count a web page instead of a list as a server without them', async () => {
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.agents(), { status: 404 });
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.tools(), { status: 404 });
		await assert.rejects(moduleWith('<!DOCTYPE html>').api.calls(), { status: 404 });
	});
});

describe('an agent request for its approver', () => {
	it('reads what the approver is shown', async () => {
		const { api, calls } = moduleWith({ data: { request_id: 'r/1', agent: 'ops', tool: 'api', purpose: 'call', body: '{}<U+202E>', body_bytes: 5 } });
		const d = await api.requestDetails('r/1');
		assert.equal(d?.body, '{}<U+202E>');
		assert.equal(calls[0]!.url, '/api/v1/agent-access/requests/r%2F1');
	});
	it('is nothing for a request no agent filed, or on an older server', async () => {
		assert.equal(await moduleWith(failure(404)).api.requestDetails('r1'), null);
		await assert.rejects(moduleWith(failure(500)).api.requestDetails('r1'));
	});
});

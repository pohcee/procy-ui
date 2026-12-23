import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	agentBody, agentNameProblem, agentProblems, approvalChoices, callOutcomeText, callStateLabel, callsQuery,
	claudeCodeSnippet, cursorSnippet, DEFAULT_APPROVAL, headerNameProblem, hostProblem, isWriteMethod, newAgentForm,
	newParam, newTool, newerVersion, paramNameProblem, paramProblems, paramVariable, parseAgent, parseAgents, parseCall,
	parseCalls, parseEndpoint, parseSettings, parseToken, parseTool, parseTools, pathPrefixProblem, portProblem,
	agentApproveBlock, isAgentRequester, markNonAscii, parseRequestDetails, setToolKind, sudoSystems, tokenBody, toolBody, toolNameProblem, toolProblems,
	vscodeSnippet, writeMethods,
	type Tool, type ToolParam,
} from '../utils/agentAccess.ts';

const scriptTool = (over: Partial<Tool> = {}): Tool => {
	const t = newTool('script');
	return { ...t, name: 'restart_web', title: 'Restart web', description: 'Restarts it', client_ids: ['c1'], agent_ids: ['a1'], script: { entry_id: 'e1', version: 3, params: [] }, ...over };
};
const httpTool = (over: Partial<Tool> = {}): Tool => {
	const t = newTool('http');
	return { ...t, name: 'grafana', client_ids: ['c1'], agent_ids: ['a1'], http: { ...t.http!, host: '127.0.0.1', port: 3000, path_prefixes: ['/api'] }, ...over };
};
const param = (over: Partial<ToolParam> = {}): ToolParam => ({ ...newParam(), name: 'service', ...over });

describe('the settings answer', () => {
	it('reads the switch', () => {
		assert.deepEqual(parseSettings({ data: { enabled: true, updated_at: 't', updated_by: 'u' } }), { enabled: true, updated_at: 't', updated_by: 'u' });
	});
	it('is null for an answer that is no settings (the web page of an older server)', () => {
		assert.equal(parseSettings('<!DOCTYPE html>'), null);
		assert.equal(parseSettings({ data: [] }), null);
		assert.equal(parseSettings({ data: { other: 1 } }), null);
	});
	it('reads the endpoint', () => {
		assert.equal(parseEndpoint({ data: { url: 'https://example.com/api/v1/mcp' } }), 'https://example.com/api/v1/mcp');
		assert.equal(parseEndpoint({ data: {} }), '');
	});
});

describe('agents', () => {
	it('have lowercase names of at most 40 characters', () => {
		assert.equal(agentNameProblem('ops-bot'), '');
		assert.equal(agentNameProblem('a'), '');
		assert.equal(agentNameProblem('9x'), '');
		assert.match(agentNameProblem(''), /name/);
		assert.match(agentNameProblem('Ops'), /lowercase/);
		assert.match(agentNameProblem('-ops'), /start/);
		assert.match(agentNameProblem('a'.repeat(41)), /40/);
		assert.match(agentNameProblem('ops bot'), /lowercase/);
	});
	it('start at 30 calls a minute and 2 at once, enabled', () => {
		const f = newAgentForm();
		assert.equal(f.rate_per_minute, 30);
		assert.equal(f.max_concurrent, 2);
		assert.equal(f.enabled, true);
	});
	it('keep the limits within range', () => {
		assert.deepEqual(agentProblems({ ...newAgentForm(), name: 'x', rate_per_minute: 0, max_concurrent: 21 }), {
			rate_per_minute: 'From 1 to 600.',
			max_concurrent: 'From 1 to 20.',
		});
		assert.deepEqual(agentProblems({ ...newAgentForm(), name: 'x', rate_per_minute: 600, max_concurrent: 1 }), {});
		assert.equal(agentProblems({ ...newAgentForm(), name: 'x', rate_per_minute: 1.5 }).rate_per_minute, 'From 1 to 600.');
	});
	it('send numbers and a trimmed description', () => {
		assert.deepEqual(agentBody({ name: ' x ', description: ' d ', enabled: false, rate_per_minute: '10' as unknown as number, max_concurrent: 3 }), {
			name: 'x', description: 'd', enabled: false, rate_per_minute: 10, max_concurrent: 3,
		});
	});
	it('are read defensively', () => {
		const a = parseAgent({ id: 'a1', name: 'bot', rate_per_minute: 10 })!;
		assert.equal(a.max_concurrent, 2);
		assert.equal(a.enabled, false);
		assert.equal(parseAgent({ name: 'x' }), null);
		assert.deepEqual(parseAgents({ data: [{ id: 'a' }, 5] })!.map(x => x.id), ['a']);
		assert.equal(parseAgents('<html>'), null);
	});
	it('have tokens, shown once', () => {
		const t = parseToken({ data: { id: 't1', name: 'laptop', token: 'secret', expires_at: null } })!;
		assert.equal(t.token, 'secret');
		assert.equal(t.expires_at, '');
	});
	it('send a token expiry as the end of the chosen day, or none', () => {
		assert.deepEqual(tokenBody(' laptop ', ''), { name: 'laptop' });
		const b = tokenBody('x', '2027-01-31');
		assert.equal(b.expires_at, new Date('2027-01-31T23:59:59').toISOString());
	});
});

describe('tools', () => {
	it('have names agents can call, not starting with procy_', () => {
		assert.equal(toolNameProblem('restart_web.v2-x'), '');
		assert.match(toolNameProblem(''), /name/);
		assert.match(toolNameProblem('a b'), /letters/);
		assert.match(toolNameProblem('x'.repeat(65)), /64/);
		assert.match(toolNameProblem('procy_list'), /procy_/);
	});
	it('need a person’s approval for every call of a script by default', () => {
		const t = newTool('script');
		assert.equal(t.approval, 'always');
		assert.equal(DEFAULT_APPROVAL.script, 'always');
		assert.ok(t.script);
		assert.equal(t.http, undefined);
	});
	it('are read-only for HTTP by default, with approval for writes', () => {
		const t = newTool('http');
		assert.equal(t.approval, 'writes');
		assert.deepEqual(t.http!.methods, ['GET', 'HEAD']);
		assert.equal(t.http!.max_response_bytes, 65536);
		assert.equal(t.http!.timeout_sec, 30);
		assert.equal(t.http!.tls, false);
		assert.equal(t.script, undefined);
	});
	it('take the default approval of the other kind when it changes, keeping the rest', () => {
		const t = setToolKind({ ...newTool('script'), name: 'x', client_ids: ['c'] }, 'http');
		assert.equal(t.kind, 'http');
		assert.equal(t.approval, 'writes');
		assert.equal(t.name, 'x');
		assert.deepEqual(t.client_ids, ['c']);
		assert.ok(t.http);
	});
	it('offer "only writes" for HTTP only, and mark "never" with a warning', () => {
		assert.deepEqual(approvalChoices('script').map(c => c.value), ['always', 'never']);
		assert.deepEqual(approvalChoices('http').map(c => c.value), ['always', 'writes', 'never']);
		assert.ok(approvalChoices('http').find(c => c.value === 'never')!.warning);
		assert.ok(approvalChoices('script').find(c => c.value === 'always')!.label);
	});
	it('are read defensively', () => {
		const t = parseTool({ data: { id: 't', name: 'n', kind: 'http', http: { host: 'h', port: 80, methods: ['GET'] } } })!;
		assert.equal(t.kind, 'http');
		assert.equal(t.http!.max_response_bytes, 65536);
		assert.deepEqual(t.http!.path_prefixes, []);
		assert.deepEqual(t.client_ids, []);
		assert.equal(parseTool({ id: 't', kind: 'ftp' })!.kind, 'script');
		assert.equal(parseTools({ data: 'x' }), null);
		const s = parseTool({ id: 't', kind: 'script', script: { entry_id: 'e', version: 2, params: [{ name: 'p', type: 'enum', values: ['a'] }] } })!;
		assert.equal(s.script!.params[0]!.type, 'enum');
		assert.deepEqual(s.script!.params[0]!.values, ['a']);
	});
});

describe('script parameters', () => {
	it('are variables PROCY_PARAM_<NAME>', () => {
		assert.equal(paramVariable('service_name'), 'PROCY_PARAM_SERVICE_NAME');
	});
	it('have lowercase names', () => {
		assert.equal(paramNameProblem('svc_1'), '');
		assert.match(paramNameProblem('1svc'), /start/);
		assert.match(paramNameProblem('Svc'), /lowercase/);
		assert.match(paramNameProblem(''), /name/);
		assert.match(paramNameProblem('a'.repeat(41)), /40/);
	});
	it('are checked one by one, by index', () => {
		assert.deepEqual(paramProblems([param()]), {});
		assert.deepEqual(paramProblems([param(), param()]), { 1: 'Two parameters are called service.' });
		assert.match(paramProblems([param({ type: 'enum', values: [] })])[0]!, /value/);
		assert.match(paramProblems([param({ type: 'integer', min: 5, max: 1 })])[0]!, /smallest/);
		assert.match(paramProblems([param({ pattern: '([' })])[0]!, /pattern/);
		assert.match(paramProblems([param({ max_length: -1 })])[0]!, /length/);
		assert.match(paramProblems([param({ type: 'enum', values: ['a', 'a'] })])[0]!, /twice/);
	});
});

describe('the HTTP target', () => {
	it('needs a host and a port', () => {
		assert.equal(hostProblem('127.0.0.1'), '');
		assert.equal(hostProblem('db.internal'), '');
		assert.match(hostProblem(''), /address/);
		assert.match(hostProblem('a b'), /spaces/);
		assert.match(hostProblem('http://x'), /address only/);
		assert.equal(portProblem(443), '');
		assert.match(portProblem(0), /port/);
		assert.match(portProblem(70000), /port/);
	});
	it('takes path prefixes that start with /', () => {
		assert.equal(pathPrefixProblem('/'), '');
		assert.equal(pathPrefixProblem('/api/v1'), '');
		assert.match(pathPrefixProblem('api'), /start with \//);
		assert.match(pathPrefixProblem('//x'), /empty/);
		assert.match(pathPrefixProblem('/a//b'), /empty/);
		assert.match(pathPrefixProblem('/a/../b'), /\.\./);
		assert.match(pathPrefixProblem('/a/%2e%2e/b'), /\.\./);
		assert.match(pathPrefixProblem('/a\\b'), /\\/);
		assert.match(pathPrefixProblem('/a#b'), /#/);
		assert.match(pathPrefixProblem('/a?b=1'), /\?/);
		assert.match(pathPrefixProblem('/api/'), /end/);
		assert.match(pathPrefixProblem('/a%252e'), /%/);
	});
	it('knows which methods can change things', () => {
		assert.equal(isWriteMethod('GET'), false);
		assert.equal(isWriteMethod('HEAD'), false);
		assert.equal(isWriteMethod('POST'), true);
		assert.deepEqual(writeMethods(['GET', 'DELETE', 'PUT']), ['DELETE', 'PUT']);
	});
	it('refuses hop-by-hop headers and Host', () => {
		assert.equal(headerNameProblem('Authorization'), '');
		assert.equal(headerNameProblem('X-Api-Key'), '');
		assert.match(headerNameProblem('Host'), /can’t/);
		assert.match(headerNameProblem('connection'), /can’t/);
		assert.match(headerNameProblem('Transfer-Encoding'), /can’t/);
		assert.match(headerNameProblem('Bad Header'), /letters/);
		assert.match(headerNameProblem(''), /name/);
	});
});

describe('a whole tool', () => {
	it('is fine when filled in', () => {
		assert.deepEqual(toolProblems(scriptTool()), {});
		assert.deepEqual(toolProblems(httpTool()), {});
	});
	it('needs devices, a script and HTTP limits', () => {
		const p = toolProblems(scriptTool({ client_ids: [], script: { entry_id: '', version: 0, params: [] } }));
		assert.match(p.client_ids!, /device/);
		assert.match(p.script!, /script/);
		const h = toolProblems(httpTool({ http: { ...httpTool().http!, methods: [], path_prefixes: ['x'], max_response_bytes: 2_000_000, timeout_sec: 0 } }));
		assert.match(h.methods!, /method/);
		assert.match(h.path_prefixes!, /start with/);
		assert.match(h.max_response_bytes!, /1048576/);
		assert.match(h.timeout_sec!, /120/);
	});
	it('needs at least one path prefix', () => {
		assert.match(toolProblems(httpTool({ http: { ...httpTool().http!, path_prefixes: [] } })).path_prefixes!, /prefix/);
	});
	it('needs a vault value and a header name for every secret header', () => {
		const h = toolProblems(httpTool({ http: { ...httpTool().http!, secret_headers: [{ name: 'Host', vault_id: 0, prefix: '' }] } }));
		assert.match(h.secret_headers!, /Host|vault/);
	});
	it('sends only the part of its kind', () => {
		const b = toolBody(scriptTool({ http: httpTool().http }));
		assert.equal('http' in b, false);
		assert.equal(b.script!.version, 3);
		assert.equal('id' in b, false);
		assert.equal('version' in b, false);
		const h = toolBody(httpTool({ http: { ...httpTool().http!, path_prefixes: [' /api ', ''], port: '8080' as unknown as number } }));
		assert.equal('script' in h, false);
		assert.deepEqual(h.http!.path_prefixes, ['/api']);
		assert.equal(h.http!.port, 8080);
	});
	it('sends parameters without the fields their type doesn’t use', () => {
		const b = toolBody(scriptTool({ script: { entry_id: 'e', version: 1, params: [param({ type: 'boolean', pattern: 'x', values: ['a'], max_length: 9, min: 1, max: 2 })] } }));
		const p = b.script!.params[0]!;
		assert.equal(p.pattern, '');
		assert.deepEqual(p.values, []);
		assert.equal(p.max_length, 0);
		assert.equal(p.min, null);
	});
});

describe('the script version', () => {
	it('is newer when the entry moved on', () => {
		assert.equal(newerVersion(5, 3), true);
		assert.equal(newerVersion(3, 3), false);
		assert.equal(newerVersion(undefined, 3), false);
	});
});

describe('calls', () => {
	it('have labels', () => {
		assert.deepEqual(callStateLabel('waiting'), { label: 'Waiting for approval', tone: 'pending' });
		assert.equal(callStateLabel('done').tone, 'ok');
		assert.equal(callStateLabel('failed').tone, 'danger');
		assert.equal(callStateLabel('refused').label, 'Refused');
		assert.equal(callStateLabel('weird' as never).label, 'weird');
	});
	it('describe the outcome', () => {
		assert.equal(callOutcomeText({ exit_code: 0 }), 'Exit code 0');
		assert.equal(callOutcomeText({ http_status: 200, bytes: 2048, truncated: true }), 'HTTP 200 · 2 KB · cut short');
		assert.equal(callOutcomeText({ error: 'timeout' }), 'timeout');
		assert.equal(callOutcomeText({}), '');
	});
	it('are read defensively', () => {
		const c = parseCall({ id: 'k', state: 'waiting', request_id: 'r1', params: { a: 1 }, outcome: { exit_code: 1 } })!;
		assert.equal(c.request_id, 'r1');
		assert.deepEqual(c.params, { a: 1 });
		assert.equal(c.outcome.exit_code, 1);
		assert.deepEqual(parseCall({ id: 'k' })!.outcome, {});
		assert.equal(parseCalls({ data: null }), null);
	});
	it('ask with the filters that are set', () => {
		assert.equal(callsQuery({ agent_id: 'a', tool_id: '', state: 'done', limit: 100 }), 'agent_id=a&state=done&limit=100');
		assert.equal(callsQuery({}), '');
	});
});

describe('setup snippets', () => {
	const url = 'https://procy.example/api/v1/mcp';
	it('for Claude Code', () => {
		assert.equal(claudeCodeSnippet(url), `claude mcp add --transport http procy ${url} --header "Authorization: Bearer <token>"`);
	});
	it('for VS Code ask for the token', () => {
		const v = JSON.parse(vscodeSnippet(url));
		assert.equal(v.servers.procy.url, url);
		assert.equal(v.servers.procy.type, 'http');
		assert.equal(v.servers.procy.headers.Authorization, 'Bearer ${input:procy-token}');
		assert.deepEqual(v.inputs[0], { type: 'promptString', id: 'procy-token', description: 'Procy agent token', password: true });
	});
	it('for Cursor', () => {
		const c = JSON.parse(cursorSnippet(url));
		assert.deepEqual(c, { mcpServers: { procy: { url, headers: { Authorization: 'Bearer <token>' } } } });
	});
});

describe('what an approver is shown', () => {
	it('reads the details: every argument, whole, hidden ones by their length, and the hash approving needs', () => {
		const d = parseRequestDetails({ data: { request_id: 'r1', agent: 'ops', tool: 'api', purpose: 'call', summary: 's',
			args: [{ name: 'path', value: '/api/x', characters: 6 }, { name: 'token', value: '', hidden: true, characters: 9 }, { nope: 1 }],
			hidden: ['token', 3], body: 'x', body_bytes: 1, cleared: false, content_type: 'application/json', details_hash: 'h1' } });
		assert.equal(d?.agent, 'ops');
		assert.deepEqual(d?.hidden, ['token']);
		assert.equal(d?.body, 'x');
		assert.deepEqual(d?.args, [{ name: 'path', value: '/api/x', hidden: false, characters: 6 }, { name: 'token', value: '', hidden: true, characters: 9 }]);
		assert.equal(d?.details_hash, 'h1');
		assert.equal(d?.cleared, false);
		assert.equal(parseRequestDetails({ data: null }), null);
	});
	it('marks the characters outside ASCII, so that look-alikes show', () => {
		assert.deepEqual(markNonAscii('ab'), [{ text: 'ab', mark: false }]);
		assert.deepEqual(markNonAscii('pаypal é'), [{ text: 'p', mark: false }, { text: 'а', mark: true, code: 'U+0430' }, { text: 'ypal ', mark: false }, { text: 'é', mark: true, code: 'U+00E9' }]);
		assert.deepEqual(markNonAscii(''), []);
	});
	it('approves only with the details shown', () => {
		const d = parseRequestDetails({ data: { request_id: 'r1', purpose: 'call', details_hash: 'h1' } });
		assert.equal(agentApproveBlock(d, ''), '');
		assert.match(agentApproveBlock(null, ''), /details/);
		assert.match(agentApproveBlock(null, 'boom'), /details/);
		assert.match(agentApproveBlock({ ...d!, cleared: true }, ''), /no longer/);
		assert.match(agentApproveBlock({ ...d!, details_hash: '' }, ''), /details/);
	});
	it('tells agents from people', () => {
		assert.equal(isAgentRequester('agent:ops/1'), true);
		assert.equal(isAgentRequester('vendor@example.com'), false);
		assert.equal(isAgentRequester(undefined), false);
	});
	it('says where a version runs as root', () => {
		assert.deepEqual(sudoSystems({ linux: { is_sudo: true }, windows: { is_sudo: false }, darwin: { is_sudo: true } }), ['Linux', 'macOS']);
		assert.deepEqual(sudoSystems(undefined), []);
	});
});

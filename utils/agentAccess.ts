/**
 * AI agent access: an administrator turns it on, creates agents (an AI agent's identity with its own tokens and limits)
 * and publishes tools: a script at a pinned version, or HTTP requests to one service, on devices picked one by one.
 * Agents connect to the server's MCP endpoint and see only the tools published to them.
 *
 * The shapes the server answers, read defensively, and the pure logic of the page: defaults, checks, labels, snippets.
 * The server checks everything again; these checks only say early what it would refuse.
 */

import { t } from './i18n.ts';

export const DEFAULT_RATE_PER_MINUTE = 30;
export const MAX_RATE_PER_MINUTE = 600;
export const DEFAULT_MAX_CONCURRENT = 2;
export const MAX_MAX_CONCURRENT = 20;
export const DEFAULT_MAX_RESPONSE_BYTES = 65536;
export const MAX_RESPONSE_BYTES = 1048576;
export const DEFAULT_HTTP_TIMEOUT_SEC = 30;
export const MAX_HTTP_TIMEOUT_SEC = 120;
export const HTTP_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export const READ_METHODS = ['GET', 'HEAD'];

export type ToolKind = 'script' | 'http';
export type Approval = 'always' | 'writes' | 'never';
export type ParamType = 'string' | 'integer' | 'boolean' | 'enum';
export type CallState = 'waiting' | 'running' | 'done' | 'failed' | 'denied' | 'cancelled' | 'refused' | 'expired';
export const CALL_STATES: CallState[] = ['waiting', 'running', 'done', 'failed', 'denied', 'cancelled', 'refused', 'expired'];

export const DEFAULT_APPROVAL: Record<ToolKind, Approval> = { script: 'always', http: 'writes' };

export interface AgentSettings {
	enabled: boolean;
	updated_at: string;
	updated_by: string;
}

export interface AgentForm {
	name: string;
	description: string;
	enabled: boolean;
	rate_per_minute: number;
	max_concurrent: number;
}

export interface Agent extends AgentForm {
	id: string;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
}

export interface AgentToken {
	id: string;
	name: string;
	created_at: string;
	created_by: string;
	/** '' = never. */
	expires_at: string;
	last_used_at: string;
	/** Only in the answer to creating it. */
	token?: string;
}

export interface ToolParam {
	name: string;
	type: ParamType;
	description: string;
	required: boolean;
	sensitive: boolean;
	/** 0 = no limit. */
	max_length: number;
	pattern: string;
	min: number | null;
	max: number | null;
	values: string[];
}

export interface ScriptSpec {
	entry_id: string;
	version: number;
	params: ToolParam[];
}

export interface SecretHeader {
	name: string;
	vault_id: number;
	prefix: string;
}

export interface HttpSpec {
	host: string;
	port: number;
	tls: boolean;
	tls_server_name: string;
	tls_skip_verify: boolean;
	methods: string[];
	path_prefixes: string[];
	max_response_bytes: number;
	timeout_sec: number;
	secret_headers: SecretHeader[];
}

export interface Tool {
	id: string;
	name: string;
	title: string;
	description: string;
	kind: ToolKind;
	approval: Approval;
	enabled: boolean;
	/** Read-only: goes up with every change. */
	version: number;
	client_ids: string[];
	agent_ids: string[];
	script?: ScriptSpec;
	http?: HttpSpec;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
}

export interface CallOutcome {
	exit_code?: number;
	http_status?: number;
	bytes?: number;
	truncated?: boolean;
	error?: string;
}

export interface AgentCall {
	id: string;
	agent_id: string;
	agent_name: string;
	tool_id: string;
	tool_name: string;
	client_id: string;
	client_name: string;
	state: CallState;
	request_id: string;
	params: Record<string, unknown>;
	outcome: CallOutcome;
	created_at: string;
	started_at: string;
	finished_at: string;
}

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const numOrNull = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
/** The `data` of a wrapped answer, or the answer itself. */
const unwrap = (raw: unknown): unknown => (isObject(raw) && 'data' in raw ? raw.data : raw);
const listOf = <T>(raw: unknown, parse: (v: unknown) => T | null): T[] | null => {
	const list = unwrap(raw);
	if (!Array.isArray(list)) return null;
	return list.map(parse).filter((x): x is T => !!x);
};
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

// --- Answers ---

/** The switch, or null when the answer is no settings (the web page of an older server). */
export const parseSettings = (raw: unknown): AgentSettings | null => {
	const v = unwrap(raw);
	if (!isObject(v) || typeof v.enabled !== 'boolean') return null;
	return { enabled: v.enabled, updated_at: str(v.updated_at), updated_by: str(v.updated_by) };
};

export const parseEndpoint = (raw: unknown): string => {
	const v = unwrap(raw);
	return isObject(v) ? str(v.url) : '';
};

export const parseAgent = (raw: unknown): Agent | null => {
	const v = unwrap(raw);
	if (!isObject(v) || !str(v.id)) return null;
	return {
		id: str(v.id),
		name: str(v.name),
		description: str(v.description),
		enabled: v.enabled === true,
		rate_per_minute: num(v.rate_per_minute) || DEFAULT_RATE_PER_MINUTE,
		max_concurrent: num(v.max_concurrent) || DEFAULT_MAX_CONCURRENT,
		created_at: str(v.created_at),
		created_by: str(v.created_by),
		updated_at: str(v.updated_at),
		updated_by: str(v.updated_by),
	};
};
export const parseAgents = (raw: unknown): Agent[] | null => listOf(raw, parseAgent);

export const parseToken = (raw: unknown): AgentToken | null => {
	const v = unwrap(raw);
	if (!isObject(v) || !str(v.id)) return null;
	const t: AgentToken = {
		id: str(v.id),
		name: str(v.name),
		created_at: str(v.created_at),
		created_by: str(v.created_by),
		expires_at: str(v.expires_at),
		last_used_at: str(v.last_used_at),
	};
	if (typeof v.token === 'string' && v.token) t.token = v.token;
	return t;
};
export const parseTokens = (raw: unknown): AgentToken[] | null => listOf(raw, parseToken);

const PARAM_TYPES: ParamType[] = ['string', 'integer', 'boolean', 'enum'];

export const parseParam = (v: unknown): ToolParam | null => {
	if (!isObject(v)) return null;
	return {
		name: str(v.name),
		type: PARAM_TYPES.includes(v.type as ParamType) ? v.type as ParamType : 'string',
		description: str(v.description),
		required: v.required === true,
		sensitive: v.sensitive === true,
		max_length: num(v.max_length),
		pattern: str(v.pattern),
		min: numOrNull(v.min),
		max: numOrNull(v.max),
		values: strList(v.values),
	};
};

const parseHttp = (v: unknown): HttpSpec | undefined => {
	if (!isObject(v)) return undefined;
	return {
		host: str(v.host),
		port: num(v.port),
		tls: v.tls === true,
		tls_server_name: str(v.tls_server_name),
		tls_skip_verify: v.tls_skip_verify === true,
		methods: strList(v.methods),
		path_prefixes: strList(v.path_prefixes),
		max_response_bytes: num(v.max_response_bytes) || DEFAULT_MAX_RESPONSE_BYTES,
		timeout_sec: num(v.timeout_sec) || DEFAULT_HTTP_TIMEOUT_SEC,
		secret_headers: (Array.isArray(v.secret_headers) ? v.secret_headers : []).filter(isObject)
			.map(h => ({ name: str(h.name), vault_id: num(h.vault_id), prefix: str(h.prefix) })),
	};
};

const parseScript = (v: unknown): ScriptSpec | undefined => {
	if (!isObject(v)) return undefined;
	return {
		entry_id: str(v.entry_id),
		version: num(v.version),
		params: (Array.isArray(v.params) ? v.params : []).map(parseParam).filter((p): p is ToolParam => !!p),
	};
};

export const parseTool = (raw: unknown): Tool | null => {
	const v = unwrap(raw);
	if (!isObject(v) || !str(v.id)) return null;
	const kind: ToolKind = v.kind === 'http' ? 'http' : 'script';
	const approval: Approval = v.approval === 'always' || v.approval === 'writes' || v.approval === 'never' ? v.approval : DEFAULT_APPROVAL[kind];
	const t: Tool = {
		id: str(v.id),
		name: str(v.name),
		title: str(v.title),
		description: str(v.description),
		kind,
		approval,
		enabled: v.enabled === true,
		version: num(v.version),
		client_ids: strList(v.client_ids),
		agent_ids: strList(v.agent_ids),
		created_at: str(v.created_at),
		created_by: str(v.created_by),
		updated_at: str(v.updated_at),
		updated_by: str(v.updated_by),
	};
	const script = parseScript(v.script);
	const http = parseHttp(v.http);
	if (script) t.script = script;
	if (http) t.http = http;
	return t;
};
export const parseTools = (raw: unknown): Tool[] | null => listOf(raw, parseTool);

export const parseCall = (raw: unknown): AgentCall | null => {
	const v = unwrap(raw);
	if (!isObject(v) || !str(v.id)) return null;
	const o = isObject(v.outcome) ? v.outcome : {};
	const outcome: CallOutcome = {};
	if (o.exit_code !== undefined && o.exit_code !== null) outcome.exit_code = num(o.exit_code);
	if (o.http_status !== undefined && o.http_status !== null) outcome.http_status = num(o.http_status);
	if (o.bytes !== undefined && o.bytes !== null) outcome.bytes = num(o.bytes);
	if (o.truncated === true) outcome.truncated = true;
	if (typeof o.error === 'string' && o.error) outcome.error = o.error;
	return {
		id: str(v.id),
		agent_id: str(v.agent_id),
		agent_name: str(v.agent_name),
		tool_id: str(v.tool_id),
		tool_name: str(v.tool_name),
		client_id: str(v.client_id),
		client_name: str(v.client_name),
		state: str(v.state) as CallState,
		request_id: str(v.request_id),
		params: isObject(v.params) ? v.params : {},
		outcome,
		created_at: str(v.created_at),
		started_at: str(v.started_at),
		finished_at: str(v.finished_at),
	};
};
export const parseCalls = (raw: unknown): AgentCall[] | null => listOf(raw, parseCall);

// --- Agents ---

export const newAgentForm = (): AgentForm => ({
	name: '',
	description: '',
	enabled: true,
	rate_per_minute: DEFAULT_RATE_PER_MINUTE,
	max_concurrent: DEFAULT_MAX_CONCURRENT,
});

export const agentNameProblem = (name: string): string => {
	const n = name.trim();
	if (!n) return t('Give the agent a name.');
	if (n.length > 40) return t('At most {n} characters.', { n: 40 });
	if (!/^[a-z0-9-]+$/.test(n)) return t('Only lowercase letters, digits and -.');
	if (!/^[a-z0-9]/.test(n)) return t('Must start with a letter or a digit.');
	return '';
};

const inRange = (v: unknown, min: number, max: number) => {
	const n = Number(v);
	return Number.isInteger(n) && n >= min && n <= max;
};

/** What is wrong, by field ({} = nothing). */
export const agentProblems = (f: AgentForm): Partial<Record<keyof AgentForm, string>> => {
	const out: Partial<Record<keyof AgentForm, string>> = {};
	const name = agentNameProblem(f.name);
	if (name) out.name = name;
	if (!inRange(f.rate_per_minute, 1, MAX_RATE_PER_MINUTE)) out.rate_per_minute = t('From 1 to {max}.', { max: MAX_RATE_PER_MINUTE });
	if (!inRange(f.max_concurrent, 1, MAX_MAX_CONCURRENT)) out.max_concurrent = t('From 1 to {max}.', { max: MAX_MAX_CONCURRENT });
	return out;
};

export const agentBody = (f: AgentForm): AgentForm => ({
	name: f.name.trim(),
	description: f.description.trim(),
	enabled: f.enabled,
	rate_per_minute: Number(f.rate_per_minute),
	max_concurrent: Number(f.max_concurrent),
});

/** A new token's body: the expiry is the end of the chosen day (local time), or none. */
export const tokenBody = (name: string, expiresOn: string): { name: string; expires_at?: string } => {
	const body: { name: string; expires_at?: string } = { name: name.trim() };
	if (expiresOn) body.expires_at = new Date(`${expiresOn}T23:59:59`).toISOString();
	return body;
};

// --- Tools ---

export const newParam = (): ToolParam => ({
	name: '',
	type: 'string',
	description: '',
	required: true,
	sensitive: false,
	max_length: 0,
	pattern: '',
	min: null,
	max: null,
	values: [],
});

const newHttp = (): HttpSpec => ({
	host: '',
	port: 80,
	tls: false,
	tls_server_name: '',
	tls_skip_verify: false,
	methods: [...READ_METHODS],
	path_prefixes: [],
	max_response_bytes: DEFAULT_MAX_RESPONSE_BYTES,
	timeout_sec: DEFAULT_HTTP_TIMEOUT_SEC,
	secret_headers: [],
});

const newScript = (): ScriptSpec => ({ entry_id: '', version: 0, params: [] });

export const newTool = (kind: ToolKind): Tool => {
	const t: Tool = {
		id: '',
		name: '',
		title: '',
		description: '',
		kind,
		approval: DEFAULT_APPROVAL[kind],
		enabled: true,
		version: 0,
		client_ids: [],
		agent_ids: [],
		created_at: '',
		created_by: '',
		updated_at: '',
		updated_by: '',
	};
	if (kind === 'script') t.script = newScript();
	else t.http = newHttp();
	return t;
};

/** The tool as the other kind, with that kind's default approval; names, devices and agents stay. */
export const setToolKind = (t: Tool, kind: ToolKind): Tool => {
	if (t.kind === kind) return t;
	const next: Tool = { ...t, kind, approval: DEFAULT_APPROVAL[kind] };
	if (kind === 'script') next.script ??= newScript();
	else next.http ??= newHttp();
	return next;
};

export interface ApprovalChoice {
	value: Approval;
	label: string;
	help: string;
	/** Shown when chosen. */
	warning?: string;
}

export const approvalChoices = (kind: ToolKind): ApprovalChoice[] => [
	{
		value: 'always',
		label: t('Needs a person’s approval for every call'),
		help: kind === 'script' ? t('Recommended: a script can change anything on the device.') : t('Every request waits for an approver.'),
	},
	...(kind === 'http'
		? [{ value: 'writes' as const, label: t('Approval for writes only'), help: t('GET and HEAD run without approval; other methods wait for an approver.') }]
		: []),
	{
		value: 'never',
		label: t('No approval (risky)'),
		help: t('Every call runs right away.'),
		warning: kind === 'script'
			? t('The agent runs this script whenever it decides to, unattended. An agent can be tricked by what it reads.')
			: t('The agent sends every allowed request unattended, writes included. An agent can be tricked by what it reads.'),
	},
];

export const toolNameProblem = (name: string): string => {
	const n = name.trim();
	if (!n) return t('Give the tool a name.');
	if (n.length > 64) return t('At most {n} characters.', { n: 64 });
	if (!/^[a-zA-Z0-9_.-]+$/.test(n)) return t('Only letters, digits and _ . -');
	if (n.startsWith('procy_')) return t('Names starting with procy_ are kept for Procy’s own tools.');
	return '';
};

/** The variable a parameter is in, for the script. */
export const paramVariable = (name: string): string => `PROCY_PARAM_${name.toUpperCase()}`;

export const paramNameProblem = (name: string): string => {
	if (!name) return t('Give the parameter a name.');
	if (name.length > 40) return t('At most {n} characters.', { n: 40 });
	if (!/^[a-z0-9_]+$/.test(name)) return t('Only lowercase letters, digits and _.');
	if (!/^[a-z]/.test(name)) return t('Must start with a letter.');
	return '';
};

const paramProblem = (p: ToolParam): string => {
	const name = paramNameProblem(p.name);
	if (name) return name;
	if (p.type === 'string') {
		if (!isInt(Number(p.max_length)) || Number(p.max_length) < 0) return t('The longest length must be 0 (no limit) or more.');
		if (p.pattern) {
			try {
				new RegExp(p.pattern);
			}
			catch {
				return t('The pattern isn’t a valid regular expression.');
			}
		}
	}
	if (p.type === 'integer' && p.min !== null && p.max !== null && p.min > p.max) return t('The smallest value is above the largest.');
	if (p.type === 'enum') {
		const values = p.values.map(v => v.trim()).filter(Boolean);
		if (!values.length) return t('List at least one value.');
		if (new Set(values).size !== values.length) return t('A value is listed twice.');
	}
	return '';
};

/** What is wrong with each parameter, by index ({} = nothing). */
export const paramProblems = (params: ToolParam[]): Record<number, string> => {
	const out: Record<number, string> = {};
	const seen = new Set<string>();
	params.forEach((p, i) => {
		const problem = paramProblem(p) || (seen.has(p.name) ? t('Two parameters are called {name}.', { name: p.name }) : '');
		seen.add(p.name);
		if (problem) out[i] = problem;
	});
	return out;
};

export const hostProblem = (host: string): string => {
	const h = host.trim();
	if (!h) return t('Enter the service’s address as the device sees it.');
	if (/\s/.test(h)) return t('No spaces.');
	// An IPv6 address, bare or in brackets, has colons; anything else with these is a URL or host:port.
	const ipv6 = /^\[?[0-9a-fA-F:.]+\]?$/.test(h) && h.includes(':');
	if (!ipv6 && /[/:@?#]/.test(h)) return t('The address only, without http:// or a path.');
	return '';
};

export const portProblem = (port: unknown): string => (inRange(port, 1, 65535) ? '' : t('Enter a port from 1 to 65535.'));

/** Paths are checked like the server does: once percent-decoded, no dot segments, empty segments, \ or %. */
export const pathPrefixProblem = (prefix: string): string => {
	if (!prefix.startsWith('/')) return t('Must start with /.');
	if (prefix === '/') return '';
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(prefix)) return t('No control characters.');
	if (prefix.includes('#')) return t('No #.');
	if (prefix.includes('?')) return t('No ? (a prefix is a path, without a query).');
	if (prefix.includes('\\')) return t('No \\.');
	let decoded: string;
	try {
		decoded = decodeURIComponent(prefix);
	}
	catch {
		return t('A % must be followed by two hex digits.');
	}
	if (decoded.includes('%')) return t('No % after decoding.');
	if (decoded.includes('\\')) return t('No \\.');
	if (decoded.endsWith('/')) return t('Leave out the / at the end.');
	const segments = decoded.slice(1).split('/');
	if (segments.some(s => s === '')) return t('No empty segments (//).');
	if (segments.some(s => s === '.' || s === '..')) return t('No . or .. segments.');
	return '';
};

export const isWriteMethod = (m: string): boolean => !READ_METHODS.includes(m.toUpperCase());
export const writeMethods = (methods: string[]): string[] => methods.filter(isWriteMethod);

const FORBIDDEN_HEADERS = ['host', 'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'content-length'];

export const headerNameProblem = (name: string): string => {
	const n = name.trim();
	if (!n) return t('Give the header a name.');
	if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(n)) return t('Only letters, digits and - in a header name.');
	if (FORBIDDEN_HEADERS.includes(n.toLowerCase())) return t('The header {name} can’t be set.', { name: n });
	return '';
};

export type ToolProblemField = 'name' | 'client_ids' | 'agent_ids' | 'script' | 'params' | 'host' | 'port' | 'methods' | 'path_prefixes'
	| 'max_response_bytes' | 'timeout_sec' | 'secret_headers';

/** What is wrong, by field ({} = nothing). */
export const toolProblems = (tool: Tool): Partial<Record<ToolProblemField, string>> => {
	const out: Partial<Record<ToolProblemField, string>> = {};
	const name = toolNameProblem(tool.name);
	if (name) out.name = name;
	if (!tool.client_ids.length) out.client_ids = t('Pick at least one device.');
	if (tool.kind === 'script') {
		if (!tool.script?.entry_id || !(Number(tool.script.version) > 0)) out.script = t('Pick a script and a version.');
		const params = paramProblems(tool.script?.params ?? []);
		const first = Object.values(params)[0];
		if (first) out.params = first;
	}
	else {
		const h = tool.http;
		if (!h) return { ...out, host: t('Enter the service.') };
		const host = hostProblem(h.host);
		if (host) out.host = host;
		const port = portProblem(h.port);
		if (port) out.port = port;
		if (!h.methods.length) out.methods = t('Allow at least one method.');
		const prefixes = h.path_prefixes.map(p => p.trim()).filter(Boolean);
		if (!prefixes.length) out.path_prefixes = t('Add at least one path prefix, / for every path.');
		else {
			const bad = prefixes.map(p => [p, pathPrefixProblem(p)] as const).find(([, problem]) => problem);
			if (bad) out.path_prefixes = `${bad[0]}: ${bad[1]}`;
		}
		if (!inRange(h.max_response_bytes, 1, MAX_RESPONSE_BYTES)) out.max_response_bytes = t('From 1 to {max} bytes.', { max: String(MAX_RESPONSE_BYTES) });
		if (!inRange(h.timeout_sec, 1, MAX_HTTP_TIMEOUT_SEC)) out.timeout_sec = t('From 1 to {max} seconds.', { max: MAX_HTTP_TIMEOUT_SEC });
		const header = h.secret_headers.map(s => headerNameProblem(s.name) || (s.vault_id > 0 ? '' : s.name ? t('Pick a vault value for {name}.', { name: s.name }) : t('Pick a vault value for the header.'))).find(Boolean);
		if (header) out.secret_headers = header;
	}
	return out;
};

export type ToolBody = Omit<Tool, 'id' | 'version' | 'created_at' | 'created_by' | 'updated_at' | 'updated_by'>;

const paramBody = (p: ToolParam): ToolParam => ({
	name: p.name,
	type: p.type,
	description: p.description.trim(),
	required: p.required,
	sensitive: p.sensitive,
	max_length: p.type === 'string' ? Number(p.max_length) || 0 : 0,
	pattern: p.type === 'string' ? p.pattern : '',
	min: p.type === 'integer' ? numOrNull(p.min) : null,
	max: p.type === 'integer' ? numOrNull(p.max) : null,
	values: p.type === 'enum' ? p.values.map(v => v.trim()).filter(Boolean) : [],
});

/** The body to save: only the part of the tool's kind, numbers as numbers, no read-only fields. */
export const toolBody = (t: Tool): ToolBody => {
	const body: ToolBody = {
		name: t.name.trim(),
		title: t.title.trim(),
		description: t.description.trim(),
		kind: t.kind,
		approval: t.approval,
		enabled: t.enabled,
		client_ids: [...t.client_ids],
		agent_ids: [...t.agent_ids],
	};
	if (t.kind === 'script' && t.script) {
		body.script = { entry_id: t.script.entry_id, version: Number(t.script.version), params: t.script.params.map(paramBody) };
	}
	if (t.kind === 'http' && t.http) {
		const h = t.http;
		body.http = {
			host: h.host.trim(),
			port: Number(h.port),
			tls: h.tls,
			tls_server_name: h.tls ? h.tls_server_name.trim() : '',
			tls_skip_verify: h.tls && h.tls_skip_verify,
			methods: HTTP_METHODS.filter(m => h.methods.includes(m)),
			path_prefixes: h.path_prefixes.map(p => p.trim()).filter(Boolean),
			max_response_bytes: Number(h.max_response_bytes),
			timeout_sec: Number(h.timeout_sec),
			secret_headers: h.secret_headers.map(s => ({ name: s.name.trim(), vault_id: Number(s.vault_id), prefix: s.prefix })),
		};
	}
	return body;
};

/** Whether the library entry has a version past the pinned one. */
export const newerVersion = (activeVersion: number | undefined, pinned: number): boolean => !!activeVersion && activeVersion > pinned;

// --- Calls ---

export type CallTone = 'pending' | 'active' | 'ok' | 'muted' | 'danger';

const CALL_LABELS: Record<CallState, () => { label: string; tone: CallTone }> = {
	waiting: () => ({ label: t('Waiting for approval'), tone: 'pending' }),
	running: () => ({ label: t('Running'), tone: 'active' }),
	done: () => ({ label: t('Done'), tone: 'ok' }),
	failed: () => ({ label: t('Failed'), tone: 'danger' }),
	denied: () => ({ label: t('Denied'), tone: 'danger' }),
	cancelled: () => ({ label: t('Cancelled'), tone: 'muted' }),
	refused: () => ({ label: t('Refused'), tone: 'danger' }),
	expired: () => ({ label: t('No answer in time'), tone: 'muted' }),
};

export const callStateLabel = (state: CallState): { label: string; tone: CallTone } => CALL_LABELS[state]?.() ?? { label: String(state), tone: 'muted' };

const formatBytes = (n: number): string => {
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
	return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

export const callOutcomeText = (o: CallOutcome): string => {
	const parts: string[] = [];
	if (o.exit_code !== undefined) parts.push(t('Exit code {code}', { code: String(o.exit_code) }));
	if (o.http_status !== undefined) parts.push(`HTTP ${o.http_status}`);
	if (o.bytes !== undefined) parts.push(formatBytes(o.bytes));
	if (o.truncated) parts.push(t('cut short'));
	if (o.error) parts.push(o.error);
	return parts.join(' · ');
};

export interface CallsFilter {
	agent_id?: string;
	tool_id?: string;
	state?: string;
	limit?: number;
}

export const callsQuery = (f: CallsFilter): string => {
	const q = new URLSearchParams();
	if (f.agent_id) q.set('agent_id', f.agent_id);
	if (f.tool_id) q.set('tool_id', f.tool_id);
	if (f.state) q.set('state', f.state);
	if (f.limit) q.set('limit', String(f.limit));
	return q.toString();
};

// --- Setup snippets ---

export const TOKEN_PLACEHOLDER = '<token>';

export const claudeCodeSnippet = (url: string): string =>
	`claude mcp add --transport http procy ${url} --header "Authorization: Bearer ${TOKEN_PLACEHOLDER}"`;

export const vscodeSnippet = (url: string): string => JSON.stringify({
	servers: { procy: { type: 'http', url, headers: { Authorization: 'Bearer ${input:procy-token}' } } },
	inputs: [{ type: 'promptString', id: 'procy-token', description: 'Procy agent token', password: true }],
}, null, 2);

export const cursorSnippet = (url: string): string => JSON.stringify({
	mcpServers: { procy: { url, headers: { Authorization: `Bearer ${TOKEN_PLACEHOLDER}` } } },
}, null, 2);

/** The systems (Linux, Windows, macOS) on which implementations run as root or administrator. */
export const sudoSystems = (impls: Partial<Record<string, { is_sudo?: boolean }>> | undefined | null): string[] => {
	const names: Record<string, string> = { linux: 'Linux', windows: 'Windows', darwin: 'macOS' };
	return Object.entries(impls ?? {})
		.filter(([, impl]) => impl?.is_sudo)
		.map(([os]) => names[os] ?? os)
		.sort();
};

/** What an approver is shown of an agent's request (GET /agent-access/requests/{id}). */
/** One argument of an agent's call as the approver is shown it: whole, or (hidden) only by its length. */
export interface AgentRequestArg {
	name: string;
	/** The value, control and formatting characters written out as <U+XXXX> (a literal "<U+" as <U+003C>U+). */
	value: string;
	hidden: boolean;
	characters: number;
}

export interface AgentRequestDetails {
	request_id: string;
	agent: string;
	tool: string;
	purpose: 'call' | 'window' | string;
	summary: string;
	args: AgentRequestArg[];
	hidden: string[];
	/** The exact body, control and formatting characters written out as <U+XXXX>; empty once forgotten. */
	body: string;
	body_bytes: number;
	content_type: string;
	/** The details were forgotten (the request was decided or ended): it can't be approved. */
	cleared: boolean;
	/** What approving needs: the server refuses an approval without the hash of the details shown. */
	details_hash: string;
}

export const parseRequestDetails = (raw: unknown): AgentRequestDetails | null => {
	const d = unwrap(raw);
	if (!d || typeof d !== 'object' || typeof (d as { request_id?: unknown }).request_id !== 'string') return null;
	const r = d as Record<string, unknown>;
	const str = (v: unknown) => (typeof v === 'string' ? v : '');
	const args: AgentRequestArg[] = [];
	for (const a of Array.isArray(r.args) ? r.args : []) {
		if (!a || typeof a !== 'object' || typeof (a as { name?: unknown }).name !== 'string') continue;
		const x = a as Record<string, unknown>;
		args.push({ name: str(x.name), value: str(x.value), hidden: x.hidden === true, characters: typeof x.characters === 'number' ? x.characters : 0 });
	}
	return {
		request_id: str(r.request_id),
		agent: str(r.agent),
		tool: str(r.tool),
		purpose: str(r.purpose),
		summary: str(r.summary),
		args,
		hidden: Array.isArray(r.hidden) ? r.hidden.filter((h): h is string => typeof h === 'string') : [],
		body: str(r.body),
		body_bytes: typeof r.body_bytes === 'number' ? r.body_bytes : 0,
		content_type: str(r.content_type),
		cleared: r.cleared === true,
		details_hash: str(r.details_hash),
	};
};

/** A piece of text as an approver is shown it: characters outside ASCII are marked (with their code point), so that a
 * look-alike letter (a Cyrillic а for a Latin a) shows. */
export interface MarkedText {
	text: string;
	mark: boolean;
	code?: string;
}

export const markNonAscii = (s: string): MarkedText[] => {
	const out: MarkedText[] = [];
	let plain = '';
	for (const ch of s) {
		const cp = ch.codePointAt(0) ?? 0;
		if (cp <= 0x7e) {
			plain += ch;
			continue;
		}
		if (plain) out.push({ text: plain, mark: false });
		plain = '';
		out.push({ text: ch, mark: true, code: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` });
	}
	if (plain) out.push({ text: plain, mark: false });
	return out;
};

/** Why an agent's request can't be approved on its page yet ('' when it can): its details must be shown first. */
export const agentApproveBlock = (d: AgentRequestDetails | null, loadError: string): string => {
	if (loadError || !d) return t('Approve is off: Procy couldn’t show the details of what the agent asks to run, and an agent’s request is approved only with them. Reload the page.');
	if (d.cleared) return t('Procy no longer keeps the details of this request, so it can’t be approved.');
	if (!d.details_hash) return t('Approve is off: the server didn’t send what approving needs with the details. Reload the page.');
	return '';
};

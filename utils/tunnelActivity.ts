/**
 * Tunnel activity: who connected to which tunnel, through which server. Parsers for the organization API
 * (GET /tunnel-activity, GET /tunnel-activity/summary) and the operator API (GET /operator/tunnel-activity, …/summary,
 * …/cross-org, …/open-tunnels), the filters as a URL query and as API parameters, and display helpers (source
 * address, duration, status labels, "open to any address").
 * Contract: docs/superpowers/specs/2026-11-28-tunnel-activity-design.md (umbrella repo). Every parser is tolerant:
 * missing or mistyped fields become null/0/''/[] rather than errors, so an older or newer server still renders.
 * Pure functions with no Vue or Nuxt imports, tested in tests/tunnelActivity.test.ts.
 */
import { t, tc } from './i18n.ts';

type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const boolOrNull = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
/** `{ data: X }` → X; anything else as it is. */
const unwrap = (raw: unknown): unknown => {
	const o = obj(raw);
	return o && 'data' in o ? o.data : raw;
};
const listOf = (raw: unknown): unknown[] => {
	if (Array.isArray(raw)) return raw;
	const d = unwrap(raw);
	return Array.isArray(d) ? d : [];
};

// ---- statuses and states ----

export const CONNECTION_STATUSES = ['allowed', 'denied', 'failed'] as const;
export type ConnectionStatus = typeof CONNECTION_STATUSES[number];
export const CONNECTION_STATES = ['active', 'closed', 'lost'] as const;
export type ConnectionState = typeof CONNECTION_STATES[number];

const isStatus = (v: unknown): v is ConnectionStatus => (CONNECTION_STATUSES as readonly unknown[]).includes(v);
const isState = (v: unknown): v is ConnectionState => (CONNECTION_STATES as readonly unknown[]).includes(v);

export const CONNECTION_STATUS_LABELS: Record<ConnectionStatus, string> = {
	get allowed() { return tc('connection', 'Allowed'); },
	get denied() { return t('Denied'); },
	get failed() { return t('Failed'); },
};
export const CONNECTION_STATE_LABELS: Record<ConnectionState, string> = {
	get active() { return tc('connection', 'Active'); },
	get closed() { return tc('connection', 'Closed'); },
	get lost() { return tc('connection', 'Lost'); },
};

/**
 * How a connection was carried: 'device', encrypted from the person's computer to the device; 'server', readable on
 * the server (an older device, a browser terminal, a drive); '' for a public port, or a server that doesn't say.
 */
export const ENCRYPTIONS = ['device', 'server'] as const;
export type Encryption = typeof ENCRYPTIONS[number] | '';
const isEncryption = (v: unknown): v is Encryption => (ENCRYPTIONS as readonly unknown[]).includes(v);

const ENCRYPTION_LABELS: Record<typeof ENCRYPTIONS[number], string> = {
	get device() { return t('Encrypted to the device'); },
	get server() { return t('Readable on the server'); },
};
export const encryptionLabel = (e: Encryption): string => (e ? ENCRYPTION_LABELS[e] : '');

/** The system tenant: operators, shown as "Operators" among another address's organizations. */
export const SYSTEM_TENANT = '_system';

/** An organization's display name; the system tenant reads as "Operators". */
export const orgDisplayName = (id: string, name?: string | null): string =>
	// Platform operators' own name, not translated.
	(id === SYSTEM_TENANT && (!name || name === SYSTEM_TENANT) ? 'Operators' : name || id); // i18n-ignore

// ---- one connection (organization and operator lists) ----

export interface TunnelConnection {
	id: string;
	clientId: string;
	clientName: string;
	tunnelId: string;
	nodeId: string;
	protocol: string;
	scheme: string;
	localPort: number | null;
	remote: string;
	sourceIp: string;
	sourcePort: number;
	/** '' when the server sends a status this UI doesn't know. */
	status: ConnectionStatus | '';
	reason: string;
	attempts: number;
	startedAt: string | null;
	endedAt: string | null;
	state: ConnectionState | '';
	bytesToDevice: number;
	bytesToUser: number;
	/** true: the address had an API session with the organization in the last 30 days; null: unknown (standalone). */
	sourceFamiliar: boolean | null;
	/** Who opened it through a sign-in (procy, a browser terminal, a drive); '' for a public port or an older server. */
	username: string;
	encryption: Encryption;
	/** Not through the Procy server. */
	direct: boolean;
	/** Operator lists only. */
	org: string;
	orgName: string;
}

/** Reasons the server gives for ending connections, in words; others are shown as they come. */
export const REASON_LABELS: Record<string, string> = {
	get public_ports() { return t('Closed: public ports were turned down'); },
	get acl_changed() { return t('Ended: no longer in the tunnel’s IP list'); },
};
const notAllowed = () => t('Not in the tunnel’s allowed sources');
const exitOff = () => t('The exit device doesn’t accept this tunnel. Check [doors] in its config');
/** The same for connections through a tunnel between devices (server/doors/service.go, share/doors, share/session). */
const DOOR_REASON_LABELS: Record<string, string> = {
	get 'source not allowed'() { return notAllowed(); }, // i18n-ignore: the server's reason
	get 'source not allowed (on the entry client)'() { return notAllowed(); }, // i18n-ignore: the server's reason
	get 'more sources than recorded one by one (on the entry client)'() { return t('More refused addresses than are listed one by one'); }, // i18n-ignore: the server's reason
	get 'more refused connections than sent one by one (on the entry client)'() { return t('More refused connections than are listed one by one'); }, // i18n-ignore: the server's reason
	get 'the door changed'() { return t('The tunnel was changed while this connection was being set up'); }, // i18n-ignore: the server's reason
	get 'door limit: max_connections'() { return t('The tunnel has the most open connections allowed'); },
	get 'door limit: new_per_second'() { return t('Too many new connections at once'); },
	get 'the organization\'s transfer limit'() { return t('Your organization’s transfer limit is reached'); },
	get 'exit_offline'() { return t('The exit device is offline'); },
	get 'exit_needs_update'() { return t('The exit device’s Procy client needs an update, or Procy was being updated'); },
	get 'exit_not_ready'() { return t('The exit device can’t take this tunnel now. The tunnel’s status says why'); },
	get 'exit_refused'() { return exitOff(); },
	get 'exit_unknown'() { return t('The entry device asked for an exit device that this tunnel doesn’t have. If its config has lines for the tunnel, replace them with those shown there'); },
	get 'no_result'() { return t('The connection wasn’t ready in time'); },
	get 'unreachable'() { return t('The exit device couldn’t reach the target'); },
	get 'wrong_key'() { return t('A device’s key isn’t the one that the other device expects'); },
	get 'not_configured'() { return t('The exit device doesn’t allow this target for the entry device. Check tunnel_allowed and the lines for the tunnel in its config'); },
	get 'bad_hello'() { return t('The two devices couldn’t agree on the connection. Check the logs of both Procy clients'); },
	get 'setup_failed'() { return t('The encrypted connection between the two devices failed. Check the logs of both Procy clients'); },
};
export const reasonLabel = (reason: string, protocol = ''): string =>
	(protocol === 'door' ? DOOR_REASON_LABELS[reason] : undefined) ?? REASON_LABELS[reason] ?? reason;

export const parseConnection = (raw: unknown): TunnelConnection | null => {
	const o = obj(raw);
	if (!o) return null;
	const org = str(o.org);
	return {
		id: str(o.id),
		clientId: str(o.client_id),
		clientName: str(o.client_name),
		tunnelId: str(o.tunnel_id),
		nodeId: str(o.node_id),
		protocol: str(o.protocol),
		scheme: str(o.scheme),
		localPort: numOrNull(o.local_port),
		remote: str(o.remote),
		sourceIp: str(o.source_ip),
		sourcePort: num(o.source_port),
		status: isStatus(o.status) ? o.status : '',
		reason: str(o.reason),
		attempts: Math.max(1, num(o.attempts)),
		startedAt: strOrNull(o.started_at),
		endedAt: strOrNull(o.ended_at),
		state: isState(o.state) ? o.state : (strOrNull(o.ended_at) ? 'closed' : ''),
		bytesToDevice: num(o.bytes_to_device),
		bytesToUser: num(o.bytes_to_user),
		// Machines that use a tunnel between devices never sign in, so this would mark all of them.
		sourceFamiliar: o.protocol === 'door' ? null : boolOrNull(o.source_familiar),
		username: str(o.username),
		encryption: isEncryption(o.encryption) ? o.encryption : '',
		direct: o.path === 'direct',
		org,
		orgName: org ? orgDisplayName(org, str(o.org_name)) : '',
	};
};

export interface ConnectionPage {
	rows: TunnelConnection[];
	/** Every matching row (meta.count); the page's length when the server doesn't say. */
	count: number;
}

export const parseConnectionPage = (raw: unknown): ConnectionPage => {
	const rows = listOf(raw).flatMap((r) => {
		const c = parseConnection(r);
		return c ? [c] : [];
	});
	const meta = obj(obj(raw)?.meta);
	const count = numOrNull(meta?.count);
	return { rows, count: count !== null && count >= rows.length ? count : rows.length };
};

// ---- organization summary ----

export interface NodeCounts {
	nodeId: string;
	allowed: number;
	denied: number;
	deniedAttempts: number;
	failed: number;
}

const parseNodeCounts = (v: unknown): NodeCounts[] => (Array.isArray(v) ? v : []).flatMap((r) => {
	const o = obj(r);
	if (!o) return [];
	return [{ nodeId: str(o.node_id), allowed: num(o.allowed), denied: num(o.denied), deniedAttempts: num(o.denied_attempts) || num(o.denied), failed: num(o.failed) }];
});

export interface ActivitySummary {
	since: string | null;
	allowed: number;
	denied: number;
	deniedAttempts: number;
	failed: number;
	active: number;
	distinctSources: number;
	/** null: the server can't tell (standalone). */
	unfamiliarSources: number | null;
	byNode: NodeCounts[];
}

export const parseActivitySummary = (raw: unknown): ActivitySummary => {
	const d = obj(unwrap(raw)) ?? {};
	return {
		since: strOrNull(d.since),
		allowed: num(d.allowed),
		denied: num(d.denied),
		deniedAttempts: num(d.denied_attempts) || num(d.denied),
		failed: num(d.failed),
		active: num(d.active),
		distinctSources: num(d.distinct_sources),
		unfamiliarSources: numOrNull(d.unfamiliar_sources),
		byNode: parseNodeCounts(d.by_node),
	};
};

// ---- operator summary, cross-organization sources, open tunnels ----

export interface OrgTunnelCounts {
	org: string;
	orgName: string;
	allowed: number;
	denied: number;
	deniedAttempts: number;
	failed: number;
	distinctSources: number;
	openTunnels: number;
	lastAt: string | null;
}

export interface OperatorTunnelSummary {
	days: number;
	totals: { allowed: number; denied: number; deniedAttempts: number; failed: number; active: number; distinctSources: number };
	organizations: OrgTunnelCounts[];
	nodes: NodeCounts[];
	crossOrgSignals: number;
	openTunnels: number;
}

export const parseOperatorSummary = (raw: unknown, requestedDays = 7): OperatorTunnelSummary => {
	const d = obj(unwrap(raw)) ?? {};
	const t = obj(d.totals) ?? {};
	const days = numOrNull(d.days);
	return {
		days: days !== null && days >= 1 ? Math.floor(days) : requestedDays,
		totals: {
			allowed: num(t.allowed),
			denied: num(t.denied),
			deniedAttempts: num(t.denied_attempts) || num(t.denied),
			failed: num(t.failed),
			active: num(t.active),
			distinctSources: num(t.distinct_sources),
		},
		organizations: (Array.isArray(d.organizations) ? d.organizations : []).flatMap((r) => {
			const o = obj(r);
			const org = str(o?.org);
			if (!o || !org) return [];
			return [{
				org,
				orgName: orgDisplayName(org, str(o.org_name)),
				allowed: num(o.allowed),
				denied: num(o.denied),
				deniedAttempts: num(o.denied_attempts) || num(o.denied),
				failed: num(o.failed),
				distinctSources: num(o.distinct_sources),
				openTunnels: num(o.open_tunnels),
				lastAt: strOrNull(o.last_at),
			}];
		}),
		nodes: parseNodeCounts(d.nodes),
		crossOrgSignals: num(d.cross_org_signals),
		openTunnels: num(d.open_tunnels),
	};
};

export interface CrossOrgSource {
	org: string;
	orgName: string;
	sourceIp: string;
	connections: number;
	firstAt: string | null;
	lastAt: string | null;
	tunnelIds: string[];
	clientIds: string[];
	otherOrgs: { org: string; orgName: string }[];
}

export const parseCrossOrg = (raw: unknown): CrossOrgSource[] => listOf(raw).flatMap((r) => {
	const o = obj(r);
	const org = str(o?.org);
	if (!o || !org) return [];
	return [{
		org,
		orgName: orgDisplayName(org, str(o.org_name)),
		sourceIp: str(o.source_ip),
		connections: num(o.connections),
		firstAt: strOrNull(o.first_at),
		lastAt: strOrNull(o.last_at),
		tunnelIds: strList(o.tunnel_ids),
		clientIds: strList(o.client_ids),
		otherOrgs: (Array.isArray(o.other_orgs) ? o.other_orgs : []).flatMap((x) => {
			const so = obj(x);
			const id = str(so?.org);
			return id ? [{ org: id, orgName: orgDisplayName(id, str(so?.org_name)) }] : [];
		}),
	}];
});

export interface OpenTunnel {
	org: string;
	orgName: string;
	clientId: string;
	clientName: string;
	tunnelId: string;
	nodeId: string;
	localPort: number | null;
	remote: string;
	scheme: string;
	protocol: string;
}

export const parseOpenTunnels = (raw: unknown): OpenTunnel[] => listOf(raw).flatMap((r) => {
	const o = obj(r);
	if (!o) return [];
	const org = str(o.org);
	return [{
		org,
		orgName: org ? orgDisplayName(org, str(o.org_name)) : '',
		clientId: str(o.client_id),
		clientName: str(o.client_name),
		tunnelId: str(o.tunnel_id),
		nodeId: str(o.node_id),
		localPort: numOrNull(o.local_port),
		remote: str(o.remote),
		scheme: str(o.scheme),
		protocol: str(o.protocol),
	}];
});

// ---- public-port use (operator) ----

export const PORT_OPENERS = ['api', 'device', 'stored', 'unknown'] as const;
export type PortOpener = typeof PORT_OPENERS[number];

/** One public port of an organization: how often it was opened and used (GET /operator/port-use). */
export interface PortUse {
	org: string;
	orgName: string;
	port: number;
	protocol: string;
	tunnelsOpened: number;
	connections: number;
	firstOpenedAt: string | null;
	lastOpenedAt: string | null;
	lastConnectionAt: string | null;
	/** The last connection, else the last time it was opened. */
	lastUsedAt: string | null;
	lastClientId: string;
	lastScheme: string;
	openedBy: PortOpener;
}

const time = (s: string | null): number => (s ? Date.parse(s) || 0 : 0);

/** The rows of GET /operator/port-use, last used first. Rows without an organization or a port are left out. */
export const parsePortUse = (raw: unknown): PortUse[] => listOf(raw).flatMap((r): PortUse[] => {
	const o = obj(r);
	const org = str(o?.org);
	const port = num(o?.port);
	if (!o || !org || !port) return [];
	const lastConnectionAt = strOrNull(o.last_connection_at);
	const lastOpenedAt = strOrNull(o.last_opened_at);
	const openedBy = str(o.opened_by);
	return [{
		org,
		orgName: orgDisplayName(org, str(o.org_name)),
		port,
		protocol: str(o.protocol),
		tunnelsOpened: num(o.tunnels_opened),
		connections: num(o.connections),
		firstOpenedAt: strOrNull(o.first_opened_at),
		lastOpenedAt,
		lastConnectionAt,
		lastUsedAt: lastConnectionAt ?? lastOpenedAt,
		lastClientId: str(o.last_client_id),
		lastScheme: str(o.last_scheme),
		openedBy: (PORT_OPENERS as readonly string[]).includes(openedBy) ? openedBy as PortOpener : 'unknown',
	}];
}).sort((a, b) => time(b.lastUsedAt) - time(a.lastUsedAt));

// ---- display ----

/** "203.0.113.7:51234", "[2001:db8::1]:51234"; the address alone when the port is 0 (grouped denials). */
export const formatSource = (ip: string, port: number): string => {
	if (!ip) return '—';
	if (!port) return ip;
	return ip.includes(':') ? `[${ip}]:${port}` : `${ip}:${port}`;
};

/** The source of a connection. A tunnel between devices: refused sources past a limit are counted together, under 0.0.0.0. */
export const connectionSource = (c: Pick<TunnelConnection, 'protocol' | 'sourceIp' | 'sourcePort'>): string =>
	(c.protocol === 'door' && c.sourceIp === '0.0.0.0' ? t('Several addresses') : formatSource(c.sourceIp, c.sourcePort));

/**
 * A connection through a tunnel between devices: its target and exit device (recorded as "TARGET via EXIT"), and between which
 * devices it was encrypted ('' for a refused one). null for any other connection.
 */
export const doorOf = (c: TunnelConnection): { target: string; exit: string; encrypted: string } | null => {
	if (c.protocol !== 'door') return null;
	const at = c.remote.indexOf(' via ');
	const target = at < 0 ? c.remote : c.remote.slice(0, at);
	const exit = at < 0 ? '' : c.remote.slice(at + 5);
	const encrypted = c.encryption === 'device' && c.status === 'allowed' && exit ? t('Encrypted from {entry} to {exit}', { entry: c.clientName || c.clientId, exit }) : '';
	return { target, exit, encrypted };
};

/** "45 s", "3 min 12 s", "1 h 5 min", "2 d 3 h". Negative or non-finite input counts as 0. */
export const formatConnectionDuration = (ms: number): string => {
	const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
	if (total < 60) return t('{s} s', { s: total });
	const m = Math.floor(total / 60);
	if (m < 60) {
		const s = total % 60;
		return s ? t('{m} min {s} s', { m, s }) : t('{m} min', { m });
	}
	const h = Math.floor(m / 60);
	if (h < 24) {
		const rm = m % 60;
		return rm ? t('{h} h {m} min', { h, m: rm }) : t('{h} h', { h });
	}
	const d = Math.floor(h / 24);
	const rh = h % 24;
	return rh ? t('{d} d {h} h', { d, h: rh }) : t('{d} d', { d });
};

/**
 * How long a connection lasted: ended − started when it closed, started → now while active (with `live`), and
 * nothing for lost connections (their end was never recorded) or grouped denials.
 */
export const connectionDuration = (c: Pick<TunnelConnection, 'startedAt' | 'endedAt' | 'state' | 'status'>, now: Date = new Date()): { label: string; live: boolean } => {
	const start = c.startedAt ? Date.parse(c.startedAt) : Number.NaN;
	if (Number.isNaN(start) || c.status === 'denied') return { label: '—', live: false };
	const end = c.endedAt ? Date.parse(c.endedAt) : Number.NaN;
	if (!Number.isNaN(end)) return { label: formatConnectionDuration(end - start), live: false };
	if (c.state === 'active') return { label: formatConnectionDuration(now.getTime() - start), live: true };
	return { label: '—', live: false };
};

/**
 * The tunnel as ":20005 → 127.0.0.1:22", leaving out what the row doesn't have. A connection without a public port
 * names the person instead: "jason → 127.0.0.1:22".
 */
export const tunnelLabel = (c: Pick<TunnelConnection, 'localPort' | 'remote'> & { username?: string }): string => {
	const port = c.localPort ? `:${c.localPort}` : '';
	const from = port || c.username || '';
	if (from && c.remote) return `${from} → ${c.remote}`;
	return from || c.remote || '—';
};

/** "TCP · SSH", "Proxy · RDP", "UDP", "Between devices", "procy · SSH" (a person's connection through procy). */
export const protocolLabel = (protocol: string, scheme: string): string => {
	// The protocols' names stay as they are.
	const p = protocol === 'proxy' ? 'Proxy' : protocol === 'connect' ? 'procy' : protocol === 'door' ? t('Between devices') : protocol.toUpperCase(); // i18n-ignore
	const s = scheme && scheme.toLowerCase() !== protocol.toLowerCase() ? scheme.toUpperCase() : '';
	return [p, s].filter(Boolean).join(' · ') || '—';
};

/** A server's name in the tables; standalone servers record no node id. */
export const nodeLabel = (nodeId: string): string => nodeId || t('This server');

/** Whether a tunnel's ACL lets any address in: no ACL, or one that includes every address. */
export const isOpenToAny = (acl: string | null | undefined): boolean => {
	if (!acl || !acl.trim()) return true;
	return acl.split(',').some(a => ['0.0.0.0/0', '::/0', '0.0.0.0', '::'].includes(a.trim()));
};

export const openToAnyHint = (): string => t('No IP allow-list: any address on the internet can connect to this tunnel’s port. Restrict it to the addresses that need it.');
export const unfamiliarHint = (): string => t('This address had no API session with your organization in the last 30 days.');

// ---- filters (organization page) ----

export const ACTIVITY_RANGES = [
	{ value: '1h', get label() { return t('Last hour'); }, hours: 1 },
	{ value: '24h', get label() { return t('Last 24 hours'); }, hours: 24 },
	{ value: '7d', get label() { return t('Last 7 days'); }, hours: 7 * 24 },
	{ value: '30d', get label() { return t('Last 30 days'); }, hours: 30 * 24 },
] as const;
export type ActivityRange = typeof ACTIVITY_RANGES[number]['value'];
/** All retained activity (30 days). */
export const DEFAULT_RANGE: ActivityRange = '30d';

export interface ActivityFilters {
	status: ConnectionStatus[];
	state: ConnectionState | '';
	clientId: string;
	tunnelId: string;
	nodeId: string;
	sourceIp: string;
	/** A person's username. */
	username: string;
	range: ActivityRange;
	/** 0-based. */
	page: number;
}

export const emptyFilters = (): ActivityFilters => ({ status: [], state: '', clientId: '', tunnelId: '', nodeId: '', sourceIp: '', username: '', range: DEFAULT_RANGE, page: 0 });

const first = (v: unknown): string => {
	const s = Array.isArray(v) ? v[0] : v;
	return typeof s === 'string' ? s.trim() : '';
};

/** Statuses from "denied,failed" (unknown and repeated ones dropped, in the canonical order). */
export const parseStatusList = (v: unknown): ConnectionStatus[] => {
	const parts = first(v).split(',').map(s => s.trim().toLowerCase());
	return CONNECTION_STATUSES.filter(s => parts.includes(s));
};

/**
 * Filters from the page's URL query: `status` (comma list), `state`, `client_id`, `tunnel_id`, `node_id`,
 * `source_ip`, `username`, `range` (1h, 24h, 7d, 30d) and `page` (1-based). Unknown values fall back to the defaults.
 */
export const parseActivityQuery = (q: Record<string, unknown>): ActivityFilters => {
	const state = first(q.state).toLowerCase();
	const range = first(q.range);
	const page = Number(first(q.page));
	return {
		status: parseStatusList(q.status),
		state: isState(state) ? state : '',
		clientId: first(q.client_id),
		tunnelId: first(q.tunnel_id),
		nodeId: first(q.node_id),
		sourceIp: first(q.source_ip),
		username: first(q.username),
		range: ACTIVITY_RANGES.some(r => r.value === range) ? range as ActivityRange : DEFAULT_RANGE,
		page: Number.isInteger(page) && page > 1 ? page - 1 : 0,
	};
};

/** The URL query of filters (defaults left out), the inverse of parseActivityQuery. */
export const activityQuery = (f: ActivityFilters): Record<string, string> => {
	const q: Record<string, string> = {};
	if (f.status.length) q.status = f.status.join(',');
	if (f.state) q.state = f.state;
	if (f.clientId) q.client_id = f.clientId;
	if (f.tunnelId) q.tunnel_id = f.tunnelId;
	if (f.nodeId) q.node_id = f.nodeId;
	if (f.sourceIp) q.source_ip = f.sourceIp;
	if (f.username) q.username = f.username;
	if (f.range !== DEFAULT_RANGE) q.range = f.range;
	if (f.page > 0) q.page = String(f.page + 1);
	return q;
};

/** Whether anything narrows the list beyond the default range. */
export const hasActivityFilters = (f: ActivityFilters): boolean =>
	!!(f.status.length || f.state || f.clientId || f.tunnelId || f.nodeId || f.sourceIp || f.username || f.range !== DEFAULT_RANGE);

/** GET /tunnel-activity parameters (filter[…], page[…]) for filters, a page size and the current time. */
export const activityParams = (f: ActivityFilters, limit: number, now: Date = new Date()): Record<string, string> => {
	const p: Record<string, string> = {};
	if (f.clientId) p['filter[client_id]'] = f.clientId;
	if (f.tunnelId) p['filter[tunnel_id]'] = f.tunnelId;
	if (f.nodeId) p['filter[node_id]'] = f.nodeId;
	if (f.sourceIp) p['filter[source_ip]'] = f.sourceIp;
	if (f.username) p['filter[username]'] = f.username;
	if (f.status.length) p['filter[status]'] = f.status.join(',');
	if (f.state) p['filter[state]'] = f.state;
	const hours = ACTIVITY_RANGES.find(r => r.value === f.range)?.hours;
	if (hours) p['filter[since]'] = new Date(now.getTime() - hours * 3_600_000).toISOString();
	p['page[limit]'] = String(limit);
	p['page[offset]'] = String(Math.max(0, f.page) * limit);
	return p;
};

/** The organization page filtered to one device, and optionally one of its tunnels. */
export const activityLink = (clientId: string, tunnelId?: string): string => {
	const q = new URLSearchParams();
	if (clientId) q.set('client_id', clientId);
	if (tunnelId) q.set('tunnel_id', tunnelId);
	const s = q.toString();
	return `/tunnel-activity${s ? `?${s}` : ''}`;
};

// ---- operator ----

// The operator console isn't translated.
export const OPERATOR_PERIODS: { value: number; label: string }[] = [ // i18n-ignore
	{ value: 1, label: '24 hours' },
	{ value: 7, label: '7 days' },
	{ value: 30, label: '30 days' },
];
export const DEFAULT_OPERATOR_DAYS = 7;

/** A period of the operator page (1, 7 or 30 days) from a query value; else the default. */
export const operatorPeriod = (v: unknown): number => {
	const n = Number(first(v));
	return OPERATOR_PERIODS.some(p => p.value === n) ? n : DEFAULT_OPERATOR_DAYS;
};

export interface OperatorActivityFilters {
	org: string;
	node: string;
	clientId: string;
	status: ConnectionStatus[];
	state: ConnectionState | '';
	sourceIp: string;
	username: string;
}

export const parseOperatorActivityQuery = (q: Record<string, unknown>): OperatorActivityFilters => {
	const state = first(q.state).toLowerCase();
	return {
		org: first(q.org),
		node: first(q.node),
		clientId: first(q.client_id),
		status: parseStatusList(q.status),
		state: isState(state) ? state : '',
		sourceIp: first(q.source_ip),
		username: first(q.username),
	};
};

/** GET /operator/tunnel-activity parameters. */
export const operatorActivityParams = (f: Partial<OperatorActivityFilters>, limit: number, offset: number): Record<string, string> => {
	const p: Record<string, string> = {};
	if (f.org) p.org = f.org;
	if (f.node) p.node = f.node;
	if (f.clientId) p.client_id = f.clientId;
	if (f.status?.length) p.status = f.status.join(',');
	if (f.state) p.state = f.state;
	if (f.sourceIp) p.source_ip = f.sourceIp;
	if (f.username) p.username = f.username;
	p.limit = String(limit);
	p.offset = String(Math.max(0, offset));
	return p;
};

/** The operator page's connection list with filters (an anchor to the list). */
export const operatorActivityLink = (f: Partial<OperatorActivityFilters>): string => {
	const q = new URLSearchParams();
	if (f.org) q.set('org', f.org);
	if (f.node) q.set('node', f.node);
	if (f.clientId) q.set('client_id', f.clientId);
	if (f.status?.length) q.set('status', f.status.join(','));
	if (f.state) q.set('state', f.state);
	if (f.sourceIp) q.set('source_ip', f.sourceIp);
	if (f.username) q.set('username', f.username);
	const s = q.toString();
	return `/operator/tunnels${s ? `?${s}` : ''}#connections`;
};

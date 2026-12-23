/**
 * Access requests (pohcee/procy#46): an administrator marks a client group so that people who aren't administrators
 * need an approved request to use its devices. They ask for the whole device or one service on it, with a reason and a
 * duration; an approver approves (possibly for less time) or denies it, signed in. The approval ends by itself.
 *
 * The shapes the server answers, read defensively, and the pure logic of the pages: durations, countdowns, labels.
 */

import { apiErrorMessage, apiErrorTitle } from './apiError.ts';
import { apiErrorCode } from './billing.ts';

export const MIN_MINUTES = 5;
/** A week: the longest approval an administrator may allow. */
export const MAX_POLICY_MINUTES = 10080;
export const DEFAULT_POLICY_MINUTES = 240;
export const MAX_REASON_LENGTH = 500;
/** The error code of a use the server refuses because no approval is running. */
export const ACCESS_REQUEST_REQUIRED = 'access_request_required';
/**
 * The error code (409) of turning the setting on while it can't be enforced everywhere: a server of an earlier release
 * runs, or the device processes may not read it yet. A 0.35 release candidate answered the public ports' code.
 */
export const ERR_ACCESS_NODES_UPDATING = 'ERR_CODE_NODES_UPDATING';
export const ACCESS_NODES_UPDATING_CODES = [ERR_ACCESS_NODES_UPDATING, 'ERR_CODE_PUBLIC_PORTS_NODES_UPDATING'];

/** What to say when the setting couldn't be saved: the server's words when it is being updated, else its message. */
export const policyErrorMessage = (err: unknown): string => {
	if (ACCESS_NODES_UPDATING_CODES.includes(apiErrorCode(err))) {
		return apiErrorTitle(err) || 'Some servers of this installation are being updated. Try again when the update is finished.';
	}
	return apiErrorMessage(err);
};

/** Why a button that uses the device leads to the request form. */
export const NEEDS_REQUEST = 'Needs an approved access request. Ask for it on this page.';

/**
 * What an approval allows: the device (or one service on it), or a recorded terminal in the browser only. A kind this
 * page doesn't know is shown as the narrowest (the server grants nothing for it).
 */
export type AccessKind = 'device' | 'recorded_terminal';
export const KIND_DEVICE: AccessKind = 'device';
export const KIND_RECORDED_TERMINAL: AccessKind = 'recorded_terminal';

export interface AccessPolicy {
	group_id: string;
	/** '' = administrators only. */
	approver_group: string;
	max_minutes: number;
	/** Approvals of the group's devices allow a recorded terminal in the browser only. */
	recorded_terminal_only: boolean;
	updated_at: string;
	updated_by: string;
}

export interface AccessService {
	host: string;
	port: number;
}

export interface AccessDevice {
	client_id: string;
	client_name: string;
	max_minutes: number;
	approved_until: string | null;
	scope: 'device' | 'service' | 'recorded_terminal' | null;
	service: AccessService | null;
	request_id: string | null;
	pending_request_id: string | null;
	/** A group of the device requires recorded terminals only. */
	recorded_terminal_only: boolean;
}

export type RequestState = 'pending' | 'approved' | 'denied' | 'cancelled' | 'expired';
export type AccessEndReason = '' | 'expired' | 'revoked' | 'ended' | 'removed';

export interface AccessRequest {
	id: string;
	client_id: string;
	client_name: string;
	requested_by: string;
	service: AccessService | null;
	kind: AccessKind;
	reason: string;
	/** How long it asked for; once approved, how long the approver gave. */
	minutes: number;
	/** How long it asked for, also after an approver gave less (minutes, from an older server). */
	asked_minutes: number;
	state: RequestState;
	created_at: string;
	decided_by: string;
	decided_at: string;
	comment: string;
	starts_at: string;
	ends_at: string;
	ended_at: string;
	ended_by: string;
	end_reason: AccessEndReason;
	active: boolean;
	can_decide: boolean;
	can_end: boolean;
	/** An AI agent's request, as the server tells (not from the name: a person's old login can start with agent:).
	 * It is decided only on its page, with its details shown. */
	from_agent: boolean;
}

export interface ClosedPublicTunnel {
	client_id: string;
	client_name: string;
	tunnel_id: string;
	port: number;
}

/**
 * A tunnel between devices with an exit device that needs approval, the first or (failover) a further one: it keeps
 * working, without a request. exit_client_id is the first such exit.
 */
export interface DoorInto {
	id: string;
	name: string;
	exit_client_id: string;
}

/**
 * A device that no longer matches a client group that needs approval, by what it reports about itself, and still needs
 * approval under it until an administrator releases it (the server's sweep found it).
 */
export interface HeldDevice {
	group_id: string;
	client_id: string;
	/** '' when the device no longer exists. */
	client_name: string;
	since: string;
	left_at: string;
	/** Held because it signs in with the credential of a device held in the group (a new client ID). */
	via_auth: boolean;
	/** The credential it was held with ('' from an older server). */
	client_auth_id: string;
}

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
/** The `data` of a wrapped answer, or the answer itself. */
const unwrap = (raw: unknown): unknown => (isObject(raw) && 'data' in raw ? raw.data : raw);

const REQUEST_STATES: RequestState[] = ['pending', 'approved', 'denied', 'cancelled', 'expired'];
const ACCESS_END_REASONS: AccessEndReason[] = ['', 'expired', 'revoked', 'ended', 'removed'];

export const parseService = (v: unknown): AccessService | null => {
	if (!isObject(v)) return null;
	const host = str(v.host);
	const port = num(v.port);
	return host && port ? { host, port } : null;
};

export const parsePolicy = (v: unknown): AccessPolicy | null => {
	if (!isObject(v) || !str(v.group_id)) return null;
	return {
		group_id: str(v.group_id),
		approver_group: str(v.approver_group),
		max_minutes: num(v.max_minutes) || DEFAULT_POLICY_MINUTES,
		recorded_terminal_only: v.recorded_terminal_only === true,
		updated_at: str(v.updated_at),
		updated_by: str(v.updated_by),
	};
};

/** A list of policies, or null when the answer is no list (the web page of an older server). */
export const parsePolicies = (raw: unknown): AccessPolicy[] | null => {
	const list = unwrap(raw);
	if (!Array.isArray(list)) return null;
	return list.map(parsePolicy).filter((p): p is AccessPolicy => !!p);
};

export const parseClosedPublicTunnels = (v: unknown): ClosedPublicTunnel[] => (Array.isArray(v) ? v : [])
	.filter(isObject)
	.map(t => ({ client_id: str(t.client_id), client_name: str(t.client_name), tunnel_id: str(t.tunnel_id), port: num(t.port) }));

export const parseDoorsInto = (v: unknown): DoorInto[] => (Array.isArray(v) ? v : [])
	.filter(isObject)
	.map(d => ({ id: str(d.id), name: str(d.name), exit_client_id: str(d.exit_client_id) }))
	.filter(d => d.id);

/** The plain warning about tunnels between devices into devices that need approval; '' for none. */
export const doorWarning = (doors: DoorInto[]): string => {
	if (!doors.length) return '';
	const names = doors.map(d => d.name || d.id).join(', ');
	return `Tunnels between devices keep working on devices that need approval: whoever reaches the entry of ${names} `
		+ 'reaches the service behind the device without an approved request. Review them.';
};

/** The warning on a tunnel between devices whose exit device needs approval. */
export const DOOR_INTO_GATED = 'Its exit device needs an approved access request, but this tunnel keeps working: whoever reaches its entry '
	+ 'reaches the service behind the device without an approved request.';

/**
 * Whether a tunnel between devices with these exit devices (one, or all of them in order with failover) leads into a
 * device that needs approval (devices: the list of them). Any exit counts, the first or a further one.
 */
export const leadsIntoGated = (exitIds: string | string[], devices: Pick<AccessDevice, 'client_id'>[]): boolean => {
	const ids = (Array.isArray(exitIds) ? exitIds : [exitIds]).filter(Boolean);
	return devices.some(d => ids.includes(d.client_id));
};

export const parseDevice = (v: unknown): AccessDevice | null => {
	if (!isObject(v) || !str(v.client_id)) return null;
	const scope = v.scope === 'device' || v.scope === 'service' || v.scope === 'recorded_terminal' ? v.scope : null;
	return {
		client_id: str(v.client_id),
		client_name: str(v.client_name),
		max_minutes: num(v.max_minutes) || DEFAULT_POLICY_MINUTES,
		approved_until: strOrNull(v.approved_until),
		scope,
		service: parseService(v.service),
		request_id: strOrNull(v.request_id),
		pending_request_id: strOrNull(v.pending_request_id),
		recorded_terminal_only: v.recorded_terminal_only === true,
	};
};

export const parseDevices = (raw: unknown): AccessDevice[] | null => {
	const list = unwrap(raw);
	if (!Array.isArray(list)) return null;
	return list.map(parseDevice).filter((d): d is AccessDevice => !!d);
};

/** A request's kind: missing (an older server) is the device; anything unknown, the narrowest. */
export const parseKind = (v: unknown): AccessKind =>
	(v === undefined || v === null || v === '' || v === KIND_DEVICE ? KIND_DEVICE : KIND_RECORDED_TERMINAL);

export const parseRequest = (v: unknown): AccessRequest | null => {
	const r = unwrap(v);
	if (!isObject(r) || !str(r.id)) return null;
	const state = REQUEST_STATES.includes(r.state as RequestState) ? r.state as RequestState : 'pending';
	const endReason = ACCESS_END_REASONS.includes(r.end_reason as AccessEndReason) ? r.end_reason as AccessEndReason : '';
	return {
		id: str(r.id),
		client_id: str(r.client_id),
		client_name: str(r.client_name),
		requested_by: str(r.requested_by),
		service: parseService(r.service),
		kind: parseKind(r.kind),
		reason: str(r.reason),
		minutes: num(r.minutes),
		asked_minutes: num(r.asked_minutes) || num(r.minutes),
		state,
		created_at: str(r.created_at),
		decided_by: str(r.decided_by),
		decided_at: str(r.decided_at),
		comment: str(r.comment),
		starts_at: str(r.starts_at),
		ends_at: str(r.ends_at),
		ended_at: str(r.ended_at),
		ended_by: str(r.ended_by),
		end_reason: endReason,
		active: r.active === true,
		can_decide: r.can_decide === true,
		can_end: r.can_end === true,
		from_agent: r.from_agent === true,
	};
};

export const parseRequests = (raw: unknown): AccessRequest[] | null => {
	const list = unwrap(raw);
	if (!Array.isArray(list)) return null;
	return list.map(parseRequest).filter((r): r is AccessRequest => !!r);
};

// ---- Durations ----

/** A whole number of minutes within [MIN_MINUTES, max]; an empty or wrong value gives the fallback. */
export const clampMinutes = (value: number, max: number, fallback = MIN_MINUTES): number => {
	const top = Math.max(MIN_MINUTES, Math.floor(max) || MIN_MINUTES);
	if (!Number.isFinite(value) || value <= 0) return Math.min(Math.max(fallback, MIN_MINUTES), top);
	return Math.min(Math.max(Math.round(value), MIN_MINUTES), top);
};

/** The duration a request form starts with: an hour, or less when the device allows less. */
export const defaultRequestMinutes = (max: number): number => clampMinutes(60, max);

/** Hours and minutes, for the two fields of a duration. */
export const splitMinutes = (total: number): { hours: number; minutes: number } => {
	const t = Math.max(0, Math.round(total) || 0);
	return { hours: Math.floor(t / 60), minutes: t % 60 };
};

export const joinMinutes = (hours: unknown, minutes: unknown): number =>
	Math.max(0, Math.floor(Number(hours) || 0)) * 60 + Math.max(0, Math.floor(Number(minutes) || 0));

/** "45 min", "2 h", "1 h 30 min", "3 days 4 h". */
export const formatAccessDuration = (total: number): string => {
	const t = Math.max(0, Math.round(total) || 0);
	const days = Math.floor(t / 1440);
	const hours = Math.floor((t % 1440) / 60);
	const minutes = t % 60;
	const parts: string[] = [];
	if (days) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
	if (hours) parts.push(`${hours} h`);
	if (minutes || !parts.length) parts.push(`${minutes} min`);
	return parts.join(' ');
};

/** Why a duration can't be asked for, or '' when it can. */
export const durationProblem = (minutes: number, max: number): string => {
	if (!Number.isFinite(minutes) || minutes < MIN_MINUTES) return `At least ${MIN_MINUTES} minutes.`;
	if (minutes > max) return `At most ${formatAccessDuration(max)}.`;
	return '';
};

/** Why a reason can't be sent, or '' when it can. */
export const reasonProblem = (reason: string): string => {
	const r = reason.trim();
	if (!r) return 'Say why you need access.';
	if (r.length > MAX_REASON_LENGTH) return `At most ${MAX_REASON_LENGTH} characters.`;
	return '';
};

/** Why a service can't be asked for, or '' when it can. */
export const serviceProblem = (host: string, port: unknown): string => {
	if (!host.trim()) return 'Enter the address of the service, as the device sees it (such as 127.0.0.1).';
	if (/\s/.test(host.trim())) return 'An address has no spaces.';
	const p = Number(port);
	if (!Number.isInteger(p) || p < 1 || p > 65535) return 'A port is a number from 1 to 65535.';
	return '';
};

/** "for 10 min", and "for 10 min, approved for 5 min" when an approver gave less than asked. */
export const askedFor = (r: Pick<AccessRequest, 'minutes' | 'asked_minutes' | 'state'>): string => {
	const asked = r.asked_minutes || r.minutes;
	const line = `for ${formatAccessDuration(asked)}`;
	return r.state === 'approved' && r.minutes && r.minutes !== asked ? `${line}, approved for ${formatAccessDuration(r.minutes)}` : line;
};

// ---- Time ----

/** Milliseconds left until `until` (never below 0), or 0 for no time. */
export const msLeft = (until: string | null | undefined, now: number): number => {
	if (!until) return 0;
	const end = Date.parse(until);
	return Number.isFinite(end) ? Math.max(0, end - now) : 0;
};

/** "1:02:03" or "12:05": what is left of an approval, counting down every second. */
export const formatCountdown = (ms: number): string => {
	const total = Math.max(0, Math.ceil(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	const pad = (n: number) => String(n).padStart(2, '0');
	return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};

/** Whether the device's approval for this user is running. */
export const approvalRunning = (device: Pick<AccessDevice, 'approved_until'> | null | undefined, now: number): boolean =>
	!!device && msLeft(device.approved_until, now) > 0;

/** The time of day (and the date when it isn't today) of an ISO time, in the browser's locale. */
export const formatWhen = (iso: string | null | undefined, now = Date.now()): string => {
	if (!iso) return '';
	const t = new Date(iso);
	if (Number.isNaN(t.getTime())) return '';
	const sameDay = t.toDateString() === new Date(now).toDateString();
	return sameDay
		? t.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
		: t.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// ---- Requests ----

export const serviceLabel = (service: AccessService | null): string =>
	(service ? `${service.host.includes(':') ? `[${service.host}]` : service.host}:${service.port}` : 'Whole device');

/** What a request is for, in a few words: "Whole device", "127.0.0.1:3389", "Recorded terminal only (whole device)". */
export const scopeLabel = (r: Pick<AccessRequest, 'service' | 'kind'>): string =>
	(r.kind === KIND_RECORDED_TERMINAL
		? `Recorded terminal only${r.service ? ` (${serviceLabel(r.service)})` : ''}`
		: serviceLabel(r.service));

/** What a running approval of the device allows: "Whole device", "Only 127.0.0.1:3389", "Recorded terminal only". */
export const deviceScopeLabel = (d: Pick<AccessDevice, 'scope' | 'service'>): string => {
	if (d.scope === 'recorded_terminal') return `Recorded terminal only${d.service ? ` (${serviceLabel(d.service)})` : ''}`;
	if (d.scope === 'service') return `Only ${serviceLabel(d.service)}`;
	return 'Whole device';
};

/** What an approval of a recorded terminal allows, and what it doesn't, for the person asking and the approver. */
export const RECORDED_TERMINAL_ALLOWS = 'Only a terminal in the browser, always recorded. No files, commands, scripts, '
	+ 'schedules, uploads, tunnels, procy connect, drives or remote desktop. A password saved for the device can sign the '
	+ 'terminal in, but can’t be seen or saved.';

/** On the device page, when a group of the device requires recorded terminals and the approval runs as one. */
export const NARROWED_BY_GROUP = 'This device’s group now allows a recorded terminal only, so your approval covers only that.';

/**
 * What the recording does and doesn't show, said plainly: it limits the ways in through Procy, no more.
 */
export const RECORDED_TERMINAL_LIMITS = 'The recording shows the screen, not everything done: someone with a shell can '
	+ 'start other programs or open their own way in from the device. This limits the ways in through Procy, no more.';

export type StateTone = 'pending' | 'active' | 'ok' | 'muted' | 'danger';

/** A short label and a tone for a request's state. */
export const stateLabel = (r: Pick<AccessRequest, 'state' | 'active' | 'end_reason'>): { label: string; tone: StateTone } => {
	switch (r.state) {
		case 'pending': return { label: 'Waiting for approval', tone: 'pending' };
		case 'denied': return { label: 'Denied', tone: 'danger' };
		case 'cancelled': return { label: 'Cancelled', tone: 'muted' };
		case 'expired': return { label: 'No answer in time', tone: 'muted' };
		case 'approved':
			if (r.active) return { label: 'Approved, running', tone: 'active' };
			if (r.end_reason === 'revoked') return { label: 'Ended by an approver', tone: 'muted' };
			if (r.end_reason === 'ended') return { label: 'Ended early', tone: 'muted' };
			if (r.end_reason === 'removed') return { label: 'Ended: the user or the device was removed', tone: 'muted' };
			return { label: 'Ended', tone: 'muted' };
	}
};

export type RequestTab = 'pending' | 'active' | 'past';

export const requestTab = (r: Pick<AccessRequest, 'state' | 'active'>): RequestTab => {
	if (r.state === 'pending') return 'pending';
	if (r.state === 'approved' && r.active) return 'active';
	return 'past';
};

/** Pending, active and past requests, newest first. */
export const partitionRequests = (list: AccessRequest[]): Record<RequestTab, AccessRequest[]> => {
	const out: Record<RequestTab, AccessRequest[]> = { pending: [], active: [], past: [] };
	const sorted = [...list].sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
	for (const r of sorted) out[requestTab(r)].push(r);
	return out;
};

/** The pending requests this user may decide: the count on the navigation's badge. */
export const decidableCount = (list: Pick<AccessRequest, 'state' | 'can_decide'>[]): number =>
	list.filter(r => r.state === 'pending' && r.can_decide).length;

/** The body of a new request. */
export const requestBody = (input: {
	clientId: string;
	wholeDevice: boolean;
	host: string;
	port: unknown;
	reason: string;
	minutes: number;
	/** Only a recorded terminal; left out otherwise, as older servers know no kind. */
	recordedTerminal?: boolean;
}) => ({
	client_id: input.clientId,
	service: input.wholeDevice ? null : { host: input.host.trim(), port: Number(input.port) },
	reason: input.reason.trim(),
	minutes: input.minutes,
	...(input.recordedTerminal ? { kind: KIND_RECORDED_TERMINAL } : {}),
});

/** The body of an approval: narrowed to a recorded terminal only when asked (never sent wider). */
export const approveBody = (input: { minutes?: number; comment?: string; recordedTerminal?: boolean; detailsHash?: string }) => ({
	...(input.minutes !== undefined ? { minutes: input.minutes } : {}),
	...(input.comment ? { comment: input.comment } : {}),
	...(input.recordedTerminal ? { kind: KIND_RECORDED_TERMINAL } : {}),
	// an AI agent's request: the hash of the details its page showed, which approving it needs
	...(input.detailsHash ? { details_hash: input.detailsHash } : {}),
});

/** The body that turns the setting on (or changes it) for a client group. */
export const policyBody = (approverGroup: string, maxMinutes: number, recordedTerminalOnly?: boolean) => ({
	approver_group: approverGroup.trim(),
	max_minutes: Math.min(Math.max(Math.round(maxMinutes) || DEFAULT_POLICY_MINUTES, MIN_MINUTES), MAX_POLICY_MINUTES),
	// left out where the server can't take it, so that an older server never sees it
	...(recordedTerminalOnly !== undefined ? { recorded_terminal_only: recordedTerminalOnly } : {}),
});

/** The address of a request's page, which the emails link to. */
export const requestPath = (id: string) => `/access-requests/${encodeURIComponent(id)}`;

/** Whether a path is an access request's page (any case, trailing slash, query or fragment). */
export const isAccessRequestPath = (path: string): boolean =>
	/^\/access-requests\/[^/]+\/?$/i.test(path.split(/[?#]/)[0] || '');

/** A list of held devices, or null when the answer is no list (the web page of an older server). */
export const parseHeld = (raw: unknown): HeldDevice[] | null => {
	const list = unwrap(raw);
	if (!Array.isArray(list)) return null;
	return list.filter(isObject)
		.map(h => ({ group_id: str(h.group_id), client_id: str(h.client_id), client_name: str(h.client_name), since: str(h.since), left_at: str(h.left_at), via_auth: h.via_auth === true, client_auth_id: str(h.client_auth_id) }))
		.filter(h => h.group_id && h.client_id);
};

/** Why a held device still needs approval. */
export const heldNote = (groupId: string, viaAuth = false): string =>
	(viaAuth
		? `This client ID signs in with the credential of a device held in the client group ${groupId}, so it can be the same machine, and still needs approval under it. `
		: `This device no longer matches the client group ${groupId} by what it reports about itself, and still needs approval under it. `)
	+ 'If the change was meant, release it; if not, find out who changed the device.';

/** The reminder, when approval is on, of what a credential holds. */
export const SHARED_CREDENTIALS = 'Give each device in this group its own credential (client authentication ID). '
	+ 'A device added later with the credential of a device in this group is held until an administrator releases it. '
	+ 'A credential that other devices already used when the device joined holds nobody.';

/** Devices held through one credential in one group, two or more of them: released together. */
export interface HeldCredential {
	group_id: string;
	client_auth_id: string;
	items: HeldDevice[];
}

/** The devices of items held through a credential, by group and credential, where two or more share one. */
export const heldByCredential = (items: HeldDevice[]): HeldCredential[] => {
	const by = new Map<string, HeldCredential>();
	for (const h of items) {
		if (!h.via_auth || !h.client_auth_id) continue;
		const k = `${h.group_id}\u0000${h.client_auth_id}`;
		const g = by.get(k) ?? { group_id: h.group_id, client_auth_id: h.client_auth_id, items: [] };
		g.items.push(h);
		by.set(k, g);
	}
	return [...by.values()].filter(g => g.items.length > 1)
		.sort((a, b) => a.group_id.localeCompare(b.group_id) || a.client_auth_id.localeCompare(b.client_auth_id));
};

/** Whether a group's only rule is the connection state, which access requests don't go by: the group is every device. */
export const connectionStateOnly = (params: Record<string, unknown> | null | undefined): boolean => {
	if (!params) return false;
	const set = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : isObject(v) ? Object.values(v).some(set) : !!v);
	return set(params.connection_state) && Object.entries(params).every(([k, v]) => k === 'connection_state' || !set(v));
};

/** The warning of a group whose only rule is the connection state. */
export const CONNECTION_STATE_ONLY = 'This group’s only rule is the connection state, which access requests don’t go by, so the setting covers '
	+ 'every device of the organization. Add a rule that picks the devices.';

/**
 * Who can reach a device, and why (pohcee/procy#107): the answer of GET /clients/{id}/access read defensively, and
 * the words the device page shows for it — why the device is in a device group (or not), the paths a user group
 * reaches it by, and the approval those paths need. Pure, so the unit tests cover the words.
 */

import { apiErrorMessage } from './apiError.ts';
import { t, tn } from './i18n.ts';
import { ADMINISTRATORS } from './userGroupAccess.ts';

/** One rule of a device group checked against one device, as the server explains it. */
export interface RuleResult {
	/** A `params` key: tag, label, os_family, client_id, … */
	rule: string;
	/** The label key, for `label` rules (one result per key); '' otherwise. */
	key: string;
	/** `and` / `or` for tag rules; '' otherwise. */
	operator: string;
	patterns: string[];
	/** The device's values for the rule. */
	values: string[];
	matched: boolean;
	matched_values: string[];
}

/** A device group's access-request policy. */
export interface AccessApproval {
	/** '' = administrators approve. */
	approver_group: string;
	max_minutes: number;
	recorded_only: boolean;
	/** Which recorded sessions, when the server says; '' = a recorded terminal. */
	recorded_kind: string;
}

export type AccessVia = { kind: 'client_group'; id: string } | { kind: 'device' };

export interface DeviceAccessGroup {
	id: string;
	description: string;
	member: boolean;
	/** Access requests hold the device in a group it no longer matches. */
	held: boolean;
	no_rules: boolean;
	/** The group's only rule is `client_id`, or it has none: devices are added and removed one by one. */
	list_group: boolean;
	rules: RuleResult[];
	allowed_user_groups: string[];
	approval: AccessApproval | null;
}

export interface DeviceAccessUserGroup {
	name: string;
	via: AccessVia[];
	/** Null when one of its paths needs no approval. */
	approval: AccessApproval | null;
}

export interface DeviceAccessYou {
	admin: boolean;
	via: AccessVia[];
	approval: AccessApproval | null;
}

export interface DeviceAccess {
	client_id: string;
	/** Nobody but administrators can reach the device. */
	admins_only: boolean;
	/** The device's own list of allowed user groups. */
	own_list: string[];
	groups: DeviceAccessGroup[];
	user_groups: DeviceAccessUserGroup[];
	you: DeviceAccessYou | null;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);

export const parseRuleResult = (raw: unknown): RuleResult | null => {
	if (!isObject(raw) || !str(raw.rule)) return null;
	return {
		rule: str(raw.rule),
		key: str(raw.key),
		operator: str(raw.operator),
		patterns: strings(raw.patterns),
		values: strings(raw.values),
		matched: raw.matched === true,
		matched_values: strings(raw.matched_values),
	};
};

export const parseRuleResults = (raw: unknown): RuleResult[] =>
	(Array.isArray(raw) ? raw.map(parseRuleResult).filter((r): r is RuleResult => !!r) : []);

export const parseApproval = (raw: unknown): AccessApproval | null => {
	if (!isObject(raw)) return null;
	return {
		approver_group: str(raw.approver_group),
		max_minutes: typeof raw.max_minutes === 'number' && raw.max_minutes > 0 ? raw.max_minutes : 0,
		recorded_only: raw.recorded_only === true,
		recorded_kind: str(raw.recorded_kind),
	};
};

export const parseVia = (raw: unknown): AccessVia[] => {
	if (!Array.isArray(raw)) return [];
	const out: AccessVia[] = [];
	for (const v of raw) {
		if (!isObject(v)) continue;
		if (v.kind === 'device') out.push({ kind: 'device' });
		else if (v.kind === 'client_group' && str(v.id)) out.push({ kind: 'client_group', id: str(v.id) });
	}
	return out;
};

const parseGroup = (raw: unknown): DeviceAccessGroup | null => {
	if (!isObject(raw) || !str(raw.id)) return null;
	return {
		id: str(raw.id),
		description: str(raw.description),
		member: raw.member === true,
		held: raw.held === true,
		no_rules: raw.no_rules === true,
		list_group: raw.list_group === true,
		rules: parseRuleResults(raw.rules),
		allowed_user_groups: strings(raw.allowed_user_groups),
		approval: parseApproval(raw.approval),
	};
};

const parseUserGroup = (raw: unknown): DeviceAccessUserGroup | null => {
	if (!isObject(raw) || !str(raw.name)) return null;
	return { name: str(raw.name), via: parseVia(raw.via), approval: parseApproval(raw.approval) };
};

/** The answer of GET /clients/{id}/access (with or without its `data` envelope), or null when it is none. */
export const parseDeviceAccess = (raw: unknown): DeviceAccess | null => {
	const body = isObject(raw) && isObject(raw.data) ? raw.data : raw;
	if (!isObject(body) || !Array.isArray(body.groups)) return null;
	const you = isObject(body.you)
		? { admin: body.you.admin === true, via: parseVia(body.you.via), approval: parseApproval(body.you.approval) }
		: null;
	return {
		client_id: str(body.client_id),
		admins_only: body.admins_only === true,
		own_list: strings(body.own_list),
		groups: body.groups.map(parseGroup).filter((g): g is DeviceAccessGroup => !!g),
		user_groups: Array.isArray(body.user_groups)
			? body.user_groups.map(parseUserGroup).filter((g): g is DeviceAccessUserGroup => !!g)
			: [],
		you,
	};
};

// ── Words ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** What each rule is called in a sentence. */
export const RULE_NAMES: Record<string, string> = {
	get client_id() { return t('device ID'); },
	get name() { return t('name'); },
	get os() { return t('OS'); },
	get os_arch() { return t('architecture'); },
	get os_family() { return t('OS family'); },
	get os_kernel() { return t('kernel'); },
	get hostname() { return t('hostname'); },
	get ipv4() { return t('IPv4 address'); },
	get ipv6() { return t('IPv6 address'); },
	get tag() { return t('tag'); },
	get label() { return t('label'); },
	get version() { return t('client version'); },
	get address() { return t('address'); },
	get client_auth_id() { return t('device credential'); },
	get connection_state() { return t('connection state'); },
};

export const ruleName = (rule: string): string => (Object.hasOwn(RULE_NAMES, rule) ? RULE_NAMES[rule]! : rule.replaceAll('_', ' '));

const orList = (items: string[]): string => joinWords(items, 'or');
const andList = (items: string[]): string => joinWords(items, 'and');

/** `a`, `a or b`, `a, b or c`. */
export const joinWords = (items: string[], conjunction: 'and' | 'or'): string => {
	if (items.length <= 1) return items[0] ?? '';
	const list = items.slice(0, -1).reduce((a, b) => t('{list}, {item}', { list: a, item: b }));
	const last = items[items.length - 1]!;
	return conjunction === 'and' ? t('{list} and {last}', { list, last }) : t('{list} or {last}', { list, last });
};

/** Why a rule matched this device: "tagged ci", "OS family linux", "label site=lab-1". */
export const ruleMatchWords = (r: RuleResult): string => {
	const values = r.matched_values.length ? r.matched_values : r.values;
	switch (r.rule) {
		case 'tag':
			return t('tagged {tags}', { tags: r.operator === 'and' ? andList(values) : orList(values) });
		case 'label':
			return t('label {key}={value}', { key: r.key, value: values[0] ?? '' });
		case 'client_id':
			return t('chosen by ID');
		case 'connection_state':
			return values[0] ?? t('its connection state');
		default:
			return t('{rule} {values}', { rule: ruleName(r.rule), values: orList(values) });
	}
};

/** What a rule asks for: "tagged ci", "tagged ci and web", "OS family linux* or darwin", "label site=lab-*". */
export const ruleNeedWords = (r: RuleResult): string => {
	switch (r.rule) {
		case 'tag':
			if (!r.patterns.length) return t('with no tags allowed');
			return t('tagged {tags}', { tags: r.operator === 'and' ? andList(r.patterns) : orList(r.patterns) });
		case 'label':
			return t('with label {key}={values}', { key: r.key, values: orList(r.patterns) });
		case 'client_id':
			return t('chosen one by one');
		case 'connection_state':
			return orList(r.patterns);
		default:
			return r.patterns.length
				? t('with {rule} {values}', { rule: ruleName(r.rule), values: orList(r.patterns) })
				: t('with no {rule} allowed', { rule: ruleName(r.rule) });
	}
};

/** Why a rule did not match this device: "needs tag ci* — this device’s tags: linux". */
export const ruleFailWords = (r: RuleResult): string => {
	const need = ruleNeedWords(r);
	switch (r.rule) {
		case 'tag':
			return r.values.length
				? t('takes devices {need} — this device’s tags: {tags}', { need, tags: r.values.join(', ') })
				: t('takes devices {need} — this device has no tags', { need });
		case 'label': {
			const has = r.values[0];
			return has
				? t('takes devices {need} — this device has {key}={value}', { need, key: r.key, value: has })
				: t('takes devices {need} — this device has no label {key}', { need, key: r.key });
		}
		case 'client_id':
			return t('takes devices chosen one by one, and this device isn’t on its list');
		case 'connection_state':
			return r.values[0]
				? t('takes only {states} devices — this device is {state}', { states: orList(r.patterns), state: r.values[0] })
				: t('takes only {states} devices — this device is in another state', { states: orList(r.patterns) });
		default:
			return r.values.length
				? t('takes devices {need} — this device has {values}', { need, values: orList(r.values) })
				: t('takes devices {need} — this device has none', { need });
	}
};

/** Why the device is in a group: "tagged ci and OS family linux", "chosen by ID". */
export const memberReason = (g: DeviceAccessGroup): string => {
	if (g.held) return t('held — no longer matches; an administrator can release it');
	const matched = g.rules.filter(r => r.matched);
	if (!matched.length) return '';
	return andList(matched.map(ruleMatchWords));
};

/** What a group takes: "ci-runners takes devices tagged ci and with OS family linux*". */
export const groupTakesWords = (g: DeviceAccessGroup): string => {
	if (g.no_rules) return t('{group} has no rules yet, so it takes no devices', { group: g.id });
	if (g.list_group) return t('{group} takes devices chosen one by one', { group: g.id });
	return t('{group} takes devices {need}', { group: g.id, need: andList(g.rules.map(ruleNeedWords)) });
};

/** Why the device is not in a group: the first rule it fails, or that the group has no rules. */
export const notMemberReason = (g: DeviceAccessGroup): string => {
	if (g.no_rules) return t('has no rules yet, so it takes no devices');
	const failing = g.rules.find(r => !r.matched);
	return failing ? ruleFailWords(failing) : t('doesn’t take this device');
};

/**
 * The tags that would put the device in a group whose only rule is a plain tag rule (no wildcards), less those it has
 * already; null when tags alone can't, or the rule is anything else.
 */
export const tagsToJoin = (g: DeviceAccessGroup, deviceTags: string[]): string[] | null => {
	if (g.member || g.no_rules || g.rules.length !== 1) return null;
	const [r] = g.rules;
	if (!r || r.rule !== 'tag' || !r.patterns.length) return null;
	const has = new Set(deviceTags.map(tag => tag.toLowerCase()));
	const literal = (p: string) => !p.includes('*');
	if (r.operator === 'and') {
		if (!r.patterns.every(literal)) return null;
		const missing = r.patterns.filter(p => !has.has(p.toLowerCase()));
		return missing.length ? missing : null;
	}
	const first = r.patterns.find(literal);
	return first ? [first] : null;
};

/** "up to 60 min", "up to 4 h", "up to 7 days". */
export const durationWords = (minutes: number): string => {
	if (minutes < 120) return t('{n} min', { n: String(minutes) });
	if (minutes % 1440 === 0) return tn('{n} day', '{n} days', minutes / 1440);
	if (minutes % 60 === 0) return t('{n} h', { n: String(minutes / 60) });
	return t('{n} min', { n: String(minutes) });
};

const recordedWords = (kind: string): string => {
	if (kind === 'recorded_desktop') return t('recorded remote desktop only');
	if (kind === 'recorded_session') return t('recorded terminal or remote desktop only');
	return t('recorded terminal only');
};

/** "needs approval from leads, up to 60 min, recorded terminal only"; '' without a policy. */
export const approvalWords = (a: AccessApproval | null): string => {
	if (!a) return '';
	const parts = [a.approver_group ? t('needs approval from {group}', { group: a.approver_group }) : t('needs approval from an administrator')];
	if (a.max_minutes) parts.push(t('up to {duration}', { duration: durationWords(a.max_minutes) }));
	if (a.recorded_only) parts.push(recordedWords(a.recorded_kind));
	return parts.reduce((list, item) => t('{list}, {item}', { list, item }));
};

/** One path, in words: "through device group ci-runners — tagged ci", "on this device's own list". */
export const viaWords = (via: AccessVia, groups: DeviceAccessGroup[]): string => {
	if (via.kind === 'device') return t('on this device’s own list');
	const g = groups.find(x => x.id === via.id);
	const reason = g ? memberReason(g) : '';
	return reason ? t('through device group {group} — {reason}', { group: via.id, reason }) : t('through device group {group}', { group: via.id });
};

/** The groups shown on the device page: members (held last), then the others, each by name. */
export const sortGroups = (groups: DeviceAccessGroup[]): { members: DeviceAccessGroup[]; others: DeviceAccessGroup[] } => {
	const byId = (a: DeviceAccessGroup, b: DeviceAccessGroup) => a.id.localeCompare(b.id);
	const members = groups.filter(g => g.member || g.held).sort((a, b) => Number(a.held) - Number(b.held) || byId(a, b));
	const others = groups.filter(g => !g.member && !g.held).sort(byId);
	return { members, others };
};

/** The groups the device can be added to from its page: device-list groups it isn't in. */
export const addableGroups = (groups: DeviceAccessGroup[]): DeviceAccessGroup[] =>
	groups.filter(g => g.list_group && !g.member && !g.held).sort((a, b) => a.id.localeCompare(b.id));

/** The device can be taken out of the group from its page: it is on the group's list of devices. */
export const canRemoveFromGroup = (g: DeviceAccessGroup): boolean => g.list_group && g.member && !g.no_rules;

/** The device's tags that put it in groups: tag → group IDs (exact tag as the device has it). */
export const tagsUsedBy = (groups: DeviceAccessGroup[]): Record<string, string[]> => {
	const out: Record<string, string[]> = {};
	for (const g of groups) {
		if (!g.member) continue;
		for (const r of g.rules) {
			if (r.rule !== 'tag' || !r.matched) continue;
			for (const tag of r.matched_values) {
				const list = (out[tag] ??= []);
				if (!list.includes(g.id)) list.push(g.id);
			}
		}
	}
	return out;
};

/** The device's label keys that put it in groups: key → group IDs. */
export const labelsUsedBy = (groups: DeviceAccessGroup[]): Record<string, string[]> => {
	const out: Record<string, string[]> = {};
	for (const g of groups) {
		if (!g.member) continue;
		for (const r of g.rules) {
			if (r.rule !== 'label' || !r.matched || !r.key) continue;
			const list = (out[r.key] ??= []);
			if (!list.includes(g.id)) list.push(g.id);
		}
	}
	return out;
};

/** Plain tags the groups ask for (no wildcards), for suggestions in the tag editor. */
export const tagsGroupsAskFor = (groups: DeviceAccessGroup[]): string[] => {
	const out = new Set<string>();
	for (const g of groups) {
		for (const r of g.rules) {
			if (r.rule === 'tag') r.patterns.filter(p => !p.includes('*')).forEach(p => out.add(p));
		}
	}
	return [...out].sort();
};

/** Tags to suggest: those other devices have and those groups ask for, less the device's own. */
export const tagSuggestions = (otherDeviceTags: string[][], groupTags: string[], own: string[]): string[] => {
	const mine = new Set(own.map(tag => tag.toLowerCase()));
	const seen = new Map<string, string>();
	for (const tag of [...groupTags, ...otherDeviceTags.flat()]) {
		const k = tag.trim().toLowerCase();
		if (k && !mine.has(k) && !seen.has(k)) seen.set(k, tag.trim());
	}
	return [...seen.values()].sort((a, b) => a.localeCompare(b));
};

/** The body of POST /clients/{id}/acl: each name once, trimmed, in order; never Administrators (always allowed). */
export const ownListPayload = (names: string[]): { allowed_user_groups: string[] } => {
	const out: string[] = [];
	for (const n of names) {
		const name = n.trim();
		if (name && name !== ADMINISTRATORS && !out.includes(name)) out.push(name);
	}
	return { allowed_user_groups: out.sort((a, b) => a.localeCompare(b)) };
};

/**
 * What changes for a user group taken off the device's own list: whether its people still reach the device through a
 * device group (which ones), or lose access.
 */
export const afterOwnListRemoval = (name: string, access: DeviceAccess | null): { keeps: boolean; through: string[] } => {
	const ug = access?.user_groups.find(u => u.name === name);
	const through = (ug?.via ?? []).flatMap(v => (v.kind === 'client_group' ? [v.id] : []));
	return { keeps: through.length > 0, through };
};

/** The other paths a user group reaches the device by, for the picker: "already reaches it through ci-runners". */
export const otherPathsOf = (name: string, access: DeviceAccess | null): string[] =>
	(access?.user_groups.find(u => u.name === name)?.via ?? []).flatMap(v => (v.kind === 'client_group' ? [v.id] : []));

/** The device payload's own list (old servers too): `allowed_user_groups`, null for none. */
export const ownListOfDevice = (device: { allowed_user_groups?: string[] | null } | null | undefined): string[] =>
	strings(device?.allowed_user_groups);

/** Whether tags and labels can be edited now, and why not. */
export const tagEditState = (opts: { serverAttributes: boolean; online: boolean; needsRequest: boolean }): { can: boolean; reason: string } => {
	if (opts.needsRequest) return { can: false, reason: t('Needs an approved access request.') };
	if (opts.serverAttributes || opts.online) return { can: true, reason: '' };
	return { can: false, reason: t('This server keeps tags on the device: edit them when it’s online.') };
};

/** Where device groups and user groups are managed (the device groups page is the renamed client groups page). */
export const DEVICE_GROUPS_PATH = '/device-groups';
export const USER_GROUPS_PATH = '/user-groups';
export const deviceGroupLink = (id: string): string => `${DEVICE_GROUPS_PATH}#${encodeURIComponent(id)}`;
export const userGroupLink = (name: string): string => `${USER_GROUPS_PATH}#${encodeURIComponent(name)}`;

/** The user groups that reach the device only through this group: they lose it when the device leaves the group. */
export const losingWithGroup = (groupId: string, access: DeviceAccess | null): string[] =>
	(access?.user_groups ?? [])
		.filter(u => u.via.length > 0 && u.via.every(v => v.kind === 'client_group' && v.id === groupId))
		.map(u => u.name)
		.sort((a, b) => a.localeCompare(b));

/** Who a group lets in: "lets in dev and ops", or "Administrators only". */
export const allowedWords = (g: DeviceAccessGroup): string =>
	(g.allowed_user_groups.length ? t('lets in {groups}', { groups: joinWords(g.allowed_user_groups, 'and') }) : t('Administrators only'));

/** Tags typed into the "add" form: comma separated, trimmed, each once. */
export const splitTags = (text: string): string[] => [...new Set(text.split(',').map(tag => tag.trim()).filter(Boolean))];

/** Why saving tags and labels failed, in words: the older server's refusals get an explanation. */
export const tagEditErrorMessage = (err: unknown, serverAttributes: boolean): string => {
	const e = err as { status?: number; statusCode?: number; response?: { status?: number }; data?: { errors?: { title?: string; detail?: string }[] }; message?: string } | null;
	const status = e?.status ?? e?.statusCode ?? e?.response?.status;
	const text = e?.data?.errors?.[0]?.title || e?.data?.errors?.[0]?.detail || e?.message || '';
	if (!serverAttributes && status === 404) return t('The device went offline: this server keeps tags on the device, so edit them when it’s online.');
	if (!serverAttributes && status === 409 && /attributes file/i.test(text)) {
		return t('This device’s tags are set in its configuration file, not in an attributes file, so they can’t be changed here.');
	}
	return t('Couldn’t save the tags and labels: {error}', { error: apiErrorMessage(err) });
};

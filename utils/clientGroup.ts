/**
 * Device groups (client groups in the API): their rules (`params`) as a form and in words, and the payload of a save.
 * Pure helpers (tested in tests/clientGroup.test.ts).
 *
 * How the server matches (`Client.BelongsTo`): every rule present must match (AND); within a rule one value is enough
 * (OR), except a tag rule `{"and": [...]}`. Values match case-insensitively with `*` wildcards. A group without rules
 * matches no device. An absent rule (or `null`) matches every device, a present, empty list matches none: so the form
 * keeps an emptied rule as `[]` and never drops a key the administrator didn't remove.
 */

import { t, tc, tn } from './i18n.ts';

/** The rules of a group as the server stores them: kept as raw JSON, so nothing the form doesn't know is lost. */
export type RawParams = Record<string, unknown>;

/** The rules the form offers, in the order the field menu lists them. */
export const RULE_FIELDS = [
	'tag', 'label', 'client_id', 'name', 'hostname', 'os_family', 'os', 'os_kernel', 'os_arch',
	'ipv4', 'ipv6', 'address', 'version', 'client_auth_id', 'connection_state',
] as const;
export type RuleField = typeof RULE_FIELDS[number];

export const RULE_LABELS: Record<RuleField, string> = {
	get tag() { return t('Tag'); },
	get label() { return tc('rule', 'Label'); },
	get client_id() { return t('Device ID'); },
	get name() { return t('Name'); },
	get hostname() { return t('Hostname'); },
	get os_family() { return t('OS family'); },
	get os() { return t('OS'); },
	get os_kernel() { return t('OS kernel'); },
	get os_arch() { return t('Architecture'); },
	get ipv4() { return t('IPv4 address'); },
	get ipv6() { return t('IPv6 address'); },
	get address() { return t('Connected from'); },
	get version() { return t('Client version'); },
	get client_auth_id() { return t('Device credential'); },
	get connection_state() { return t('Connection state'); },
};

/**
 * What devices report about themselves on every connect. A group that needs approval and matches only on these lets
 * whoever controls a device move it into the group. Tags and labels are kept by the server (set by people on the
 * website), so they don't count; neither do device IDs and credentials.
 */
export const DEVICE_REPORTED_FIELDS: ReadonlySet<string> = new Set([
	'name', 'hostname', 'os', 'os_arch', 'os_family', 'os_kernel', 'ipv4', 'ipv6', 'address', 'version', 'connection_state',
]);

export type TagOperator = 'or' | 'and';
export type RulesMode = 'devices' | 'tags' | 'custom' | 'json';

/** One row of the custom rules form. */
export interface RuleRow {
	/** Stable key for v-for. */
	uid: number;
	field: RuleField;
	/** The label key, for label rows. */
	key: string;
	values: string[];
	/** For tag rows: any / all. */
	operator: TagOperator;
}

export interface RulesForm {
	mode: RulesMode;
	/** Chosen devices (mode `devices`). */
	clientIds: string[];
	/** Devices with tags (mode `tags`). */
	tags: string[];
	tagOperator: TagOperator;
	/** Custom rules (mode `custom`). */
	rows: RuleRow[];
	/** The rules as JSON (mode `json`). */
	json: string;
	/** Why the rules open as JSON ('' when the administrator chose it), for the note above them. */
	jsonReason: string;
}

let nextUid = 1;
export const newRow = (field: RuleField = 'tag', values: string[] = [], key = '', operator: TagOperator = 'or'): RuleRow => ({
	uid: nextUid++, field, key, values: [...values], operator,
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(s => typeof s === 'string');

/** The rules that are present (a `null` rule is the same as an absent one). */
export const presentRules = (params: RawParams | null | undefined): [string, unknown][] =>
	Object.entries(params ?? {}).filter(([, v]) => v !== null && v !== undefined).sort(([a], [b]) => fieldOrder(a) - fieldOrder(b));

/** Rules in the order the form lists them (tags and labels first); unknown ones last. */
const fieldOrder = (k: string): number => {
	const i = (RULE_FIELDS as readonly string[]).indexOf(k);
	return i < 0 ? RULE_FIELDS.length : i;
};

/** A group without rules matches no device. */
export const hasNoRules = (params: RawParams | null | undefined): boolean => presentRules(params).length === 0;

/** A tag rule as operator + values, or null when it isn't one the form can show. */
export const parseTagRule = (v: unknown): { operator: TagOperator; values: string[] } | null => {
	if (isStringList(v)) return { operator: 'or', values: v };
	if (!isObject(v)) return null;
	const keys = Object.keys(v).filter(k => v[k] !== null && v[k] !== undefined);
	if (keys.length !== 1) return null;
	const op = keys[0]!.toLowerCase();
	if ((op !== 'and' && op !== 'or') || !isStringList(v[keys[0]!])) return null;
	return { operator: op, values: v[keys[0]!] as string[] };
};

/**
 * The operator of a tag rule written in capitals ("AND", "Or"), else ''. The server matches the operator as written, so
 * such a rule matches no device; servers from 0.41 refuse it on save (pohcee/procy#112).
 */
export const tagOperatorInCapitals = (v: unknown): string => {
	if (!isObject(v)) return '';
	const keys = Object.keys(v).filter(k => v[k] !== null && v[k] !== undefined);
	if (keys.length !== 1) return '';
	const op = keys[0]!;
	return op !== op.toLowerCase() && (op.toLowerCase() === 'and' || op.toLowerCase() === 'or') ? op : '';
};

/** A label rule as key → patterns, or null when it isn't one the form can show. */
const parseLabelRule = (v: unknown): [string, string[]][] | null => {
	if (!isObject(v)) return null;
	const entries = Object.entries(v);
	if (!entries.every(([, p]) => isStringList(p))) return null;
	return entries as [string, string[]][];
};

/** Why the form can't show these rules ('' when it can). */
export const unsupportedReason = (params: RawParams | null | undefined): string => {
	for (const [k, v] of presentRules(params)) {
		if (!(RULE_FIELDS as readonly string[]).includes(k)) return t('The rule “{rule}” isn’t one this page knows.', { rule: k });
		if (k === 'tag') {
			const capitals = tagOperatorInCapitals(v);
			if (capitals) return t('The tag rule’s “{operator}” is in capitals, so the group matches no device. Write it in lower case.', { operator: capitals });
			if (!parseTagRule(v)) return t('The tag rule combines “and” and “or”.');
		}
		else if (k === 'label') {
			if (!parseLabelRule(v)) return t('The label rule isn’t a list of patterns per key.');
		}
		else if (!isStringList(v)) return t('The rule “{rule}” isn’t a list of values.', { rule: k });
	}
	return '';
};

/** The form for a group's rules, in the mode that fits them best. */
/** A pattern, not one device: `*` matches any text. */
const hasWildcard = (v: string): boolean => v.includes('*');

export function formFromParams(params: RawParams | null | undefined): RulesForm {
	const form: RulesForm = { mode: 'devices', clientIds: [], tags: [], tagOperator: 'or', rows: [], json: '', jsonReason: '' };
	const present = presentRules(params);
	form.json = JSON.stringify(Object.fromEntries(present), null, 2);
	const reason = unsupportedReason(params);
	if (reason) {
		form.mode = 'json';
		form.jsonReason = reason;
		return form;
	}
	for (const [k, v] of present) {
		if (k === 'tag') {
			const rule = parseTagRule(v)!;
			form.rows.push(newRow('tag', rule.values, '', rule.operator));
		}
		else if (k === 'label') {
			for (const [key, patterns] of parseLabelRule(v)!) form.rows.push(newRow('label', patterns, key));
		}
		else {
			form.rows.push(newRow(k as RuleField, v as string[]));
		}
	}
	const only = present.length === 1 ? present[0]![0] : '';
	if (only === 'client_id' && !form.rows[0]!.values.some(hasWildcard)) {
		form.mode = 'devices';
		form.clientIds = [...form.rows[0]!.values];
	}
	else if (only === 'tag') {
		form.mode = 'tags';
		form.tags = [...form.rows[0]!.values];
		form.tagOperator = form.rows[0]!.operator;
	}
	else if (present.length) {
		form.mode = 'custom';
	}
	return form;
}

/**
 * A tag rule with the form's values, in the shape the original had when the meaning is the same (a plain list stays a
 * plain list, `{"or": [...]}` stays an object), so an untouched tag rule is sent back as it was.
 */
const tagRule = (values: string[], operator: TagOperator, original: unknown): unknown => {
	if (operator === 'and') {
		const key = isObject(original) ? Object.keys(original).find(k => k.toLowerCase() === 'and') : undefined;
		return { [key || 'and']: [...values] };
	}
	if (isObject(original)) {
		const key = Object.keys(original).find(k => k.toLowerCase() === 'or');
		if (key) return { [key]: [...values] };
	}
	return [...values];
};

export class RulesJsonError extends Error {}

/**
 * The rules the form describes. `original` is the group's stored rules: shapes are kept from it where the meaning is
 * unchanged. A JSON form that doesn't parse throws RulesJsonError.
 */
export function paramsFromForm(form: RulesForm, original?: RawParams | null): RawParams {
	switch (form.mode) {
		case 'devices':
			return { client_id: [...form.clientIds] };
		case 'tags':
			return { tag: tagRule(form.tags, form.tagOperator, original?.tag) };
		case 'json': {
			let parsed: unknown;
			try {
				parsed = JSON.parse(form.json.trim() || '{}');
			}
			catch (e) {
				throw new RulesJsonError(t('The rules aren’t valid JSON: {error}', { error: (e as Error).message }));
			}
			if (!isObject(parsed)) throw new RulesJsonError(t('The rules must be a JSON object, e.g. {example}.', { example: '{"tag": ["ci"]}' }));
			return parsed;
		}
		case 'custom': {
			const out: RawParams = {};
			for (const row of form.rows) {
				if (row.field === 'label') {
					if (!row.key.trim()) continue;
					const labels = (out.label ?? {}) as Record<string, string[]>;
					labels[row.key] = [...row.values];
					out.label = labels;
				}
				else if (row.field === 'tag') {
					out.tag = tagRule(row.values, row.operator, original?.tag);
				}
				else {
					out[row.field] = [...row.values];
				}
			}
			return out;
		}
	}
}

/** What keeps the rules from being saved as they are ('' when nothing does). */
export const formProblem = (form: RulesForm): string => {
	if (form.mode === 'json') {
		try {
			paramsFromForm(form);
		}
		catch (e) {
			return (e as Error).message;
		}
		return '';
	}
	// The server refuses a tag rule without tags.
	if (form.mode === 'tags') return form.tags.length ? '' : t('Add at least one tag.');
	if (form.mode !== 'custom') return '';
	if (form.rows.some(r => r.field === 'tag' && !r.values.length)) return t('Add at least one tag to the tag rule, or remove it.');
	if (form.rows.some(r => r.field === 'label' && !r.key.trim())) return t('Enter the label key of each label rule.');
	const seen = new Set<string>();
	for (const r of form.rows) {
		const id = r.field === 'label' ? `label:${r.key.trim()}` : r.field;
		if (seen.has(id)) return r.field === 'label'
			? t('The label “{key}” has two rules: combine them.', { key: r.key.trim() })
			: t('{rule} has two rules: combine them.', { rule: RULE_LABELS[r.field] });
		seen.add(id);
	}
	return '';
};

/** Same rules, whatever the order of keys (absent and `null` rules count as the same). */
export const sameParams = (a: RawParams | null | undefined, b: RawParams | null | undefined): boolean => {
	const canon = (v: unknown): unknown => {
		if (Array.isArray(v)) return v.map(canon);
		if (isObject(v)) {
			return Object.fromEntries(Object.keys(v).filter(k => v[k] !== null && v[k] !== undefined).sort().map(k => [k, canon(v[k])]));
		}
		return v;
	};
	return JSON.stringify(canon(a ?? {})) === JSON.stringify(canon(b ?? {}));
};

/** Moving to another mode: the new mode starts from what the current one holds, where it can. */
export function switchMode(form: RulesForm, mode: RulesMode, original?: RawParams | null): RulesForm {
	if (form.mode === mode) return form;
	const next: RulesForm = { ...form, clientIds: [...form.clientIds], tags: [...form.tags], rows: form.rows.map(r => ({ ...r, values: [...r.values] })), mode };
	let current: RawParams | null;
	try {
		current = paramsFromForm(form, original);
	}
	catch {
		current = null;
	}
	// Leaving JSON for the form: the form starts from the JSON as edited.
	if (form.mode === 'json' && current && !unsupportedReason(current)) {
		const parsed = formFromParams(current);
		return parsed.mode === mode ? parsed : switchMode(parsed, mode, original);
	}
	if (mode === 'custom' && current && form.mode !== 'custom') {
		// The shortcut's rule (device IDs, tags) replaces the row of the same rule; the other rows stay, so going to a
		// shortcut and back never drops a rule.
		const carried = (unsupportedReason(current) ? [] : formFromParams(current).rows).filter(r => r.values.length);
		for (const row of carried) {
			const at = next.rows.findIndex(r => r.field === row.field);
			if (at >= 0) next.rows[at] = { ...row, uid: next.rows[at]!.uid };
			else next.rows.push(row);
		}
		if (!next.rows.length) next.rows = [newRow('tag')];
	}
	if (mode === 'devices' && !next.clientIds.length && isStringList(current?.client_id)) next.clientIds = [...current.client_id];
	if (mode === 'tags' && !next.tags.length && current?.tag) {
		const rule = parseTagRule(current.tag);
		if (rule) {
			next.tags = [...rule.values];
			next.tagOperator = rule.operator;
		}
	}
	if (mode === 'json') {
		next.json = JSON.stringify(current ?? {}, null, 2);
		next.jsonReason = '';
	}
	return next;
}

/** `a or b`, `a, b or c` (values are data, the words are translated). */
const joinWith = (values: string[], word: 'and' | 'or'): string => {
	if (values.length <= 1) return values[0] ?? '';
	const list = values.slice(0, -1).reduce((a, b) => t('{list}, {item}', { list: a, item: b }));
	const last = values.at(-1)!;
	return word === 'and' ? t('{list} and {last}', { list, last }) : t('{list} or {last}', { list, last });
};

export interface RulesSummary {
	text: string;
	/** The group matches no device whatever the devices are (no rules, or an emptied rule). */
	matchesNothing: boolean;
}

/** One rule in words, e.g. "OS family linux*", "Tagged ci or web". */
const ruleInWords = (k: string, v: unknown): { text: string; empty: boolean } => {
	if (k === 'tag') {
		const capitals = tagOperatorInCapitals(v);
		if (capitals) return { text: t('a tag rule with “{operator}” in capitals', { operator: capitals }), empty: true };
		const tags = parseTagRule(v);
		if (!tags) return { text: t('a tag rule (see JSON)'), empty: false };
		if (!tags.values.length) return { text: t('Tagged (no tags)'), empty: tags.operator === 'or' };
		if (tags.operator === 'and' && tags.values.length > 1) return { text: t('Tagged all of {tags}', { tags: tags.values.join(', ') }), empty: false };
		return { text: t('Tagged {tags}', { tags: joinWith(tags.values, 'or') }), empty: false };
	}
	if (k === 'label') {
		const labels = parseLabelRule(v);
		if (!labels) return { text: t('a label rule (see JSON)'), empty: false };
		const parts = labels.map(([key, p]) => (p.length
			? t('Label {key} = {values}', { key, values: joinWith(p, 'or') })
			: t('Label {key} (no values)', { key })));
		return { text: parts.reduce((a, b) => t('{rules} and {rule}', { rules: a, rule: b })), empty: labels.some(([, p]) => !p.length) };
	}
	const label = (RULE_LABELS as Record<string, string>)[k] ?? k;
	if (!isStringList(v)) return { text: t('a rule on {rule} (see JSON)', { rule: label }), empty: false };
	if (!v.length) return { text: t('{rule} (no values)', { rule: label }), empty: true };
	if (k === 'client_id' && v.some(hasWildcard)) return { text: t('Device ID {values}', { values: joinWith(v, 'or') }), empty: false };
	if (k === 'client_id') {
		return { text: v.length === 1 ? t('Device {id}', { id: v[0]! }) : tn('one of {n} chosen device', 'one of {n} chosen devices', v.length), empty: false };
	}
	return { text: t('{rule} {values}', { rule: label, values: joinWith(v, 'or') }), empty: false };
};

/** A group's rules in words, for the list of groups and the editor. */
export function describeRules(params: RawParams | null | undefined): RulesSummary {
	const present = presentRules(params);
	if (!present.length) return { text: t('No rules — matches no device'), matchesNothing: true };
	if (present.length === 1 && present[0]![0] === 'client_id' && isStringList(present[0]![1]) && !present[0]![1].some(hasWildcard)) {
		const n = present[0]![1].length;
		if (!n) return { text: t('No devices chosen — matches no device'), matchesNothing: true };
		return { text: tn('{n} chosen device', '{n} chosen devices', n), matchesNothing: false };
	}
	const parts = present.map(([k, v]) => ruleInWords(k, v));
	const empty = parts.some(p => p.empty);
	let text = parts.map(p => p.text).reduce((a, b) => t('{rules} and {rule}', { rules: a, rule: b }));
	text = text.charAt(0).toUpperCase() + text.slice(1);
	return { text: empty ? t('{rules} — matches no device', { rules: text }) : text, matchesNothing: empty };
}

/**
 * A group that needs approval and matches only on what devices report about themselves (name, hostname, OS, addresses,
 * version, connection state): whoever controls a device can move it in. A group matching on the connection state alone
 * has its own warning (utils/accessRequests.ts connectionStateOnly).
 */
export const reportedFieldsOnly = (params: RawParams | null | undefined): boolean => {
	const present = presentRules(params);
	if (!present.length) return false;
	if (present.every(([k]) => k === 'connection_state')) return false;
	return present.every(([k]) => DEVICE_REPORTED_FIELDS.has(k));
};

export const reportedFieldsOnlyText = (): string => t('This group picks devices only by what they report about themselves (name, hostname, OS, addresses or version), so whoever controls a device can bring it into the group. For a group that needs approval, choose the devices, or match on tags, labels or device credentials, which only people with access set.');

export interface ClientGroupSaveInput {
	id: string;
	description: string;
	allowedUserGroups: string[];
	/** The rules the form describes. */
	params: RawParams;
	/** The group's stored rules (editing). */
	original?: RawParams | null;
}

export interface ClientGroupSavePayload {
	id: string;
	description: string;
	allowed_user_groups: string[];
	params?: RawParams;
}

/**
 * The body of a save. A new group sends its rules. An edit sends `params` only when the rules changed in the form, so
 * the server keeps stored rules the administrator didn't touch exactly as they are.
 */
export function clientGroupSavePayload(input: ClientGroupSaveInput, isEditing: boolean): ClientGroupSavePayload {
	const payload: ClientGroupSavePayload = {
		id: input.id.trim(),
		description: input.description,
		allowed_user_groups: [...input.allowedUserGroups],
	};
	if (!isEditing || !sameParams(input.params, input.original)) payload.params = input.params;
	return payload;
}

/** Who can reach the group's devices, in words: an empty list allows administrators only. */
export const reachText = (allowed: string[] | null | undefined): string => (allowed?.length ? allowed.join(', ') : t('Administrators only'));

/** What suggestions are taken from: a device as the device list has it. */
export interface DeviceValues {
	id: string;
	name?: string;
	hostname?: string;
	os?: string;
	os_family?: string;
	os_kernel?: string;
	os_arch?: string;
	ipv4?: string[] | null;
	ipv6?: string[] | null;
	address?: string;
	version?: string;
	client_auth_id?: string;
	tags?: string[] | null;
	labels?: Record<string, string> | null;
}

/** Distinct values devices have for a rule (for a label rule, of that label key), sorted. */
export function suggestionsFor(field: RuleField, devices: DeviceValues[], labelKey = ''): string[] {
	if (field === 'connection_state') return ['connected', 'disconnected'];
	const out = new Set<string>();
	const add = (v: unknown) => {
		if (Array.isArray(v)) v.forEach(add);
		else if (typeof v === 'string' && v) out.add(v);
	};
	for (const d of devices) {
		if (field === 'tag') add(d.tags);
		else if (field === 'label') add(labelKey ? d.labels?.[labelKey] : undefined);
		else if (field === 'client_id') add(d.id);
		else add((d as unknown as Record<string, unknown>)[field]);
	}
	return [...out].sort((a, b) => a.localeCompare(b));
}

/** Label keys the devices have, sorted. */
export const labelKeysOf = (devices: DeviceValues[]): string[] =>
	[...new Set(devices.flatMap(d => Object.keys(d.labels ?? {})))].sort((a, b) => a.localeCompare(b));

/** The device list filtered to a group's devices. */
export const groupDevicesLink = (groupId: string) => ({ path: '/dashboard', query: { group: groupId } });

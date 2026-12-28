/**
 * Shared storage: one storage place per organization (one of its key-based storage locations, or Procy storage in the
 * operator's bucket) that devices copy folders into and people open as a drive with `procy mount shared`. Its settings
 * form, the folder rules of user groups, what changing its place affects, Procy storage usage, open drives and
 * recently deleted files. Pure functions, tested in tests/sharedStorage.test.ts; components/storage/SharedStorage*.vue
 * show them.
 */
import type {
	PlaceChangeImpact, ProcyStorageUsage, SharedAccess, SharedDeletedObject, SharedStorageInput, SharedStorageRule, SharedStorageSession,
	SharedStorageSettings, StorageLocation,
} from '../types';
import { intlLocale, t, tn } from './i18n.ts';
import { defaultCopyPrefix, normalizePrefix, prefixProblem } from './storage.ts';
import { formatStorageBytes } from './usage.ts';

/** The location id copies and device cloud drives use for shared storage: they follow it wherever it lives. */
export const SHARED_LOCATION_ID = 'shared';
/** At most this many folder rules fit in one person's access (Google's limit per downscoped token). */
export const MAX_RULES = 10;
export const SHARED_DOCS_URL = 'https://procy.sh/docs/remote-access/shared-storage/';

/** Storage sizes in decimal units, as Procy storage limits (see formatStorageBytes). */
const sizeOf = (bytes: number | null | undefined): string => formatStorageBytes(bytes);
const dateText = (iso: string): string => {
	const at = new Date(iso);
	return Number.isNaN(at.getTime()) ? iso : new Intl.DateTimeFormat(intlLocale('en-US'), { dateStyle: 'medium' }).format(at);
};

/** Extra fields of an error answer: beside `errors`, in its first error, or in that error's `meta`. */
const errorFields = (err: unknown, code: string): Record<string, unknown> | null => {
	const data = (err as { data?: Record<string, unknown> } | null)?.data;
	if (!data || typeof data !== 'object') return null;
	const first = (Array.isArray(data.errors) ? data.errors[0] : null) as Record<string, unknown> | null;
	if ((first?.code ?? data.code) !== code) return null;
	const meta = (first?.meta && typeof first.meta === 'object' ? first.meta : {}) as Record<string, unknown>;
	return { ...meta, ...first, ...data };
};
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

// ---- Settings ----

export interface SharedForm {
	enabled: boolean;
	name: string;
	place: 'procy' | 'location';
	locationId: string;
	folder: string;
}

/** `procyOffered`: the server has Procy storage, the fallback for organizations without their own bucket. */
export const emptySharedForm = (procyOffered: boolean): SharedForm =>
	({ enabled: false, name: t('Shared storage'), place: procyOffered ? 'procy' : 'location', locationId: '', folder: '' });

/** `fallback`: the place to offer when none is chosen yet (a server answers place '' before the first save). */
export const sharedFormOf = (s: SharedStorageSettings, fallback: SharedForm['place'] = 'location'): SharedForm => ({
	enabled: s.enabled,
	name: s.name,
	place: s.place === 'procy' || s.place === 'location' ? s.place : fallback,
	locationId: s.location_id ?? '',
	folder: s.folder ?? '',
});

/** The locations shared storage can live in: those with a key (a person's computer has no device access). */
/** The locations shared storage may use: with a key, and not add-only (people replace and delete files there). */
export const keyLocations = (locations: StorageLocation[]): StorageLocation[] => locations.filter(l => l.access === 'key' && !l.add_only && l.id !== SHARED_LOCATION_ID);

export type SharedProblems = Partial<Record<'name' | 'location' | 'folder', string>>;

export const sharedProblems = (form: SharedForm, locations: StorageLocation[]): SharedProblems => {
	const problems: SharedProblems = {};
	if (!form.enabled) return problems;
	if (!form.name.trim()) problems.name = t('Enter a name.');
	if (form.place !== 'procy' && form.place !== 'location') problems.location = t('Choose where it lives.');
	if (form.place === 'location') {
		if (!form.locationId) problems.location = t('Choose a storage location.');
		else if (!keyLocations(locations).some(l => l.id === form.locationId)) problems.location = t('Choose a location that uses a service account key.');
		const folder = prefixProblem(form.folder);
		if (folder) problems.folder = folder;
	}
	return problems;
};

/** PUT /shared-storage. */
export const sharedInput = (form: SharedForm, confirm = false): SharedStorageInput => {
	const atLocation = form.place === 'location';
	return {
		enabled: form.enabled,
		name: form.name.trim(),
		place: form.place,
		location_id: atLocation ? form.locationId : '',
		folder: atLocation ? normalizePrefix(form.folder) : '',
		...(confirm ? { confirm: true } : {}),
	};
};

/** The form moves shared storage that is on to another place (asked about first; nothing is moved). */
export const placeChanged = (s: SharedStorageSettings, form: SharedForm): boolean => {
	if (!s.enabled) return false;
	if (s.place !== form.place) return true;
	return form.place === 'location' && (s.location_id !== form.locationId || (s.folder ?? '') !== normalizePrefix(form.folder));
};

/** The 409 confirm_place_change of PUT /shared-storage, or null for another error. */
export const placeChangeImpactOf = (err: unknown): PlaceChangeImpact | null => {
	const f = errorFields(err, 'confirm_place_change');
	if (!f) return null;
	return { copies: num(f.copies), drives: num(f.drives), sessions: num(f.sessions), schedules_procy_deletion: f.schedules_procy_deletion === true };
};

/** What changing the place does, one line each. */
export const placeChangeLines = (impact: PlaceChangeImpact): string[] => {
	const lines = [t('No files are moved: the new place starts empty unless it already holds files.')];
	if (impact.copies) {
		lines.push(`${tn('{n} copy starts again in the new place.', '{n} copies start again in the new place.', impact.copies)} ${t('Mirror and both-ways copies stop and ask before deleting anything.')}`);
	}
	if (impact.drives) lines.push(tn('{n} cloud drive on a device uses the new place from its next access.', '{n} cloud drives on devices use the new place from their next access.', impact.drives));
	if (impact.sessions) lines.push(tn('{n} open drive on a person’s computer stops within 15 minutes and has to be mounted again.', '{n} open drives on people’s computers stop within 15 minutes and have to be mounted again.', impact.sessions));
	if (impact.schedules_procy_deletion) lines.push(t('Files in Procy storage are deleted after 30 days, unless you choose Procy storage again before then.'));
	return lines;
};

// ---- Rules ----

export const accessText = (access: SharedAccess | 'none'): string =>
	({ read: t('Read only'), write: t('Read and write'), none: t('No access') })[access];

/** Why each rule can't be saved, by its index. */
export const ruleProblems = (rules: SharedStorageRule[]): Record<number, string> => {
	const problems: Record<number, string> = {};
	const seen = new Set<string>();
	rules.forEach((rule, i) => {
		const folder = normalizePrefix(rule.folder);
		if (!rule.group) problems[i] = t('Choose a user group.');
		else if (prefixProblem(rule.folder)) problems[i] = prefixProblem(rule.folder)!;
		else if (seen.has(`${rule.group}|${folder}`)) problems[i] = t('{group} has a rule for this folder already.', { group: rule.group });
		seen.add(`${rule.group}|${folder}`);
	});
	return problems;
};

/** Rules that can be saved but give nobody access yet: their group isn't a user group (yet), by index. */
export const ruleWarnings = (rules: SharedStorageRule[], groups: string[]): Record<number, string> => {
	const warnings: Record<number, string> = {};
	rules.forEach((rule, i) => {
		if (rule.group && !groups.includes(rule.group)) warnings[i] = t('There is no user group {group} yet: the rule applies once there is.', { group: rule.group });
	});
	return warnings;
};

/** PUT /shared-storage/rules: folders as stored ('' or ending in '/'). */
export const rulesInput = (rules: SharedStorageRule[]): SharedStorageRule[] =>
	rules.map(r => ({ ...(r.id ? { id: r.id } : {}), group: r.group, folder: normalizePrefix(r.folder), access: r.access }));

/** The 422 too_many_rules of PUT /shared-storage/rules, naming the user; null for another error. */
export const tooManyRulesText = (err: unknown): string | null => {
	const f = errorFields(err, 'too_many_rules');
	if (!f) return null;
	return t('{user} would get {count} folder rules from their groups; at most 10 fit. Merge rules or give a wider folder.', {
		user: typeof f.user === 'string' ? f.user : '?', count: num(f.count),
	});
};

// ---- Procy storage ----

export interface ProcyUsageView {
	text: string;
	/** Percent of the limit, at most 100. */
	share: number;
	tone: 'ok' | 'warn' | 'danger';
	full: string | null;
	deletion: string | null;
}

export const procyUsageView = (p: ProcyStorageUsage): ProcyUsageView => {
	const share = p.limit_bytes > 0 ? Math.min(100, Math.round((p.bytes / p.limit_bytes) * 100)) : 0;
	return {
		text: p.limit_bytes > 0 ? t('{used} of {max}', { used: sizeOf(p.bytes), max: sizeOf(p.limit_bytes) }) : sizeOf(p.bytes),
		share,
		tone: p.full || share >= 100 ? 'danger' : share >= 80 ? 'warn' : 'ok',
		full: p.full ? t('Full: drives and copies can read and delete files, but not write new ones, until files are deleted or the limit is raised.') : null,
		deletion: p.delete_after
			? t('Its files are deleted on {date}, unless shared storage is turned on in Procy storage again before then.', { date: dateText(p.delete_after) })
			: null,
	};
};

// ---- Shared storage as a location of copies and device drives ----

/** Shared storage as a storage location (id `shared`), or null when it is off. Procy storage has no bucket to show. */
export const sharedLocation = (s: SharedStorageSettings | null | undefined, locations: StorageLocation[]): StorageLocation | null => {
	if (!s?.enabled) return null;
	const name = s.name || t('Shared storage');
	const at = s.place === 'location' ? locations.find(l => l.id === s.location_id) : undefined;
	return { id: SHARED_LOCATION_ID, name, kind: 'gcs', bucket: at?.bucket ?? '', prefix: at ? `${at.prefix}${s.folder ?? ''}` : '', access: 'key' };
};

/** The locations with shared storage first (once). */
export const withSharedLocation = (locations: StorageLocation[], s: SharedStorageSettings | null | undefined): StorageLocation[] => {
	const others = locations.filter(l => l.id !== SHARED_LOCATION_ID);
	const shared = sharedLocation(s, others);
	return shared ? [shared, ...others] : others;
};

/**
 * Where a device's copy goes in shared storage by default: in the device's own folder, a folder named after what it
 * copies (so that two copies of one device don't share a folder).
 */
export const defaultSharedCopyPrefix = (deviceName: string, path = ''): string => `devices/${defaultCopyPrefix(deviceName, path)}`;

// ---- Open drives and deleted files ----

export interface SessionRow {
	id: string;
	user: string;
	where: string;
	access: string;
	/** Not heard from for 30 minutes: still listed, so that an administrator can disconnect it. */
	stale: boolean;
	session: SharedStorageSession;
}

export const sessionRows = (sessions: SharedStorageSession[]): SessionRow[] =>
	[...sessions]
		.sort((a, b) => (a.username ?? '').localeCompare(b.username ?? '', undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
		.map(s => ({ id: s.id, user: s.username ?? '', where: [s.computer, s.mount].filter(Boolean).join(' · '), access: accessText(s.read_only ? 'read' : 'write'), stale: s.stale === true, session: s }));

export interface DeletedRow {
	key: string;
	name: string;
	size: string;
	deleted: string;
	until: string;
	object: SharedDeletedObject;
}

const DAY = 86_400_000;

export const deletedRows = (objects: SharedDeletedObject[], now: Date = new Date()): DeletedRow[] =>
	[...objects]
		.sort((a, b) => b.deleted_at.localeCompare(a.deleted_at) || a.name.localeCompare(b.name))
		.map((o) => {
			const left = (new Date(o.hard_delete_at).getTime() - now.getTime()) / DAY;
			return {
				key: `${o.name}#${o.generation}`,
				name: o.name,
				size: sizeOf(o.size),
				deleted: dateText(o.deleted_at),
				until: left < 1 ? t('Can be restored until today') : tn('Can be restored for {n} more day', 'Can be restored for {n} more days', Math.ceil(left)),
				object: o,
			};
		});

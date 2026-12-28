/**
 * Backups (capability `backups`): a site makes backups into a folder of a device; when a schedule says so, Procy copies
 * the newest one (a "set") to an add-only storage location, keeps one per week (or the latest few), and emails the
 * administrators when backups stop arriving. The JSON of /api/v1/backups… read leniently, the form's defaults and checks,
 * what a state is called, and the gcloud commands of a location that uses Procy's account. Pure functions, tested in
 * tests/backups.test.ts; pages/backups/ and components/backups/ show them.
 */
import type {
	Backup, BackupInput, BackupRun, BackupSchedule, BackupSet, BackupSetState, BackupState, SchedulePayload, StorageLocation,
} from '../types';
import { ago } from './ago.ts';
import { browserZone, cronZone, describeCron, withZone } from './cronText.ts';
import { intlLocale, t, tn } from './i18n.ts';
import { SHARED_LOCATION_ID } from './sharedStorage.ts';
import { DEFAULT_SKIP, type StateView, normalizePrefix, parseDeviceFolder, prefixProblem, skipPatterns } from './storage.ts';
import { formatStorageBytes } from './usage.ts';

/** The first Procy client that takes backups. */
export const FIRST_BACKUP_CLIENT = '0.50.0';
export const BACKUPS_PAGE = '/backups';

/** A backup's page; a query, as the server serves only the generated pages (no /backups/<id>). */
export const backupPage = (id: string): string => `${BACKUPS_PAGE}/view?id=${encodeURIComponent(id)}`;

/** The server's limits and defaults: one per week, up to 4. */
export const DEFAULT_KEEP_WEEKLY = 4;
export const DEFAULT_KEEP_LATEST = 0;
export const DEFAULT_ALERT_AFTER_H = 192;
export const DEFAULT_SETTLE_S = 600;
export const DEFAULT_PATTERN = '*';
export const MAX_PATTERN_PARTS = 4;
const MAX_KEEP_LATEST = 100;
const MAX_KEEP_WEEKLY = 52;
const MAX_ALERT_H = 8760;

const sizeOf = (bytes: number | null | undefined): string => formatStorageBytes(bytes);
const count = (n: number): string => new Intl.NumberFormat(intlLocale('en-US')).format(n);

// ---- Reading the API ----

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const time = (v: unknown): string | null => (typeof v === 'string' && v && !v.startsWith('0001-') ? v : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const STATES: readonly BackupState[] = ['ok', 'running', 'waiting_device', 'late', 'error', 'smaller', 'paused', 'never_ran', 'unsupported'];
const SET_STATES: readonly BackupSetState[] = ['complete', 'smaller', 'deleting', 'deleted'];

export const parseBackupSet = (raw: unknown): BackupSet | null => {
	const o = obj(raw);
	if (!o || !str(o.name)) return null;
	const state = SET_STATES.includes(o.state as BackupSetState) ? o.state as BackupSetState : 'complete';
	const kept = o.kept_as === 'latest' || o.kept_as === 'weekly' ? o.kept_as : '';
	return {
		name: str(o.name), made_at: time(o.made_at), completed_at: time(o.completed_at), files: num(o.files), bytes: num(o.bytes),
		state, kept_as: kept, accepted: o.accepted === true, deleted_at: time(o.deleted_at), message: str(o.message),
	};
};

export const parseBackupRun = (raw: unknown): BackupRun | null => {
	const o = obj(raw);
	if (!o) return null;
	return {
		id: str(o.id) || undefined, requested_at: time(o.requested_at), requested_by: str(o.requested_by),
		started_at: time(o.started_at ?? o.started), finished_at: time(o.finished_at ?? o.finished), state: str(o.state),
		set_name: str(o.set ?? o.set_name) || undefined, made_at: time(o.made_at), files: num(o.files), bytes: num(o.bytes),
		message: str(o.message ?? o.error) || undefined, schedule_id: str(o.schedule_id) || undefined,
	};
};

const parseSchedule = (raw: unknown): BackupSchedule | null => {
	const o = obj(raw);
	return o && str(o.id) ? { id: str(o.id), name: str(o.name), schedule: str(o.schedule ?? o.cron) } : null;
};

/** A backup as the server answers it; fields it leaves out get their defaults. */
export const parseBackup = (raw: unknown): Backup | null => {
	const o = obj(raw);
	if (!o || !str(o.id)) return null;
	const state = STATES.includes(o.state as BackupState) ? o.state as BackupState : 'never_ran';
	return {
		id: str(o.id),
		name: str(o.name),
		client_id: str(o.client_id),
		client_name: str(o.client_name),
		location_id: str(o.location_id),
		location_name: str(o.location_name),
		prefix: str(o.prefix),
		source_path: str(o.source_path),
		pattern: str(o.pattern) || DEFAULT_PATTERN,
		settle_s: num(o.settle_s, DEFAULT_SETTLE_S),
		rate_kbps: num(o.rate_kbps),
		skip: list(o.skip).map(str).filter(Boolean),
		keep_latest: num(o.keep_latest, DEFAULT_KEEP_LATEST),
		keep_weekly: num(o.keep_weekly, DEFAULT_KEEP_WEEKLY),
		alert_after_h: num(o.alert_after_h, DEFAULT_ALERT_AFTER_H),
		paused: o.paused === true,
		state,
		message: str(o.message ?? o.error),
		last_set: parseBackupSet(o.last_set),
		kept_count: num(obj(o.kept)?.sets),
		kept_bytes: num(obj(o.kept)?.bytes),
		run_requested_at: time(o.run_requested_at),
		late_since: time(o.late_since),
		supported: o.supported !== false,
		connected: o.connected === true,
		schedules: list(o.schedules).map(parseSchedule).filter((s): s is BackupSchedule => !!s),
		last_run: parseBackupRun(o.last_run),
		profile_id: str(o.profile_id),
		profile_name: str(o.profile_name),
		created_at: time(o.created_at),
		created_by: str(o.created_by),
	};
};

export const parseBackups = (raw: unknown): Backup[] => list(raw).map(parseBackup).filter((b): b is Backup => !!b);
export const parseBackupSets = (raw: unknown): BackupSet[] => list(raw).map(parseBackupSet).filter((s): s is BackupSet => !!s);
export const parseBackupRuns = (raw: unknown): BackupRun[] => list(raw).map(parseBackupRun).filter((r): r is BackupRun => !!r);

// ---- Locations ----

/** Backups go only to add-only locations of the organization's own buckets, not to shared storage. */
export const backupLocations = (locations: StorageLocation[]): StorageLocation[] =>
	locations.filter(l => l.add_only === true && l.id !== SHARED_LOCATION_ID);

/** What Procy's account needs on a bucket: its files (Procy lists them and deletes old sets), and reading its labels. */
export const procyAccessCommands = (bucket: string, account: string): string[] => [
	`gcloud storage buckets add-iam-policy-binding gs://${bucket} --member=serviceAccount:${account} --role=roles/storage.objectAdmin`,
	`gcloud storage buckets add-iam-policy-binding gs://${bucket} --member=serviceAccount:${account} --role=roles/storage.legacyBucketReader`,
];

/** The label that says the bucket belongs to this organization, so that no other one can name it. */
export const bucketLabelCommand = (bucket: string, organizationId: string): string =>
	`gcloud storage buckets update gs://${bucket} --update-labels=procy-organization=${organizationId}`;

// ---- What is kept ----

/** The most sets kept at once: the newest set counts for both rules. */
export const mostKept = (keepWeekly: number, keepLatest: number): number => {
	const w = Math.max(0, keepWeekly);
	const l = Math.max(0, keepLatest);
	return w && l ? w + l - 1 : w + l;
};

/** What a choice of "what to keep" means, sentence by sentence. */
export const keepLines = (keepWeekly: number, keepLatest: number): string[] => {
	const lines: string[] = [];
	if (keepWeekly > 0) {
		lines.push(tn('Keeps the newest backup of this week.', 'Keeps the newest backup of each of the last {n} weeks, this week included.', keepWeekly));
		lines.push(t('Copied more often than once a week, the newer backup replaces that week’s older one once it has arrived completely.'));
	}
	if (keepLatest > 0) {
		lines.push(keepWeekly > 0
			? tn('Also keeps the latest backup, whatever its week.', 'Also keeps the latest {n} backups, whatever their week.', keepLatest)
			: tn('Keeps the latest backup.', 'Keeps the latest {n} backups.', keepLatest));
	}
	const most = mostKept(keepWeekly, keepLatest);
	if (most > 0) lines.push(tn('At most {n} backup is kept; older ones are deleted from the bucket.', 'At most {n} backups are kept; older ones are deleted from the bucket.', most));
	return lines;
};

/** "keeps one per week, up to 4", "keeps the latest 6 backups" */
export const keepSummary = (keepWeekly: number, keepLatest: number): string => {
	if (keepWeekly > 0 && keepLatest > 0) return t('keeps one per week, up to {weekly}, and the latest {latest}', { weekly: keepWeekly, latest: keepLatest });
	if (keepWeekly > 0) return tn('keeps the backup of this week', 'keeps one per week, up to {n}', keepWeekly);
	return tn('keeps the latest backup', 'keeps the latest {n} backups', keepLatest);
};

// ---- States ----

/**
 * How a backup is doing: the chip's word, its colour, and a sentence. `usualBytes`: the size of the set before the
 * newest, when known (the backup's page has its sets).
 */
export const backupState = (b: Backup, now: Date = new Date(), usualBytes = 0): StateView => {
	const device = b.client_name || b.client_id;
	const view = (label: string, tone: StateView['tone'], detail = '', active = false): StateView => ({ label, tone, active, detail, held: false, note: '' });
	const since = b.last_set?.completed_at ? ago(b.last_set.completed_at, now) : '';
	switch (b.state) {
		case 'ok': return view(t('Up to date'), 'ok', since ? t('The last backup arrived {age}.', { age: since }) : '');
		case 'running': return view(t('Running'), 'sky', t('Looking for the newest backup and uploading it.'), true);
		case 'waiting_device': return view(t('Waiting for the device'), 'muted', t('The run starts when {device} is online.', { device }));
		case 'late': return view(t('Late'), 'danger', since
			? t('No complete backup since {age}. Is the device still making backups in the folder?', { age: since })
			: t('No complete backup arrived in time. Is the device making backups in the folder?'));
		case 'error': return view(t('Error'), 'danger', b.message || b.last_run?.message || t('The last run failed.'));
		case 'smaller': return view(t('Smaller than usual'), 'warn', b.last_set && usualBytes
			? t('The newest backup has {size}, less than half of the largest one kept since the last accepted one ({usual}). Nothing is deleted until someone accepts it.', { size: sizeOf(b.last_set.bytes), usual: sizeOf(usualBytes) })
			: t('The newest backup is less than half the size of the largest one kept since the last accepted one. Nothing is deleted until someone accepts it.'));
		case 'paused': return view(t('Paused'), 'muted', t('Paused: Run now and schedules wait until it is resumed, and no alerts are sent.'));
		case 'unsupported': return view(t('Needs a client update'), 'warn', t('Update the Procy client on {device} to {version} or newer.', { device, version: FIRST_BACKUP_CLIENT }));
		default: return view(t('Never ran'), 'muted', b.schedules.length ? t('No backup has arrived yet.') : t('No schedule runs it yet. Add one, or use Run now.'));
	}
};

/** The age of the last complete set: "3 h ago", or "never". */
export const lastBackupText = (b: Pick<Backup, 'last_set'>, now: Date = new Date()): string =>
	(b.last_set?.completed_at ? ago(b.last_set.completed_at, now) : t('never'));

/** When it runs: its schedule in words ("At 03:00, only on Sunday"), "2 schedules", or "No schedule". */
export const whenText = (b: Pick<Backup, 'paused' | 'schedules'>): string => {
	if (!b.schedules.length) return t('No schedule');
	if (b.schedules.length > 1) return tn('{n} schedule', '{n} schedules', b.schedules.length);
	const s = b.schedules[0]!;
	return s.schedule ? scheduleText(s) : s.name;
};

/**
 * What a new set is compared with, as the server does: the largest set still kept since the last accepted one (all
 * kept sets when none was), leaving out the newest. `sets` newest first by completed_at, as the server sends them.
 */
export const usualBytesOf = (sets: BackupSet[]): number => {
	const done = sets.filter(s => s.completed_at);
	let largest = 0;
	for (const s of done.slice(1)) {
		if (s.state === 'complete' || s.state === 'smaller') largest = Math.max(largest, s.bytes);
		if (s.accepted) break;
	}
	return largest;
};

/**
 * The schedules of the backups, with their cron expressions from GET /schedules: a schedule says which backup it runs
 * in backup_id (the backup's own answer names them without the expression).
 */
export const withScheduleTimes = (backups: Backup[], schedules: { id: string; name: string; schedule: string; type?: string; backup_id?: string; details?: { backup_id?: string } | null }[]): Backup[] => {
	const cron = new Map(schedules.map(s => [s.id, s.schedule]));
	return backups.map((b) => {
		const named = b.schedules.map(s => ({ ...s, schedule: s.schedule || cron.get(s.id) || '' }));
		const extra = schedules.filter(s => s.type === 'backup' && (s.backup_id ?? s.details?.backup_id) === b.id && !named.some(n => n.id === s.id))
			.map(s => ({ id: s.id, name: s.name, schedule: s.schedule }));
		return { ...b, schedules: [...named, ...extra] };
	});
};

export const setStateText = (s: BackupSet): string => {
	if (s.state === 'deleted') return t('Deleted');
	if (s.state === 'deleting') return t('Being deleted');
	if (s.state === 'smaller') return t('Smaller than usual');
	if (s.kept_as === 'weekly') return t('Kept for its week');
	if (s.kept_as === 'latest') return t('Kept as one of the latest');
	return t('Complete');
};

export const setTone = (s: BackupSet): StateView['tone'] => {
	if (s.state === 'deleted' || s.state === 'deleting') return 'muted';
	if (s.state === 'smaller') return 'warn';
	return s.kept_as ? 'ok' : 'muted';
};

export const runStateText = (r: BackupRun): string => {
	switch (r.state) {
		case 'requested': return t('Waiting to start');
		case 'running': return t('Running');
		case 'verifying': return t('Checking the bucket');
		case 'succeeded': case 'uploaded': return t('Backed up');
		case 'nothing_new': return t('Nothing new');
		case 'failed': case 'error': return t('Failed');
		default: return r.state || '—';
	}
};

export const runTone = (r: BackupRun): StateView['tone'] => {
	if (r.state === 'running' || r.state === 'verifying') return 'sky';
	if (r.state === 'requested') return 'muted';
	if (r.state === 'failed' || r.state === 'error') return 'danger';
	if (r.state === 'nothing_new') return 'muted';
	return 'ok';
};

/** "45 s", "12 min", "2 h 5 min" */
export const durationText = (seconds: number): string => {
	if (seconds < 60) return t('{n} s', { n: Math.round(seconds) });
	if (seconds < 3600) return t('{n} min', { n: Math.round(seconds / 60) });
	const h = Math.floor(seconds / 3600);
	const m = Math.round((seconds % 3600) / 60);
	return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h });
};

/** What a run did: "nightly_2026-12-28 · 1,204 files · 3.2 GB · 12 min" */
export const runDetail = (r: BackupRun): string => {
	const parts: string[] = [];
	if (r.set_name) parts.push(r.set_name);
	if (r.files) parts.push(tn('{n} file', '{n} files', r.files, { n: count(r.files) }));
	if (r.bytes) parts.push(sizeOf(r.bytes));
	if (r.started_at && r.finished_at) {
		const s = (Date.parse(r.finished_at) - Date.parse(r.started_at)) / 1000;
		if (Number.isFinite(s) && s >= 0) parts.push(durationText(s));
	}
	return parts.join(' · ');
};

/** Sorted for the list: those that need someone first, then by name. */
const URGENCY: Record<BackupState, number> = { late: 0, error: 1, smaller: 2, unsupported: 3, never_ran: 4, waiting_device: 5, running: 6, paused: 7, ok: 8 };
export const sortBackups = (backups: Backup[]): Backup[] => [...backups].sort((a, b) =>
	URGENCY[a.state] - URGENCY[b.state] || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

/** Backups that need someone. */
export const needsAttention = (b: Pick<Backup, 'state'>): boolean => ['late', 'error', 'smaller', 'unsupported'].includes(b.state);

// ---- Pattern ----

/** A pattern as sent: '/' between parts, none at the ends; '*' when empty. */
export const normalizePattern = (typed: string): string => {
	const parts = typed.trim().replaceAll('\\', '/').split('/').map(p => p.trim()).filter(Boolean);
	return parts.length ? parts.join('/') : DEFAULT_PATTERN;
};

export const patternProblem = (typed: string): string | null => {
	const pattern = normalizePattern(typed);
	const parts = pattern.split('/');
	if (parts.length > MAX_PATTERN_PARTS) return t('At most {n} folder levels.', { n: MAX_PATTERN_PARTS });
	if (parts.some(p => p === '.' || p === '..')) return t('A part can’t be . or ..');
	if (pattern.length > 256) return t('The pattern is too long.');
	// Unbalanced brackets make a pattern that never matches.
	if (parts.some(p => (p.match(/\[/g)?.length ?? 0) !== (p.match(/\]/g)?.length ?? 0))) return t('A [ needs its ].');
	return null;
};

/** Where the sets are, as an example: D:\Backups\*\nightly_* */
export const patternExample = (folder: string, pattern: string, windows: boolean): string => {
	const sep = windows ? '\\' : '/';
	const base = folder.trim().replace(/[\\/]+$/, '') || (windows ? 'D:\\Backups' : '/srv/backups');
	return `${base}${sep}${normalizePattern(pattern).split('/').join(sep)}`;
};

// ---- When ----

/** `days`: at one time on the chosen weekdays (one of them: weekly). */
export type WhenKind = 'days' | 'daily' | 'cron' | 'none';

export interface WhenForm {
	kind: WhenKind;
	/** HH:MM */
	time: string;
	/** 0 (Sunday) – 6, sorted. */
	weekdays: number[];
	/** The expression for `cron`, without the time zone. */
	cron: string;
	/** The IANA time zone the time is in; null: the server's (a schedule saved without one). */
	zone: string | null;
}

/** Weekly on Sunday night in the person's own time zone, as what is kept by default: one per week. */
export const whenDefaults = (zone: string | null = browserZone()): WhenForm => ({ kind: 'days', time: '03:00', weekdays: [0], cron: '0 3 * * 0', zone });

const dayList = (dow: string): number[] | null => {
	const days = new Set<number>();
	for (const part of dow.split(',')) {
		const range = /^([0-7])(?:-([0-7]))?$/.exec(part);
		if (!range) return null;
		const from = Number(range[1]);
		const to = range[2] === undefined ? from : Number(range[2]);
		if (to < from) return null;
		for (let d = from; d <= to; d++) days.add(d % 7);
	}
	return [...days].sort((a, b) => a - b);
};

/**
 * The form for a schedule: daily or on weekdays when it is one of those, else the expression. Its time zone stays as
 * it is: none means the server's.
 */
export const whenFormOf = (schedule: string): WhenForm => {
	const { zone, expr } = cronZone(schedule);
	const fields = expr.split(/\s+/);
	const base = { ...whenDefaults(zone), cron: expr };
	if (fields.length !== 5) return { ...base, kind: 'cron' };
	const [m, h, dom, mon, dow] = fields as [string, string, string, string, string];
	if (!/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(h) || Number(m) > 59 || Number(h) > 23 || dom !== '*' || mon !== '*') return { ...base, kind: 'cron' };
	const time = `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
	if (dow === '*') return { ...base, kind: 'daily', time };
	const days = dayList(dow);
	if (!days) return { ...base, kind: 'cron' };
	return days.length === 7 ? { ...base, kind: 'daily', time } : { ...base, kind: 'days', time, weekdays: days };
};

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

const cronBareOf = (w: WhenForm): string => {
	if (w.kind === 'none') return '';
	if (w.kind === 'cron') return w.cron.trim().replace(/\s+/g, ' ');
	const match = TIME.exec(w.time);
	if (!match) return '';
	const m = String(Number(match[2]));
	const h = String(Number(match[1]));
	const days = [...new Set(w.weekdays)].sort((a, b) => a - b);
	if (w.kind === 'daily' || days.length === 7) return `${m} ${h} * * *`;
	return `${m} ${h} * * ${days.join(',')}`;
};

/** The schedule of the form, with its time zone in front ("CRON_TZ=America/Chicago 30 4 * * 2,4,6"); '' for none. */
export const cronOf = (w: WhenForm): string => {
	const bare = cronBareOf(w);
	if (!bare) return '';
	// A zone typed into the expression wins.
	return cronZone(bare).zone ? bare : withZone(bare, w.zone);
};

export const whenProblem = (w: WhenForm): string | null => {
	if (w.kind === 'none') return null;
	if (w.kind === 'cron') return describeCron(cronOf(w)) ? null : t('Enter a cron expression such as {example}.', { example: '0 3 * * 1,3,5' });
	if (!TIME.test(w.time)) return t('Enter a time such as 03:00.');
	if (w.kind === 'days' && !w.weekdays.length) return t('Choose at least one day.');
	return null;
};

/** The longest gap between two runs of a cron expression in hours, for the usual forms; null when it can't be told. */
export const longestGapH = (cron: string): number | null => {
	// The zone moves every run alike (daylight saving aside, an hour at most).
	const fields = cronZone(cron).expr.split(/\s+/);
	if (fields.length !== 5) return null;
	const [m, h, dom, mon, dow] = fields as [string, string, string, string, string];
	if (mon !== '*' || !/^\d{1,2}$/.test(m)) return null;
	const hours = h === '*' ? null : h.split(',').map(Number);
	if (hours && hours.some(x => !Number.isInteger(x) || x > 23)) return null;
	const cycle = (values: number[], length: number): number => {
		const sorted = [...new Set(values)].sort((a, b) => a - b);
		return Math.max(...sorted.map((x, i) => ((sorted[(i + 1) % sorted.length]! - x + length) % length) || length));
	};
	if (dom === '*' && dow === '*') return hours ? cycle(hours, 24) : 1;
	if (!hours) return null;
	// Several hours on chosen days: the longest is the gap between the days, less what the hours take of it.
	const dayGapH = (days: number[]) => cycle(days, 7) * 24 - (Math.max(...hours) - Math.min(...hours));
	if (dom === '*') {
		const days = dayList(dow);
		return days ? dayGapH(days) : null;
	}
	if (/^\d{1,2}$/.test(dom) && dow === '*') return 31 * 24;
	return null;
};

/** The alert the form suggests: the schedule's longest gap and a day. Weekly: 192 h; Monday, Wednesday, Friday: 96 h. */
export const suggestedAlertH = (cron: string): number | null => {
	const gap = longestGapH(cron);
	return gap === null ? null : Math.min(MAX_ALERT_H, gap + 24);
};

/** The names of the days, Sunday first, in the language of the page. */
export const weekdayNames = (style: 'long' | 'short' = 'long'): string[] => {
	const format = new Intl.DateTimeFormat(intlLocale('en-US'), { weekday: style, timeZone: 'UTC' });
	// 2026-01-04 is a Sunday.
	return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2026, 0, 4 + i, 12))));
};

/** The schedule that runs a backup, or a device profile's backup entry on all its devices. */
export const backupSchedulePayload = (name: string, cron: string, target: { backupId: string } | { profileBackupId: string }): SchedulePayload => ({
	name,
	schedule: cron,
	type: 'backup',
	// Fields of the schedule itself, like library_entry_id.
	...('backupId' in target ? { backup_id: target.backupId } : { profile_backup_id: target.profileBackupId }),
	// Not used for backups; left out, as an empty list next to nothing else is refused by some servers.
	client_ids: undefined as unknown as string[],
	group_ids: undefined as unknown as string[],
	is_sudo: false,
	timeout_sec: 0,
	execute_concurrently: true,
	overlaps: false,
});

// ---- The form ----

export interface BackupForm {
	name: string;
	clientId: string;
	folder: string;
	pattern: string;
	locationId: string;
	/** '' for the default. */
	prefix: string;
	keepWeekly: string;
	keepLatest: string;
	alert: boolean;
	alertAfterH: string;
	/** Minutes. */
	settleMin: string;
	/** Mbit/s; '' for no limit. */
	speed: string;
	skip: string;
	when: WhenForm;
}

export const backupDefaults = (clientId = '', locationId = ''): BackupForm => ({
	name: '',
	clientId,
	folder: '',
	pattern: DEFAULT_PATTERN,
	locationId,
	prefix: '',
	keepWeekly: String(DEFAULT_KEEP_WEEKLY),
	keepLatest: String(DEFAULT_KEEP_LATEST),
	alert: true,
	alertAfterH: String(DEFAULT_ALERT_AFTER_H),
	settleMin: String(DEFAULT_SETTLE_S / 60),
	speed: '',
	skip: DEFAULT_SKIP.join('\n'),
	when: whenDefaults(),
});

const trimNumber = (n: number) => String(Number(n.toFixed(2)));

/** `cron`: the schedule's when this backup has exactly one; else the form says none. */
export const backupFormOf = (b: BackupInput, cron: string | null): BackupForm => ({
	name: b.name,
	clientId: b.client_id,
	folder: b.source_path,
	pattern: b.pattern || DEFAULT_PATTERN,
	locationId: b.location_id,
	prefix: b.prefix ?? '',
	keepWeekly: String(b.keep_weekly),
	keepLatest: String(b.keep_latest),
	alert: b.alert_after_h > 0,
	alertAfterH: String(b.alert_after_h > 0 ? b.alert_after_h : DEFAULT_ALERT_AFTER_H),
	settleMin: trimNumber(b.settle_s / 60),
	speed: b.rate_kbps ? trimNumber(b.rate_kbps / 1000) : '',
	skip: (b.skip ?? []).join('\n'),
	when: cron ? whenFormOf(cron) : { ...whenDefaults(), kind: 'none' },
});

export type BackupProblems = Partial<Record<'name' | 'device' | 'folder' | 'pattern' | 'location' | 'prefix' | 'keepWeekly' | 'keepLatest' | 'keep' | 'alert' | 'settle' | 'speed' | 'skip' | 'when', string>>;

const int = (text: string): number => (/^\s*\d+\s*$/.test(text) ? Number(text) : Number.NaN);
const decimal = (text: string): number => (text.trim() ? Number(text.trim().replace(',', '.')) : Number.NaN);
const isWindowsPath = (typed: string) => /^[a-z]:/i.test(typed.trim());

/** `windows`: the device is a Windows one; null for a device profile (folders of either, no device to choose). */
export const backupProblems = (form: BackupForm, windows: boolean | null): BackupProblems => {
	const problems: BackupProblems = {};
	if (!form.name.trim()) problems.name = t('Enter a name.');
	else if (form.name.trim().length > 100) problems.name = t('At most 100 characters.');
	if (windows !== null && !form.clientId) problems.device = t('Choose a device.');
	const folder = parseDeviceFolder(form.folder, windows ?? isWindowsPath(form.folder));
	if ('problem' in folder) {
		problems.folder = windows === null
			? t('Enter a folder such as D:\\Backups or /srv/backups.')
			: windows ? t('Enter a folder such as D:\\Backups.') : t('Enter a folder such as /srv/backups.');
	}
	const pattern = patternProblem(form.pattern);
	if (pattern) problems.pattern = pattern;
	if (!form.locationId) problems.location = t('Choose a storage location.');
	const prefix = prefixProblem(form.prefix);
	if (prefix) problems.prefix = prefix;
	const weekly = int(form.keepWeekly);
	const latest = int(form.keepLatest);
	if (!(weekly >= 0 && weekly <= MAX_KEEP_WEEKLY)) problems.keepWeekly = t('Enter 0 to {max}.', { max: MAX_KEEP_WEEKLY });
	if (!(latest >= 0 && latest <= MAX_KEEP_LATEST)) problems.keepLatest = t('Enter 0 to {max}.', { max: MAX_KEEP_LATEST });
	if (weekly === 0 && latest === 0) problems.keep = t('Keep at least one backup: one per week, or a number of the latest.');
	if (form.alert) {
		const h = int(form.alertAfterH);
		if (!(h >= 1 && h <= MAX_ALERT_H)) problems.alert = t('Enter 1 to {max} hours.', { max: MAX_ALERT_H });
	}
	const settle = decimal(form.settleMin);
	if (!(settle >= 1 && settle <= 1440)) problems.settle = t('Enter 1 to 1440 minutes.');
	if (form.speed.trim()) {
		const speed = decimal(form.speed);
		if (!Number.isFinite(speed) || speed < 0.1 || speed > 10_000) problems.speed = t('Enter a speed from 0.1 to 10000 Mbit/s, or leave it empty.');
	}
	const skip = skipPatterns(form.skip);
	if (skip.length > 100) problems.skip = t('At most 100 patterns.');
	else if (skip.some(p => p.length > 200)) problems.skip = t('A pattern can have at most 200 characters.');
	const when = whenProblem(form.when);
	if (when) problems.when = when;
	return problems;
};

/** What is sent; check backupProblems first. */
export const backupInput = (form: BackupForm, windows: boolean | null): BackupInput => {
	const folder = parseDeviceFolder(form.folder, windows ?? isWindowsPath(form.folder));
	const speed = decimal(form.speed);
	return {
		name: form.name.trim(),
		client_id: form.clientId,
		location_id: form.locationId,
		prefix: normalizePrefix(form.prefix),
		source_path: 'path' in folder ? folder.path : form.folder.trim(),
		pattern: normalizePattern(form.pattern),
		settle_s: Math.round(decimal(form.settleMin) * 60),
		rate_kbps: form.speed.trim() && Number.isFinite(speed) ? Math.round(speed * 1000) : 0,
		skip: skipPatterns(form.skip),
		keep_weekly: int(form.keepWeekly),
		keep_latest: int(form.keepLatest),
		alert_after_h: form.alert ? int(form.alertAfterH) : 0,
	};
};

/** The default folder in the location, as the server makes it: <device>/<name>/. */
export const defaultBackupPrefix = (deviceName: string, name: string): string => {
	const slug = (s: string) => s.replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '-').replace(/^[.-]+|[.-]+$/g, '');
	const device = slug(deviceName);
	const own = slug(name);
	return device && own ? `${device}/${own}/` : '';
};

/** "At 03:00, only on Monday, Wednesday, and Friday" for a schedule. */
export const scheduleText = (s: Pick<BackupSchedule, 'schedule'>): string => describeCron(s.schedule) ?? s.schedule;

/** The schedules a 409 backup_scheduled names (`schedules: [{id, name}]` next to the errors); [] for other errors. */
export const schedulesInError = (err: unknown): { id: string; name: string }[] => {
	const list = (err as { data?: { schedules?: unknown } } | null)?.data?.schedules;
	if (!Array.isArray(list)) return [];
	return list.flatMap((x) => {
		const o = x as { id?: unknown; name?: unknown } | null;
		const id = typeof o?.id === 'string' ? o.id : '';
		return id ? [{ id, name: typeof o?.name === 'string' && o.name ? o.name : id }] : [];
	});
};

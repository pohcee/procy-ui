/**
 * Cloud storage: storage locations (a Google Cloud Storage bucket and how devices reach it), copies of a device's
 * folders or shared drives to a location, and cloud drives on devices. The forms' defaults and checks, what a state is
 * called and how it looks, and the rows of the Tunnels page. Pure functions, tested in tests/storage.test.ts;
 * components/storage/ shows them.
 */
import type {
	Credential, Drive, StorageAccess, StorageCheck, StorageItemStatus, StorageConflicts, StorageCopy, StorageCopyInput, StorageDeletions, StorageDeviceInfo, StorageDirection, StorageDrive,
	StorageDriveInput, StorageLocation, StorageLocationInput, StorageUse, SharedStorageSession,
} from '../types';
import { apiErrorMessage } from './apiError.ts';
import { apiErrorCode } from './billing.ts';
import type { CloudLineState } from './connectionMap.ts';
import { compareVersions } from './deviceList.ts';
import { savedShares } from './drives.ts';
import { intlLocale, language, t, tc, tn } from './i18n.ts';
import { formatStorageBytes } from './usage.ts';

/** The first Procy client with cloud storage. */
export const FIRST_STORAGE_CLIENT = '0.44.0';
export const STORAGE_DOCS_URL = 'https://procy.sh/docs/remote-access/cloud-storage/';
/** The organization's storage locations. */
export const LOCATIONS_PAGE = '/cloud-storage';

/** The Cloud storage tab of a device. */
export const storageTab = (deviceId: string): string => `/dashboard/${encodeURIComponent(deviceId)}?tab=storage`;

/** Storage sizes in decimal units, as Procy storage limits (see formatStorageBytes). */
const sizeOf = (bytes: number | null | undefined): string => formatStorageBytes(bytes);

// ---- Storage locations ----

export interface LocationForm {
	name: string;
	bucket: string;
	prefix: string;
	access: StorageAccess;
	/** The JSON key file, pasted or read from a file. Empty when editing keeps the stored one. */
	key: string;
	/** Devices can only add files (and read them), never replace or delete one. */
	addOnly: boolean;
}

export const emptyLocationForm = (addOnly = false): LocationForm => ({ name: '', bucket: '', prefix: '', access: 'key', key: '', addOnly });

export const locationFormOf = (location: StorageLocation): LocationForm =>
	({ name: location.name, bucket: location.bucket, prefix: location.prefix, access: location.access, key: '', addOnly: location.add_only === true });

/** A folder in a bucket as stored: no leading slash, '/' between folders and at the end; '' for the whole bucket. */
export const normalizePrefix = (typed: string): string => {
	const folders = typed.trim().replaceAll('\\', '/').split('/').map(f => f.trim()).filter(Boolean);
	return folders.length ? `${folders.join('/')}/` : '';
};

/** Why a folder in a bucket can't be used; null if it can. */
export const prefixProblem = (typed: string): string | null => {
	const prefix = normalizePrefix(typed);
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(prefix) || prefix.split('/').some(f => f === '.' || f === '..')) {
		return t('A folder name can’t be . or .. or have control characters.');
	}
	if (new TextEncoder().encode(prefix).length > 512) return t('The folder is too long.');
	return null;
};

/** Google's rules for bucket names. */
export const bucketProblem = (typed: string): string | null => {
	const bucket = typed.trim();
	if (!bucket) return t('Enter the bucket’s name.');
	const rule = t('A bucket name has 3–63 lowercase letters, digits, dashes, underscores or dots, and starts and ends with a letter or digit.');
	if (bucket.startsWith('gs://')) return t('Enter only the name, without gs://.');
	if (!/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/.test(bucket)) return rule;
	const parts = bucket.split('.');
	if (bucket.length > 222 || parts.some(p => p.length > 63 || !p) || (parts.length === 1 && bucket.length > 63) || bucket.length < 3) return rule;
	if (/^\d+\.\d+\.\d+\.\d+$/.test(bucket)) return rule;
	if (bucket.startsWith('goog') || /g[o0][o0]gle/.test(bucket)) return t('Google doesn’t allow bucket names that start with goog or contain google.');
	return null;
};

/** What a pasted key file says: the service account, or why it isn't one. */
export const parseKey = (text: string): { email: string; project: string } | { problem: string } => {
	let key: unknown;
	try {
		key = JSON.parse(text);
	}
	catch {
		return { problem: t('This isn’t a JSON key file.') };
	}
	const k = (key && typeof key === 'object' ? key : {}) as Record<string, unknown>;
	if (k.type !== 'service_account' || typeof k.client_email !== 'string' || typeof k.private_key !== 'string') {
		return { problem: t('This isn’t a service account key. Create one in the Google Cloud console under IAM → Service accounts → Keys.') };
	}
	return { email: k.client_email, project: typeof k.project_id === 'string' ? k.project_id : '' };
};

export type LocationProblems = Partial<Record<'name' | 'bucket' | 'prefix' | 'key', string>>;

/** `hasKey`: the location being edited has a stored key already. */
export const locationProblems = (form: LocationForm, hasKey = false): LocationProblems => {
	const problems: LocationProblems = {};
	if (!form.name.trim()) problems.name = t('Enter a name.');
	else if (form.name.trim().length > 100) problems.name = t('At most 100 characters.');
	const bucket = bucketProblem(form.bucket);
	if (bucket) problems.bucket = bucket;
	const prefix = prefixProblem(form.prefix);
	if (prefix) problems.prefix = prefix;
	if (form.access === 'key') {
		if (form.key.trim()) {
			const key = parseKey(form.key);
			if ('problem' in key) problems.key = key.problem;
		}
		else if (!hasKey) problems.key = t('Paste the key, or choose its file.');
	}
	return problems;
};

export const locationInput = (form: LocationForm): StorageLocationInput => ({
	name: form.name.trim(),
	bucket: form.bucket.trim(),
	prefix: normalizePrefix(form.prefix),
	access: form.access,
	...(form.access === 'key' && form.key.trim() ? { key: form.key.trim() } : {}),
	// The server can't limit a device's own access.
	add_only: form.access !== 'device' && form.addOnly,
});

/** gs://bucket/folder/, the way Google writes it. */
export const bucketPath = (location: Pick<StorageLocation, 'bucket' | 'prefix'>, folder = ''): string =>
	`gs://${location.bucket}/${location.prefix ?? ''}${normalizePrefix(folder)}`;

/**
 * Where a copy or drive goes, for the forms: gs://bucket/folder/, or the location's name and folder when its bucket
 * isn't shown (shared storage in Procy storage).
 */
export const placePath = (location: StorageLocation, folder = ''): string =>
	(location.bucket ? bucketPath(location, folder) : locationText(location, normalizePrefix(folder)));

/**
 * What uses each location. Administrators get `used_by` with the locations (every device); everyone else only sees
 * the copies and drives of the devices they can see, so those are counted.
 */
export const locationUses = (
	locations: Pick<StorageLocation, 'id' | 'used_by'>[],
	copies: Pick<StorageCopy, 'id' | 'client_id' | 'client_name' | 'location_id'>[],
	drives: Pick<StorageDrive, 'id' | 'client_id' | 'client_name' | 'location_id'>[],
): Map<string, StorageUse[]> => new Map(locations.map(l => [l.id, l.used_by ?? [
	...copies.filter(c => c.location_id === l.id).map(c => ({ kind: 'copy' as const, id: c.id, client_id: c.client_id, client_name: c.client_name })),
	...drives.filter(d => d.location_id === l.id).map(d => ({ kind: 'drive' as const, id: d.id, client_id: d.client_id, client_name: d.client_name })),
]]));

/** The result of Check access, line by line. `ok` false: something the copies need doesn't work. */
export const checkLines = (check: Pick<StorageCheck, 'read' | 'write' | 'delete' | 'soft_delete_days' | 'add_only' | 'device_delete' | 'marked'>): { ok: boolean; lines: { ok: boolean | null; text: string }[] } => {
	if (check.marked === false) {
		return { ok: false, lines: [{ ok: false, text: t('The bucket doesn’t have this organization’s label yet, so Procy didn’t use it.') }] };
	}
	const lines = [
		...(check.marked ? [{ ok: true, text: t('The bucket has this organization’s label') }] : []),
		{ ok: check.read, text: check.read ? t('Can list and read files') : t('Can’t list or read files') },
		{ ok: check.write, text: check.write ? t('Can write files') : t('Can’t write files: only Download copies and read-only drives will work') },
		check.add_only
			? { ok: check.delete, text: check.delete ? t('Procy can delete old backups') : t('Procy can’t delete files: old backups will stay') }
			: { ok: check.delete, text: check.delete ? t('Can delete files') : t('Can’t delete files: deletions and renames will fail') },
		...(check.add_only
			? [check.device_delete === false
					? { ok: true, text: t('Devices can’t delete files, as it should be') }
					: check.device_delete
						? { ok: false, text: t('Devices could delete files: check that the access isn’t more than Procy needs') }
						: { ok: null, text: t('Couldn’t try whether devices can delete files') }]
			: []),
		check.soft_delete_days === null
			? { ok: null, text: t('Couldn’t read the bucket’s soft-delete policy') }
			: check.soft_delete_days > 0
				? { ok: true, text: tn('Deleted files can be recovered for {n} day', 'Deleted files can be recovered for {n} days', check.soft_delete_days) }
				: { ok: null, text: t('Soft delete is off: deleted files can’t be recovered. Turn it on in the bucket’s settings.') },
	];
	return { ok: check.read && check.write && check.delete && check.device_delete !== true, lines };
};

// ---- What a device can do ----

/**
 * Whether the device can have copies and cloud drives, and if not, why. `info` is what the server knows of the
 * device. A device that never connected may still get them: they start when it connects.
 */
export const deviceSupport = (
	info: StorageDeviceInfo | null | undefined,
	device: { name: string; version?: string | null },
): { copies: boolean; drives: boolean; problem: string; drivesProblem: string } => {
	const { name } = device;
	const blocked = (problem: string) => ({ copies: false, drives: false, problem, drivesProblem: '' });
	if (!info?.supported) {
		if (info?.reason === 'never_connected') {
			const problem = t('{device} hasn’t connected yet. Copies and cloud drives start once it connects with a Procy client {version} or newer.', { device: name, version: FIRST_STORAGE_CLIENT });
			return { copies: true, drives: true, problem, drivesProblem: '' };
		}
		// Not said at its last connect: an older client, or a new one whose configuration turns cloud storage off.
		const version = info?.client_version || device.version;
		if (version && compareVersions(version, FIRST_STORAGE_CLIENT) >= 0) {
			return blocked(t('{device} has cloud storage turned off in its configuration ([storage] enabled = false).', { device: name }));
		}
		return blocked(t('Update the Procy client on {device} to {version} or newer to use cloud storage.', { device: name, version: FIRST_STORAGE_CLIENT }));
	}
	// Before its first report the device's features aren't known.
	const drives = !info.features?.length || info.features.includes('drive');
	return {
		copies: true,
		drives,
		problem: '',
		drivesProblem: drives ? '' : t('Cloud drives need the procy program next to the Procy client on {device}. Install the full Procy client package there.', { device: name }),
	};
};

/** Why the device (or the server) didn't take an item. */
export const refusalText = (status: Pick<StorageItemStatus, 'refused' | 'message'> | null | undefined): string => {
	if (!status) return '';
	const message = status.message?.trim();
	switch (status.refused) {
		case 'config': return t('Not allowed by this device’s configuration');
		case 'disabled': return t('Cloud storage is turned off on this device');
		case 'unsupported': return message ? t('This device can’t do this: {reason}', { reason: message }) : t('This device can’t do this');
		case 'server': return message ? t('Couldn’t be sent to the device: {reason}', { reason: message }) : t('Couldn’t be sent to the device');
		default: return message ? t('The device refused these settings: {reason}', { reason: message }) : t('The device refused these settings');
	}
};

// ---- Copies ----

export const DEFAULT_SKIP = ['~$*', '*.tmp', 'Thumbs.db', 'desktop.ini', '.DS_Store'];
export const DEFAULT_INTERVAL_S = 300;
export const DEFAULT_SAFETY_PCT = 25;
export const INTERVALS_S = [60, 300, 900, 1800, 3600, 3 * 3600, 6 * 3600, 12 * 3600, 86_400];

/** "1 min", "5 min", "1 h", "24 h". */
export const intervalLabel = (seconds: number): string => {
	if (seconds < 3600) return t('{n} min', { n: Math.max(1, Math.round(seconds / 60)) });
	const h = Math.floor(seconds / 3600);
	const m = Math.round((seconds % 3600) / 60);
	return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h });
};

export const directionLabel = (direction: StorageDirection): string =>
	({ upload: t('Upload'), download: t('Download'), both: t('Both ways') })[direction];

export const directionHelp = (direction: StorageDirection): string => ({
	upload: t('From the device to the bucket. The bucket gets what the device has.'),
	download: t('From the bucket to the device. The device gets what the bucket has.'),
	both: t('Changes on either side go to the other one, deletions too.'),
})[direction];

export const deletionsLabel = (deletions: StorageDeletions): string =>
	({ keep: t('Keep'), mirror: t('Mirror') })[deletions];

export const deletionsHelp = (deletions: StorageDeletions, direction: StorageDirection): string => {
	if (deletions === 'mirror') {
		return direction === 'download' ? t('A file deleted in the bucket is deleted on the device too.') : t('A file deleted on the device is deleted in the bucket too.');
	}
	return direction === 'download' ? t('A file deleted in the bucket stays on the device.') : t('A file deleted on the device stays in the bucket.');
};

export const conflictsLabel = (conflicts: StorageConflicts): string => ({
	keep_both: t('Keep both'),
	newer: t('Newer wins'),
	device: t('Device wins'),
	bucket: t('Bucket wins'),
})[conflicts];

/** Between the phrases of a summary: Japanese uses its own comma. */
const separator = (): string => (language() === 'ja' ? '、' : ', ');

// Whole phrases, not the label lowercased into a sentence: German keeps its nouns capitalised.
const conflictsSummary = (conflicts: StorageConflicts): string => ({
	keep_both: t('when both changed: keep both'),
	newer: t('when both changed: newer wins'),
	device: t('when both changed: device wins'),
	bucket: t('when both changed: bucket wins'),
})[conflicts];

export const conflictsHelp = (conflicts: StorageConflicts): string => ({
	keep_both: t('The bucket’s version is saved next to the file as “name (conflict, bucket, date).ext”.'),
	newer: t('The version changed last is kept on both sides.'),
	device: t('The device’s version is kept on both sides.'),
	bucket: t('The bucket’s version is kept on both sides.'),
})[conflicts];

/** The copy form, as typed. */
export interface CopyForm {
	sourceKind: 'folder' | 'share';
	folder: string;
	credentialId: number | null;
	/** Inside the shared drive; '' for all of it. */
	shareFolder: string;
	locationId: string;
	prefix: string;
	direction: StorageDirection;
	deletions: StorageDeletions;
	conflicts: StorageConflicts;
	intervalS: number;
	window: boolean;
	windowFrom: string;
	windowTo: string;
	/** Mbit/s; '' for no limit. */
	speed: string;
	/** One pattern per line. */
	skip: string;
	safety: boolean;
	safetyPct: string;
}

export const copyDefaults = (locationId = ''): CopyForm => ({
	sourceKind: 'folder',
	folder: '',
	credentialId: null,
	shareFolder: '',
	locationId,
	prefix: '',
	direction: 'upload',
	deletions: 'keep',
	conflicts: 'keep_both',
	intervalS: DEFAULT_INTERVAL_S,
	window: false,
	windowFrom: '20:00',
	windowTo: '06:00',
	speed: '',
	skip: DEFAULT_SKIP.join('\n'),
	safety: true,
	safetyPct: String(DEFAULT_SAFETY_PCT),
});

export const copyFormOf = (copy: StorageCopyInput): CopyForm => ({
	sourceKind: copy.source_kind,
	folder: copy.source_kind === 'folder' ? copy.source_path : '',
	credentialId: copy.credential_id || null,
	shareFolder: copy.source_kind === 'share' ? copy.source_path : '',
	locationId: copy.location_id,
	prefix: copy.prefix,
	direction: copy.direction,
	deletions: copy.deletions || 'keep',
	conflicts: copy.conflicts || 'keep_both',
	intervalS: copy.interval_s,
	window: !!(copy.window_from && copy.window_to),
	windowFrom: copy.window_from || '20:00',
	windowTo: copy.window_to || '06:00',
	speed: copy.rate_kbps ? String(copy.rate_kbps / 1000) : '',
	skip: (copy.skip ?? []).join('\n'),
	safety: copy.max_delete_pct > 0 && copy.max_delete_pct < 100,
	safetyPct: String(copy.max_delete_pct > 0 && copy.max_delete_pct < 100 ? copy.max_delete_pct : DEFAULT_SAFETY_PCT),
});

/** A folder on the device: C:\Data on Windows, /srv/data elsewhere. */
export const parseDeviceFolder = (typed: string, windows: boolean): { path: string } | { problem: string } => {
	const text = typed.trim();
	const example = { problem: windows ? t('Enter a folder such as D:\\Exports.') : t('Enter a folder such as /srv/exports.') };
	// eslint-disable-next-line no-control-regex
	if (!text || /[\u0000-\u001f]/.test(text)) return example;
	if (/^(\/\/|\\\\|smb:)/i.test(text)) return { problem: t('For a shared drive, choose a saved shared drive instead.') };
	// The server refuses '..' (a folder must not lead out of itself).
	if (text.split(/[\\/]+/).includes('..')) return example;
	if (windows) {
		const match = /^([a-z]):(?:[\\/](.*))?$/i.exec(text);
		if (!match || /[<>:"|?*]/.test(match[2] ?? '')) return example;
		const folders = (match[2] ?? '').split(/[\\/]+/).filter(Boolean);
		return { path: `${match[1]!.toUpperCase()}:\\${folders.join('\\')}` };
	}
	if (!text.startsWith('/')) return example;
	return { path: text.replace(/\/{2,}/g, '/').replace(/(?<=.)\/+$/, '') };
};

/** A folder inside a shared drive, with '/' between folders; '' for all of it. */
export const normalizeShareFolder = (typed: string): string =>
	typed.trim().replaceAll('\\', '/').split('/').map(f => f.trim()).filter(Boolean).join('/');

/** A name as a folder name: other characters become dashes. */
export const folderSlug = (text: string): string => text.replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '-').replace(/^[.-]+|[.-]+$/g, '');

/** Where a copy goes in the location by default: <device name>/<last part of the path>/. */
export const defaultCopyPrefix = (deviceName: string, path: string): string => {
	const device = folderSlug(deviceName) || 'device';
	const disk = /^([a-z]):\\?$/i.exec(path.trim());
	const last = disk ? disk[1]!.toLowerCase() : folderSlug(path.split(/[\\/]+/).filter(Boolean).pop() ?? '');
	return `${device}/${last ? `${last}/` : ''}`;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export type CopyProblems = Partial<Record<'folder' | 'share' | 'shareFolder' | 'location' | 'prefix' | 'window' | 'speed' | 'skip' | 'safety', string>>;

export const copyProblems = (form: CopyForm, windows: boolean): CopyProblems => {
	const problems: CopyProblems = {};
	if (form.sourceKind === 'folder') {
		const folder = parseDeviceFolder(form.folder, windows);
		if ('problem' in folder) problems.folder = folder.problem;
	}
	else {
		if (form.credentialId === null) problems.share = t('Choose a saved shared drive.');
		const inside = normalizeShareFolder(form.shareFolder);
		if (inside.split('/').some(f => f === '.' || f === '..')) problems.shareFolder = t('A folder name can’t be . or ..');
	}
	if (!form.locationId) problems.location = t('Choose a storage location.');
	const prefix = prefixProblem(form.prefix);
	if (prefix) problems.prefix = prefix;
	if (form.window) {
		if (!TIME.test(form.windowFrom) || !TIME.test(form.windowTo)) problems.window = t('Enter times such as 20:00 and 06:00.');
		else if (form.windowFrom === form.windowTo) problems.window = t('The window can’t start and end at the same time.');
	}
	if (form.speed.trim()) {
		const speed = Number(form.speed.trim().replace(',', '.'));
		if (!Number.isFinite(speed) || speed < 0.1 || speed > 10_000) problems.speed = t('Enter a speed from 0.1 to 10000 Mbit/s, or leave it empty.');
	}
	const skip = skipPatterns(form.skip);
	if (skip.length > 100) problems.skip = t('At most 100 patterns.');
	else if (skip.some(p => p.length > 200)) problems.skip = t('A pattern can have at most 200 characters.');
	if (form.safety) {
		const pct = Number(form.safetyPct);
		if (!Number.isInteger(pct) || pct < 1 || pct > 99) problems.safety = t('Enter a percentage from 1 to 99.');
	}
	return problems;
};

export const skipPatterns = (text: string): string[] => [...new Set(text.split(/\r?\n/).map(l => l.trim()).filter(Boolean))];

/** What is sent; check copyProblems first. */
export const copyInput = (form: CopyForm, windows: boolean): StorageCopyInput => {
	const folder = parseDeviceFolder(form.folder, windows);
	const oneWay = form.direction !== 'both';
	const speed = Number(form.speed.trim().replace(',', '.'));
	return {
		location_id: form.locationId,
		prefix: normalizePrefix(form.prefix),
		source_kind: form.sourceKind,
		source_path: form.sourceKind === 'folder' ? ('path' in folder ? folder.path : form.folder.trim()) : normalizeShareFolder(form.shareFolder),
		...(form.sourceKind === 'share' && form.credentialId !== null ? { credential_id: form.credentialId } : {}),
		direction: form.direction,
		...(oneWay ? { deletions: form.deletions } : { conflicts: form.conflicts }),
		interval_s: form.intervalS,
		...(form.window ? { window_from: form.windowFrom, window_to: form.windowTo } : {}),
		rate_kbps: form.speed.trim() && Number.isFinite(speed) ? Math.round(speed * 1000) : 0,
		skip: skipPatterns(form.skip),
		max_delete_pct: form.safety ? Number(form.safetyPct) : 100,
	};
};

// ---- Cloud drives ----

export interface DriveForm {
	locationId: string;
	prefix: string;
	/** Windows: a drive letter or an empty folder. Elsewhere always a folder. `free` (device profiles): the first free letter. */
	mountKind: 'free' | 'letter' | 'folder';
	letter: string;
	folder: string;
	readOnly: boolean;
	allUsers: boolean;
	cacheGiB: string;
	minFreeGiB: string;
	keepDays: string;
	saveAfterS: string;
	freshS: string;
}

const LETTERS = [...'ZYXWVUTSRQPONMLKJIHGFED'];

/** The letters a cloud drive can have: D: to Z:, Z: first. */
export const driveLetters = (): string[] => LETTERS.map(l => `${l}:`);

/** The first letter from Z: down that no other cloud drive of the device has. Others in use there aren't known. */
export const firstFreeLetter = (used: string[]): string => {
	const taken = new Set(used.map(u => /^([a-z]):$/i.exec(u.trim())?.[1]?.toUpperCase()).filter(Boolean));
	return `${LETTERS.find(l => !taken.has(l)) ?? 'Z'}:`;
};

export const driveDefaults = (windows: boolean, used: string[] = [], locationId = ''): DriveForm => ({
	locationId,
	prefix: '',
	mountKind: windows ? 'letter' : 'folder',
	letter: firstFreeLetter(used),
	folder: '',
	readOnly: false,
	allUsers: true,
	cacheGiB: '10',
	minFreeGiB: '1',
	keepDays: '7',
	saveAfterS: '5',
	freshS: '60',
});

const trimNumber = (n: number) => String(Number(n.toFixed(2)));

export const driveFormOf = (drive: StorageDriveInput): DriveForm => {
	const letter = /^[a-z]:$/i.test(drive.mount);
	return {
		locationId: drive.location_id,
		prefix: drive.prefix,
		mountKind: drive.mount ? (letter ? 'letter' : 'folder') : 'free',
		letter: letter ? drive.mount.toUpperCase() : 'Z:',
		folder: letter ? '' : drive.mount,
		readOnly: drive.read_only,
		allUsers: drive.all_users,
		cacheGiB: trimNumber(drive.cache_max_mb / 1024),
		minFreeGiB: trimNumber(drive.cache_min_free_mb / 1024),
		keepDays: trimNumber(drive.cache_age_h / 24),
		saveAfterS: String(drive.save_after_s),
		freshS: String(drive.fresh_s),
	};
};

export type DriveProblems = Partial<Record<'location' | 'prefix' | 'mount' | 'cache' | 'minFree' | 'keep' | 'saveAfter' | 'fresh', string>>;

const number = (text: string): number => Number(text.trim().replace(',', '.'));
const between = (text: string, min: number, max: number, integer = false): boolean => {
	const n = number(text);
	return text.trim() !== '' && Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n));
};

/** The mount point as sent: "Z:" or the folder. */
export const mountOf = (form: DriveForm, windows: boolean): string => {
	if (form.mountKind === 'free') return '';
	if (windows && form.mountKind === 'letter') return form.letter.toUpperCase();
	const folder = parseDeviceFolder(form.folder, windows);
	return 'path' in folder ? folder.path : form.folder.trim();
};

/** `others`: the mount points of the device's other cloud drives. */
export const driveProblems = (form: DriveForm, windows: boolean, others: string[] = []): DriveProblems => {
	const problems: DriveProblems = {};
	if (!form.locationId) problems.location = t('Choose a storage location.');
	const prefix = prefixProblem(form.prefix);
	if (prefix) problems.prefix = prefix;
	if (windows && form.mountKind === 'letter') {
		if (!/^[d-z]:$/i.test(form.letter)) problems.mount = t('Choose a letter from D: to Z:.');
	}
	else if (form.mountKind !== 'free') {
		const folder = parseDeviceFolder(form.folder, windows);
		if ('problem' in folder) problems.mount = folder.problem;
		else if (folder.path === '/' || /^[a-z]:\\$/i.test(folder.path)) problems.mount = t('Choose an empty folder, not a whole disk.');
	}
	const mount = mountOf(form, windows);
	if (!problems.mount && others.some(o => o.toLowerCase() === mount.toLowerCase())) problems.mount = t('Another cloud drive of this device uses {mount}.', { mount });
	if (!between(form.cacheGiB, 1, 10_000)) problems.cache = t('Enter 1 to 10000 GB.');
	if (!between(form.minFreeGiB, 0, 1000)) problems.minFree = t('Enter 0 to 1000 GB.');
	if (!between(form.keepDays, 1, 365, true)) problems.keep = t('Enter 1 to 365 days.');
	if (!between(form.saveAfterS, 1, 3600, true)) problems.saveAfter = t('Enter 1 to 3600 seconds.');
	if (!between(form.freshS, 1, 3600, true)) problems.fresh = t('Enter 1 to 3600 seconds.');
	return problems;
};

export const driveInput = (form: DriveForm, windows: boolean): StorageDriveInput => ({
	location_id: form.locationId,
	prefix: normalizePrefix(form.prefix),
	mount: mountOf(form, windows),
	read_only: form.readOnly,
	all_users: form.allUsers,
	cache_max_mb: Math.round(number(form.cacheGiB) * 1024),
	cache_min_free_mb: Math.round(number(form.minFreeGiB) * 1024),
	cache_age_h: Math.round(number(form.keepDays) * 24),
	save_after_s: Math.round(number(form.saveAfterS)),
	fresh_s: Math.round(number(form.freshS)),
});

// ---- States ----

/** How a state looks: `sky` is cloud storage at work. */
export type StorageTone = 'sky' | 'ok' | 'warn' | 'danger' | 'muted';

export const TONE_CLASSES: Record<StorageTone, string> = {
	sky: 'bg-app-sky-bg text-app-sky',
	ok: 'bg-app-ok-bg text-app-ok',
	warn: 'bg-app-warn-bg text-app-warn',
	danger: 'bg-app-danger-bg text-app-danger',
	muted: 'bg-app-chip text-app-text-2',
};

/** "~2 h", "~15 min", "less than a minute"; '' if it can't be told. */
export const etaText = (pendingBytes: number | null | undefined, bytesPerSec: number | null | undefined): string => {
	if (!pendingBytes || !bytesPerSec || pendingBytes <= 0 || bytesPerSec <= 0) return '';
	const s = pendingBytes / bytesPerSec;
	if (s < 60) return t('less than a minute');
	if (s < 3600) return t('~{n} min', { n: Math.round(s / 60) });
	if (s < 48 * 3600) return t('~{n} h', { n: Math.round(s / 3600) });
	return tn('~{n} day', '~{n} days', Math.round(s / 86_400));
};

/** 12.5 MB/s. */
export const speedText = (bytesPerSec: number): string => t('{size}/s', { size: sizeOf(bytesPerSec) });

const count = (n: number): string => new Intl.NumberFormat(intlLocale('en-US')).format(n);

export interface StateView {
	/** The state in a word or two, for the chip. */
	label: string;
	tone: StorageTone;
	/** Work going on: the map's line moves. */
	active: boolean;
	/** What else is worth knowing: the progress, why it is held, the error. */
	detail: string;
	held: boolean;
	/** The device is offline: what is shown is its last report. */
	note: string;
}

/** Why a copy is held, as a sentence. */
export const heldText = (copy: StorageCopy): string => {
	const status = copy.status?.copy;
	if (status?.held_reason === 'source_missing') return t('The folder to copy from is missing. Was a disk or shared drive disconnected?');
	if (status?.held_reason === 'source_empty') return t('The folder to copy from is empty, but files were copied before. Was a disk or shared drive disconnected?');
	if (status?.held_reason === 'bucket_empty') return t('The folder in the bucket is empty, but files were copied before. Continuing would delete those files on the device.');
	if (status?.held_reason === 'storage_full') return t('Procy storage is full, so this copy waits. It starts again by itself once there is room.');
	if (status?.held_reason === 'new_index') return t('The record of what this copy copied is new or was rebuilt, and this run would delete {n} files or folders. Check that they should go.', { n: count(status.held_deletes ?? 0) });
	const deletes = status?.held_deletes ?? 0;
	const files = (status?.files ?? 0);
	if (deletes && files) {
		return t('This run would delete {n} of {total} files ({pct}%), more than the {limit}% allowed.', {
			n: count(deletes), total: count(files), pct: Math.min(100, Math.round((deletes / files) * 100)), limit: copy.max_delete_pct,
		});
	}
	return t('This run would delete more files than allowed.');
};

/** The device is offline: its last word, and when. */
const staleNote = (item: StorageItemStatus): string =>
	(item.stale ? (item.seen_at ? t('The device is offline; this is its last report, from {time}.', { time: timeText(item.seen_at) }) : t('The device is offline.')) : '');

export const copyState = (copy: StorageCopy): StateView => {
	const item = copy.status;
	const status = item?.copy;
	const view = (label: string, tone: StorageTone, detail = '', active = false, held = false): StateView =>
		({ label, tone, active: active && !item?.stale, detail, held, note: item ? staleNote(item) : '' });
	if (item?.state === 'refused') return view(t('Refused'), 'danger', refusalText(item));
	if (copy.paused) return view(t('Paused'), 'muted', t('Doesn’t run until it is resumed.'));
	if (!item || item.state === 'pending' || !status) return view(t('Waiting for the device'), 'muted', t('The device gets the settings the next time it is online.'));
	switch (status.state) {
		case 'scanning': return view(t('Scanning'), 'sky', t('Comparing the device with the bucket.'), true);
		case 'copying': {
			const files = status.pending_files ?? 0;
			const bytes = status.pending_bytes ?? 0;
			const left = [
				files ? tn('{n} file', '{n} files', files, { n: count(files) }) : '',
				bytes ? t('{size} left', { size: sizeOf(bytes) }) : '',
				etaText(bytes, status.bytes_per_sec),
				status.bytes_per_sec ? speedText(status.bytes_per_sec) : '',
			].filter(Boolean).join(separator());
			return view(t('Copying'), 'sky', left, true);
		}
		case 'up_to_date': return view(t('Up to date'), 'ok', tn('{n} file, {size}', '{n} files, {size}', status.files, { n: count(status.files), size: sizeOf(status.bytes) }));
		case 'held': return view(tc('copy', 'Held'), 'warn', heldText(copy), false, true);
		case 'paused': return view(t('Paused'), 'muted', t('Doesn’t run until it is resumed.'));
		case 'error': return view(t('Error'), 'danger', status.message || t('The last run failed.'));
		case 'refused': return view(t('Refused'), 'danger', status.message || t('The device refused these settings'));
		default: return view(t('Waiting'), 'muted', status.next_run ? t('Next run {time}', { time: timeText(status.next_run) }) : '');
	}
};

export const driveState = (drive: StorageDrive): StateView => {
	const item = drive.status;
	const status = item?.drive;
	const view = (label: string, tone: StorageTone, detail = '', active = false): StateView =>
		({ label, tone, active: active && !item?.stale, detail, held: false, note: item ? staleNote(item) : '' });
	if (item?.state === 'refused') return view(t('Refused'), 'danger', refusalText(item));
	if (!item || item.state === 'pending' || !status) return view(t('Waiting for the device'), 'muted', t('The device gets the settings the next time it is online.'));
	const waiting = status.unsaved_files > 0
		? tn('{n} file waiting to upload ({size})', '{n} files waiting to upload ({size})', status.unsaved_files, { n: count(status.unsaved_files), size: sizeOf(status.unsaved_bytes) })
		: '';
	switch (status.state) {
		case 'mounted': return view(t('Mounted'), status.unsaved_files > 0 ? 'sky' : 'ok', [waiting || t('All saved'), status.message].filter(Boolean).join('. '), status.unsaved_files > 0);
		case 'mounting': return view(t('Mounting'), 'sky', status.message ?? '', true);
		case 'stopping': return view(t('Stopping'), 'sky', waiting || status.message || '', true);
		default: return view(t('Not mounted'), 'danger', status.message || t('The device couldn’t mount the drive.'));
	}
};

/** A time today, else with its day. */
export const timeText = (iso: string | null | undefined, now: Date = new Date()): string => {
	if (!iso) return '';
	const at = new Date(iso);
	if (Number.isNaN(at.getTime())) return '';
	const day = at.toDateString() === now.toDateString() ? {} : { day: 'numeric', month: 'short' } as const;
	return new Intl.DateTimeFormat(intlLocale('en-US'), { ...day, hour: '2-digit', minute: '2-digit' }).format(at);
};

/** The last completed run. */
export const lastRunText = (copy: StorageCopy, now: Date = new Date()): string => {
	const finished = copy.status?.copy?.last_run_finished;
	return finished ? t('Last completed run {time}', { time: timeText(finished, now) }) : t('No completed run yet');
};

/** What a copy does, in a few words: "Upload, mirror deletions, every 5 min". */
export const copySummary = (copy: StorageCopyInput): string => {
	const parts = [directionLabel(copy.direction)];
	if (copy.direction === 'both') parts.push(conflictsSummary(copy.conflicts || 'keep_both'));
	else parts.push(copy.deletions === 'mirror' ? t('deletions mirrored') : t('deletions kept'));
	parts.push(t('every {interval}', { interval: intervalLabel(copy.interval_s) }));
	if (copy.window_from && copy.window_to) parts.push(t('only {from}–{to}', { from: copy.window_from, to: copy.window_to }));
	if (copy.rate_kbps) parts.push(t('at most {speed} Mbit/s', { speed: trimNumber(copy.rate_kbps / 1000) }));
	return parts.join(separator());
};

/**
 * A drive's cache size as its form shows it ("5 GB"): the form's GB are 1024 of the client's MB, so the bytes in
 * decimal would read "5.37 GB" beside a typed 5.
 */
export const cacheMaxText = (cacheMaxMb: number): string => `${trimNumber(cacheMaxMb / 1024)} GB`; // i18n-ignore

export const driveSummary = (drive: StorageDriveInput): string => [
	drive.read_only ? t('Read only') : t('Read and write'),
	t('cache {size}', { size: cacheMaxText(drive.cache_max_mb) }),
	drive.all_users ? t('for all users') : t('for the Procy client’s account'),
].join(separator());

// ---- Tunnels page ----

/** How an item's line on the map looks: moving while at work, dashed red when it needs someone. */
export type { CloudLineState };

const lineOf = (view: StateView): CloudLineState => (view.tone === 'danger' || view.held ? 'error' : view.active ? 'active' : 'idle');

/** One line per device and location: the worst state of the items that join them wins, then work going on. */
export const cloudLinks = (copies: StorageCopy[], drives: StorageDrive[]): { device: string; location: string; state: CloudLineState }[] => {
	const lines = new Map<string, { device: string; location: string; state: CloudLineState }>();
	const rank: Record<CloudLineState, number> = { idle: 0, active: 1, error: 2 };
	const add = (device: string, location: string, state: CloudLineState) => {
		const key = `${device}|${location}`;
		const line = lines.get(key);
		if (!line) lines.set(key, { device, location, state });
		else if (rank[state] > rank[line.state]) line.state = state;
	};
	for (const copy of copies) add(copy.client_id, copy.location_id, lineOf(copyState(copy)));
	for (const drive of drives) add(drive.client_id, drive.location_id, lineOf(driveState(drive)));
	return [...lines.values()];
};

/** A row of the Drives list of the Tunnels page. */
export type StorageListRow
	= | { kind: 'mapped'; key: string; device: string; deviceName: string; drive: Drive }
		| { kind: 'copy'; key: string; device: string; deviceName: string; copy: StorageCopy; source: string; location: StorageLocation | null; state: StateView }
		| { kind: 'cloud_drive'; key: string; device: string; deviceName: string; drive: StorageDrive; location: StorageLocation | null; state: StateView }
		// A person's open shared storage drive: on their own computer (deviceName), not on a device ('').
		| { kind: 'shared'; key: string; device: ''; deviceName: string; name: string; session: SharedStorageSession };

const compare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/**
 * Mapped drives, cloud drives, copies and open shared storage drives, by device (or computer), then mapped drives
 * first. `names`: device names by ID; `sharedName`: the name of shared storage.
 */
export const storageRows = (
	mapped: Drive[],
	copies: StorageCopy[],
	drives: StorageDrive[],
	locations: StorageLocation[],
	names: Record<string, string> = {},
	shareTitles: Record<string, string> = {},
	sessions: SharedStorageSession[] = [],
	sharedName = '',
): StorageListRow[] => {
	const nameOf = (id: string, given?: string) => names[id] || given || id;
	const locationOf = (id: string) => locations.find(l => l.id === id) ?? null;
	const order = { mapped: 0, cloud_drive: 1, copy: 2, shared: 3 };
	const rows: StorageListRow[] = [
		...mapped.map((drive): StorageListRow => ({ kind: 'mapped', key: `mapped/${drive.client_id}/${drive.id}`, device: drive.client_id, deviceName: nameOf(drive.client_id), drive })),
		...drives.map((drive): StorageListRow => ({
			kind: 'cloud_drive', key: `cloud/${drive.client_id}/${drive.id}`, device: drive.client_id, deviceName: nameOf(drive.client_id, drive.client_name), drive, location: locationOf(drive.location_id), state: driveState(drive),
		})),
		...copies.map((copy): StorageListRow => ({
			kind: 'copy', key: `copy/${copy.client_id}/${copy.id}`, device: copy.client_id, deviceName: nameOf(copy.client_id, copy.client_name), copy, source: copySourceText(copy, shareTitleOf(shareTitles, copy)), location: locationOf(copy.location_id), state: copyState(copy),
		})),
		...sessions.map((session): StorageListRow => ({
			kind: 'shared', key: `shared/${session.id}`, device: '', deviceName: session.computer || session.username, name: sharedName || t('Shared storage'), session,
		})),
	];
	return rows.sort((a, b) => compare(a.deviceName, b.deviceName) || order[a.kind] - order[b.kind] || compare(a.key, b.key));
};

/** Where a copy or cloud drive is in its bucket: "Archive · web-01/exports/". */
export const locationText = (location: StorageLocation | null, prefix: string): string => {
	if (!location) return t('Unknown location');
	const path = `${location.prefix}${prefix}`;
	return path ? `${location.name} · ${path}` : location.name;
};

/**
 * The titles of the saved shared drives (\\\\host\\share) the copies of these devices use, by `device/credential`:
 * `credentials` holds each device's saved credentials.
 */
export const shareTitles = (credentials: Record<string, Credential[]>): Record<string, string> => Object.fromEntries(
	Object.entries(credentials).flatMap(([device, list]) => {
		const shares = savedShares(list);
		return [...shares.device, ...shares.network].map(s => [`${device}/${s.credential.id}`, s.title]);
	}),
);

/** A copy's shared drive title from shareTitles(), if it copies one. */
export const shareTitleOf = (titles: Record<string, string>, copy: Pick<StorageCopy, 'client_id' | 'source_kind' | 'credential_id'>): string | undefined =>
	copy.source_kind === 'share' && copy.credential_id ? titles[`${copy.client_id}/${copy.credential_id}`] : undefined;

/** What a copy copies from, as written on the device. */
export const copySourceText = (copy: Pick<StorageCopy, 'source_kind' | 'source_path'>, shareTitle?: string): string => {
	if (copy.source_kind === 'folder') return copy.source_path;
	const inside = copy.source_path ? `\\${copy.source_path.replaceAll('/', '\\')}` : '';
	return `${shareTitle ?? t('Shared drive')}${inside}`;
};

/** The `used_by` kinds of an API error (location_in_use, location_overlap, prefix_overlap). */
export const usedByKinds = (err: unknown): string[] => {
	const list = (err as { data?: { used_by?: unknown } } | null)?.data?.used_by;
	return Array.isArray(list) ? list.map(u => String((u as { kind?: unknown } | null)?.kind ?? '')).filter(Boolean) : [];
};

/** Saving a location: shared storage in the way of add-only gets its own words (the server's title doesn't name it). */
export const locationErrorMessage = (err: unknown): string =>
	(apiErrorCode(err) === 'location_in_use' && usedByKinds(err).includes('shared_storage')
		? t('Shared storage is in this location, so it can’t be add-only: people replace and delete files there.')
		: apiErrorMessage(err));

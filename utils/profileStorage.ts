/**
 * Cloud storage in device profiles (`storage` of /device-profiles; server/deviceprofiles/storage.go): each device of a
 * profile gets a copy or cloud drive of its own for each entry. The forms are those of a device's (utils/storage.ts), with
 * what is different for many devices: `{device}` in the folder of the location, folders of Windows or of another system, and
 * the first free drive letter. Pure helpers, tested in tests/profileStorage.test.ts.
 */
import type { BackupInput, StorageCopyInput, StorageDriveInput, StorageItemStatus } from '../types';
import { listNames } from './doors.ts';
import { t, tn } from './i18n.ts';
import { SHARED_LOCATION_ID } from './sharedStorage.ts';
import {
	copyInput, copyProblems, copyState, driveInput, driveProblems, driveState, folderSlug, normalizePrefix,
	type CopyForm, type CopyProblems, type DriveForm, type DriveProblems, type StateView,
} from './storage.ts';

/** The server's limits. */
export const MAX_PROFILE_COPIES = 20;
export const MAX_PROFILE_DRIVES = 20;
const MAX_PREFIX = 200;

/** In the folder of a location: each device's own folder, its name when the copy or drive is made. */
export const DEVICE_FOLDER = '{device}'; // i18n-ignore

/** A device's copy, of a folder; `id` is made by the server: none for one that wasn't saved yet. */
export type ProfileCopy = StorageCopyInput & { id?: string };
/** A device's cloud drive; `mount` '' is the first free drive letter. */
export type ProfileDrive = StorageDriveInput & { id?: string };
/** A device's backup (capability backups): `{device}` in its prefix; `id` as copies'. */
export type ProfileBackup = Omit<BackupInput, 'client_id'> & { id?: string };
/** `backups` only from a server with backups: left out, it isn't sent back either. */
export interface ProfileStorage { copies: ProfileCopy[]; drives: ProfileDrive[]; backups?: ProfileBackup[] }
export const MAX_PROFILE_BACKUPS = 20;

export const STORAGE_PROBLEMS = ['pending', 'no_location', 'folder_used', 'mount_taken', 'no_letter', 'wrong_system', 'unsupported'] as const;
export type StorageProblem = typeof STORAGE_PROBLEMS[number];

export interface ProfileStorageDevice {
	kind: 'copy' | 'drive';
	itemId: string;
	clientId: string;
	/** The device's copy or drive; '' without one. */
	id: string;
	prefix: string;
	mount: string;
	problem: StorageProblem | '';
	status: StorageItemStatus | null;
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export const emptyStorage = (): ProfileStorage => ({ copies: [], drives: [] });

export const parseProfileStorage = (raw: unknown): ProfileStorage => {
	const o = obj(raw);
	return {
		copies: list(o?.copies).map(obj).filter(c => str(c?.id)).map(c => ({ ...c, source_kind: 'folder', skip: list(c?.skip).map(str) }) as unknown as ProfileCopy),
		drives: list(o?.drives).map(obj).filter(d => str(d?.id)).map(d => ({ ...d, mount: str(d?.mount) }) as unknown as ProfileDrive),
		...(Array.isArray(o?.backups) ? { backups: list(o.backups).map(obj).filter(b => str(b?.id)).map(b => ({ ...b, skip: list(b?.skip).map(str) }) as unknown as ProfileBackup) } : {}),
	};
};

export const parseStorageDevices = (raw: unknown): ProfileStorageDevice[] => list(raw).flatMap((x): ProfileStorageDevice[] => {
	const o = obj(x);
	const itemId = str(o?.item_id);
	const clientId = str(o?.client_id);
	if (!o || !itemId || !clientId || (o.kind !== 'copy' && o.kind !== 'drive')) return [];
	return [{
		kind: o.kind, itemId, clientId, id: str(o.id), prefix: str(o.prefix), mount: str(o.mount),
		problem: (STORAGE_PROBLEMS as readonly unknown[]).includes(o.problem) ? o.problem as StorageProblem : '',
		status: obj(o.status) as StorageItemStatus | null,
	}];
});

/** As the API takes it: every copy is of a folder there. */
export const storageInput = (s: ProfileStorage): { copies: Omit<ProfileCopy, 'source_kind' | 'credential_id'>[]; drives: ProfileDrive[]; backups?: ProfileBackup[] } => ({
	copies: s.copies.map(({ source_kind: _kind, credential_id: _credential, ...copy }) => copy),
	drives: s.drives,
	...(s.backups ? { backups: s.backups } : {}),
});

// ---- Words ----

/** Why a device doesn't have a copy or drive, or not yet the one the profile says. */
export const storageProblemText = (p: StorageProblem): string => {
	switch (p) {
		case 'pending': return t('Being set up');
		case 'no_location': return t('The storage location no longer exists, or shared storage is turned off.');
		case 'folder_used': return t('Another copy or cloud drive uses this folder of the storage location.');
		case 'mount_taken': return t('Another cloud drive of the device has this drive letter or folder.');
		case 'no_letter': return t('No drive letter is free, or this isn’t a Windows device.');
		case 'wrong_system': return t('This folder is for another operating system.');
		case 'unsupported': return t('The Procy client on this device doesn’t take cloud storage: it is too old, or its rport.conf turns cloud storage off.');
	}
};

/** How the device's copy or drive is doing. */
export const storageDeviceState = (d: ProfileStorageDevice, s: ProfileStorage): StateView | null => {
	const of = { id: d.id, client_id: d.clientId, prefix: d.prefix, status: d.status };
	if (d.kind === 'copy') {
		const copy = s.copies.find(c => c.id === d.itemId);
		return copy ? copyState({ ...copy, ...of, paused: false }) : null;
	}
	const drive = s.drives.find(x => x.id === d.itemId);
	return drive ? driveState({ ...drive, ...of, mount: d.mount }) : null;
};

export const mountText = (mount: string): string => mount || t('First free drive letter');

/** What a device's copy or drive is of, in the list of devices. */
export const storageDeviceName = (d: ProfileStorageDevice, s: ProfileStorage): string => (d.kind === 'copy'
	? s.copies.find(c => c.id === d.itemId)?.source_path ?? ''
	: mountText(d.mount || (s.drives.find(x => x.id === d.itemId)?.mount ?? '')));

/** "2 copied folders: D:\Exports and /srv/exports", "1 cloud drive" */
export const storageLines = (s: ProfileStorage): string[] => [
	...(s.copies.length ? [tn('{n} copied folder: {folders}', '{n} copied folders: {folders}', s.copies.length, { folders: listNames(s.copies.map(c => c.source_path)) })] : []),
	...(s.drives.length ? [tn('{n} cloud drive', '{n} cloud drives', s.drives.length)] : []),
	...(s.backups?.length ? [tn('{n} backup: {names}', '{n} backups: {names}', s.backups.length, { names: listNames(s.backups.map(b => b.name)) })] : []),
];

// ---- The forms ----

/** A folder of a Windows device, by how it is written: C:\Data. */
export const isWindowsFolder = (typed: string): boolean => /^[a-z]:/i.test(typed.trim());

/** Where a copy goes by default: each device's own folder, in it one named after what is copied. */
export const defaultProfilePrefix = (locationId: string, path: string): string => {
	const disk = /^([a-z]):\\?$/i.exec(path.trim());
	const last = disk ? disk[1]!.toLowerCase() : folderSlug(path.split(/[\\/]+/).filter(Boolean).pop() ?? '');
	return `${locationId === SHARED_LOCATION_ID ? 'devices/' : ''}${DEVICE_FOLDER}/${last ? `${last}/` : ''}`;
};

const folderProblem = (typed: string): string => {
	const text = typed.trim();
	if (/^(\/\/|\\\\|smb:)/i.test(text)) return t('A device profile can’t copy or mount shared drives. Enter a folder of the device.');
	if (isWindowsFolder(text) || text.startsWith('/')) return '';
	return t('Enter a folder such as D:\\Exports or /srv/exports.');
};

/** `writes`: the devices write there, so each needs a folder of its own. */
const devicePrefixProblem = (typed: string, writes: boolean): string => {
	const prefix = normalizePrefix(typed);
	const own = prefix.split('/').filter(f => f === DEVICE_FOLDER).length;
	if (new TextEncoder().encode(prefix).length > MAX_PREFIX) return t('The folder is too long.');
	if (prefix.split(DEVICE_FOLDER).length - 1 !== own || own > 1) return t('Use {folder} once, as the whole name of a folder.', { folder: DEVICE_FOLDER });
	if (writes && !own) return t('Devices write here, so each needs its own folder. Add {folder} as one of the folders.', { folder: DEVICE_FOLDER });
	return '';
};

export const profileCopyProblems = (form: CopyForm): CopyProblems => {
	const problems = copyProblems(form, isWindowsFolder(form.folder));
	const folder = folderProblem(form.folder);
	if (folder) problems.folder = folder;
	const prefix = problems.prefix || devicePrefixProblem(form.prefix, form.direction !== 'download');
	if (prefix) problems.prefix = prefix;
	return problems;
};

export const profileCopyInput = (form: CopyForm): StorageCopyInput => copyInput(form, isWindowsFolder(form.folder));

const driveOnWindows = (form: DriveForm): boolean => form.mountKind !== 'folder' || isWindowsFolder(form.folder);

/** `others`: the mount points of the profile's other cloud drives. */
export const profileDriveProblems = (form: DriveForm, others: string[] = []): DriveProblems => {
	const problems = driveProblems(form, driveOnWindows(form));
	const folder = form.mountKind === 'folder' ? folderProblem(form.folder) : '';
	if (folder) problems.mount = folder;
	const { mount } = profileDriveInput(form);
	if (!problems.mount && mount && others.some(o => o.toLowerCase() === mount.toLowerCase())) {
		problems.mount = t('Another cloud drive of this profile uses {mount}.', { mount });
	}
	const prefix = problems.prefix || devicePrefixProblem(form.prefix, !form.readOnly);
	if (prefix) problems.prefix = prefix;
	return problems;
};

export const profileDriveInput = (form: DriveForm): StorageDriveInput => driveInput(form, driveOnWindows(form));

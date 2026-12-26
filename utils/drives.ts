/**
 * Drives: what can be mapped from a device, the command that maps it, and what is said about mapped drives.
 * Pure functions, tested in tests/drives.test.ts; components/drives/ shows them.
 */
import type { Credential, Drive } from '../types';
import { accountName } from './credentials.ts';
import { t, tn } from './i18n.ts';
import { HIDDEN_CHARACTERS, isDeviceHost, parseShareAddress, shareSource, shareTitle, type ShareAddress } from './shareAddress.ts';
import { cmdWord, posixWord, powershellWord } from './shellQuote.ts';
import { formatStorageBytes } from './usage.ts';

/** Installs or updates `procy` for Linux, with what it needs. */
export const INSTALL_LINUX = 'curl -fsSL https://procy.sh/install-cli | bash';
/** Installs or updates `procy` and the drive driver on Windows, in PowerShell. */
export const INSTALL_WINDOWS = 'irm https://procy.sh/install-cli.ps1 | iex';

/** What is mapped: a folder of the device (/var/www, C:\Data), or a shared folder there or on its network. */
export type DriveSource = { kind: 'folder'; path: string } | { kind: 'share' } & ShareAddress;

// ---- What can be mapped ----

const windowsFolder = (typed: string): DriveSource | null => {
	const match = /^([a-z]):(?:[\\/](.*))?$/i.exec(typed);
	if (!match || /[<>:"|?*]/.test(match[2] ?? '')) return null;
	const folders = (match[2] ?? '').split(/[\\/]+/).filter(Boolean);
	return { kind: 'folder', path: `${match[1]!.toUpperCase()}:\\${folders.join('\\')}` };
};

/** Reads a folder of the device, or the address of a shared drive. */
export const parseSource = (typed: string, windows: boolean): DriveSource | { problem: string } => {
	const text = typed.trim();
	const example = { problem: windows ? t('Enter a folder such as C:\\Data.') : t('Enter a folder such as /var/www.') };
	if (HIDDEN_CHARACTERS.test(text)) return example;
	if (/^(\/\/|\\\\|smb:)/i.test(text)) {
		const address = parseShareAddress(text);
		return 'problem' in address ? address : { kind: 'share', ...address };
	}
	if (windows) return windowsFolder(text) ?? example;
	return text.startsWith('/') ? { kind: 'folder', path: text.replace(/(?<=.)\/+$/, '') } : example;
};

/** A disk as monitoring names it; null for one without a folder or letter. */
export const sourceOfDisk = (mount: string, windows: boolean): DriveSource | null => {
	// In a container, single files are mounted as well.
	if (/^\\\\|^\/etc\/(hostname|hosts|resolv\.conf)$/.test(mount)) return null;
	const source = parseSource(mount, windows);
	return 'problem' in source ? null : source;
};

export const sourceTitle = (source: DriveSource): string => (source.kind === 'folder' ? source.path : shareTitle(source));

export interface SavedShare {
	credential: Credential;
	source: DriveSource;
	title: string;
	/** Only if the address has several accounts, so that the command has to name one. */
	account?: string;
}

/** The saved shared drives, those of the device itself apart from those on its network. */
export const savedShares = (credentials: Credential[]): { device: SavedShare[]; network: SavedShare[] } => {
	const saved = credentials.filter(c => c.type === 'smb' && c.settings?.share);
	const server = ({ settings }: Credential) => `${isDeviceHost(settings.host) ? '' : settings.host!.toLowerCase()}|${settings.port || ''}`;
	const shares = saved
		.map((credential): SavedShare => {
			const { host, port, share } = credential.settings;
			const source: DriveSource = { kind: 'share', host: isDeviceHost(host) ? '' : host!, ...(port ? { port } : {}), share: share! };
			return {
				credential,
				source,
				title: shareTitle(source),
				...(saved.some(o => server(o) === server(credential) && accountName(o) !== accountName(credential)) ? { account: accountName(credential) } : {}),
			};
		})
		.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
	const own = (s: SavedShare) => isDeviceHost(s.credential.settings.host);
	return { device: shares.filter(own), network: shares.filter(s => !own(s)) };
};

/** Windows opens whole disks (C$) only to the built-in Administrator and domain administrators. */
export const needsWindowsAdmin = (source: DriveSource, windows: boolean): boolean =>
	windows && (source.kind === 'folder' || (isDeviceHost(source.host) && /^[a-z]\$$/i.test(source.share)));

// ---- The command ----

/** The system of the computer that maps the drive. */
export type ComputerSystem = 'windows' | 'linux';

export const systemOfBrowser = (userAgent: string): ComputerSystem => (/windows/i.test(userAgent) ? 'windows' : 'linux');

/** Folders that most home folders have already. */
const HOME_FOLDERS = ['bin', 'desktop', 'documents', 'downloads', 'music', 'pictures', 'public', 'templates', 'videos'];

const nameFrom = (text: string): string => text.replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '-').replace(/^[.-]+|[.-]+$/g, '');

/** The folder in the home folder that a drive is mapped to on Linux. `used`: what is mapped already. */
export const folderName = (device: string, source: DriveSource, used: string[] = []): string => {
	const prefix = nameFrom(device) || 'drive';
	const path = source.kind === 'folder' ? source.path : `${source.share}/${source.path ?? ''}`;
	const disk = /^([a-z]):\\$/i.exec(path);
	const name = nameFrom(disk ? disk[1]!.toLowerCase() : path.split(/[\\/]+/).filter(Boolean).pop() ?? '');
	if (!name) return prefix;
	const taken = HOME_FOLDERS.includes(name.toLowerCase()) || used.some(u => u.replace(/\/+$/, '').endsWith(`/${name}`));
	return disk || taken ? `${prefix}-${name}` : name;
};

/** A drive letter that is probably free: Windows itself and company scripts mostly use others. */
export const driveLetter = (used: string[]): string => {
	const taken = new Set(used.map(u => /^([a-z]):/i.exec(u)?.[1]?.toUpperCase()));
	return `${[...'PQRSTUVWXYZONMLKJIHGFE'].find(l => !taken.has(l)) ?? 'P'}:`;
};

export interface MountOptions {
	device: { id: string; name?: string };
	source: DriveSource;
	system: ComputerSystem;
	/** Signs in with this saved account. */
	account?: string;
	readOnly?: boolean;
	/** The letters and folders this person has in use. */
	used?: string[];
}

/** `shell` is '' if the command works in all shells of the system. */
export interface MountCommand { shell: string; command: string }

/**
 * The command that maps a drive. On Windows there are two if PowerShell and the Command Prompt need different ones.
 * None if a name has a line break or something else that can't be typed.
 */
export const mountCommands = ({ device, source, system, account, readOnly, used = [] }: MountOptions): MountCommand[] => {
	// The first colon ends the name.
	const name = device.name && !device.name.includes(':') ? device.name : device.id;
	let from = `${name}:${source.kind === 'folder' ? source.path : shareSource(source)}`;
	if (HIDDEN_CHARACTERS.test(from + (account ?? ''))) return [];
	// Some Windows programs read \" as a quote.
	if (system === 'windows' && /\s.*\\$/.test(from)) from = from.replace(/(:[a-z]:)\\$/i, '$1/').replace(/\\$/, '\\/');
	const options = [
		...(account ? (account.startsWith('-') ? [`--as=${account}`] : ['--as', account]) : []),
		...(readOnly ? ['--read-only'] : []),
	];
	const write = (word: (text: string) => string | null, to: string): string | null => {
		const words = [word(from), to];
		const extra = options.map(word);
		const all = from.startsWith('-') ? [...extra, '--', ...words] : [...words, ...extra];
		return all.includes(null) ? null : ['procy', 'mount', ...all].join(' ');
	};
	// ~ works only outside of quotes.
	if (system === 'linux') return [{ shell: '', command: write(posixWord, `~/${posixWord(folderName(name, source, used))}`)! }];
	const powershell = write(powershellWord, driveLetter(used));
	const cmd = write(cmdWord, driveLetter(used))!;
	if (powershell === cmd) return [{ shell: '', command: cmd }];
	// i18n-ignore -- a key; MapCommand shows it translated
	return [...(powershell ? [{ shell: 'PowerShell', command: powershell }] : []), { shell: 'Command Prompt', command: cmd }];
};

// ---- Mapped drives ----

/** Sizes of drives and their files in decimal units, as storage elsewhere (see formatStorageBytes). */
export const fileSize = (bytes: number | null | undefined): string => formatStorageBytes(bytes);

export const driveTitle = (drive: Pick<Drive, 'kind' | 'host' | 'port' | 'share' | 'path'>): string => {
	if (drive.kind === 'sftp') {
		const path = drive.path || t('Home folder');
		return isDeviceHost(drive.host) ? path : `${drive.host}${drive.port && drive.port !== 22 ? `:${drive.port}` : ''}:${path}`;
	}
	const disk = isDeviceHost(drive.host) && /^([a-z])\$$/i.exec(drive.share);
	return disk ? `${disk[1]!.toUpperCase()}:\\${drive.path.replaceAll('/', '\\')}` : shareTitle(drive);
};

/** The time today, else the day as well. */
export const sinceText = (startedAt: string, now: Date, locale?: string): string => {
	const start = new Date(startedAt);
	if (Number.isNaN(start.getTime())) return '';
	const day = start.toDateString() === now.toDateString() ? {} : { day: 'numeric', month: 'short' } as const;
	return new Intl.DateTimeFormat(locale, { ...day, hour: '2-digit', minute: '2-digit' }).format(start);
};

export const driveWhere = (drive: Drive, now: Date, locale?: string): string => {
	const since = sinceText(drive.started_at, now, locale);
	const bytes = (drive.bytes_read || 0) + (drive.bytes_written || 0);
	return [
		drive.computer ? t('{user} on {computer}', { user: drive.user, computer: drive.computer }) : drive.user,
		since && t('since {time}', { time: since }),
		bytes ? fileSize(bytes) : t('nothing transferred yet'),
	].filter(Boolean).join(', ');
};

/** The same in a line of the connection map. */
export const mappedBy = (drive: Drive): string => {
	const params = { user: drive.user, folder: drive.mounted_as, computer: drive.computer };
	if (drive.mounted_as) {
		return drive.computer ? t('mapped by {user} as {folder} on {computer}', params) : t('mapped by {user} as {folder}', params);
	}
	return drive.computer ? t('mapped by {user} on {computer}', params) : t('mapped by {user}', params);
};

export const savedState = (drive: Pick<Drive, 'unsaved_files'>): { saved: boolean; text: string } =>
	(drive.unsaved_files > 0 ? { saved: false, text: tn('{n} file not saved yet', '{n} files not saved yet', drive.unsaved_files) } : { saved: true, text: t('All saved') });

/** What disconnecting does to files that weren't sent yet. */
export const unsavedNote = (drive: Pick<Drive, 'unsaved_files' | 'unsaved_bytes' | 'computer'>): string => {
	const { computer } = drive;
	const n = drive.unsaved_files;
	if (!(n > 0)) {
		return computer
			? t('Everything is saved. Anything changed in the meantime stays on {computer} and is sent when the drive is mapped again.', { computer })
			: t('Everything is saved. Anything changed in the meantime stays on that computer and is sent when the drive is mapped again.');
	}
	const size = drive.unsaved_bytes > 0 ? fileSize(drive.unsaved_bytes) : '';
	if (computer) {
		return size
			? tn('{n} file ({size}) isn’t saved yet. It stays on {computer} and is sent when the drive is mapped again.', '{n} files ({size}) aren’t saved yet. They stay on {computer} and are sent when the drive is mapped again.', n, { size, computer })
			: tn('{n} file isn’t saved yet. It stays on {computer} and is sent when the drive is mapped again.', '{n} files aren’t saved yet. They stay on {computer} and are sent when the drive is mapped again.', n, { computer });
	}
	return size
		? tn('{n} file ({size}) isn’t saved yet. It stays on that computer and is sent when the drive is mapped again.', '{n} files ({size}) aren’t saved yet. They stay on that computer and are sent when the drive is mapped again.', n, { size })
		: tn('{n} file isn’t saved yet. It stays on that computer and is sent when the drive is mapped again.', '{n} files aren’t saved yet. They stay on that computer and are sent when the drive is mapped again.', n);
};

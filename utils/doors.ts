/**
 * Tunnels between devices (GET/POST /doors, GET/PUT/DELETE /doors/{id}; "doors" in the API, the config files and this
 * code, never in what people read): a machine on a network connects to an address on the entry
 * device, and the connection reaches one target behind the exit device. The parser of the answers, each status in words
 * with what to do about it, the checks of the form (the server's rules, share/doors/address.go), and the lines and
 * commands each device needs. Pure helpers, tested in tests/doors.test.ts.
 */
import { apiErrorMessage, apiErrorTitle } from './apiError.ts';
import { httpStatusOf } from './apiStatus.ts';
import { apiErrorCode } from './billing.ts';
import { compareVersions } from './deviceList.ts';

/** The only thing Procy claims about the privacy of a tunnel between devices. Always shown with both ends of the path (doorPath). */
export const DOORS_CLAIM = 'Procy servers relay this traffic encrypted and don\'t see its contents.';
export const DOORS_DOCS_URL = 'https://procy.sh/docs/remote-access/tunnels-between-devices/';

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

// ---- A door ----

export const DOOR_STATUSES = [
	'disabled', 'entry_offline', 'exit_offline', 'entry_needs_update', 'exit_needs_update', 'entry_no_key', 'exit_no_key',
	'entry_not_configured', 'exit_not_configured', 'address_in_use', 'error', 'listening',
] as const;
export type DoorStatusCode = typeof DOOR_STATUSES[number];

export interface Door {
	id: string;
	name: string;
	entryId: string;
	/** The device's name, else its ID. */
	entryName: string;
	listen: string;
	sources: string[];
	exitId: string;
	exitName: string;
	target: string;
	enabled: boolean;
	/** '' when the server sends a status this UI doesn't know. */
	status: DoorStatusCode | '';
	statusDetail: string;
	/** As the device reported it; '' when unknown. */
	entryFingerprint: string;
	exitFingerprint: string;
	entryConfig: string;
	exitConfig: string;
	openConnections: number;
	/** Since midnight UTC. */
	today: { connections: number; denied: number; failed: number; bytes: number };
}

/** What the API takes: a whole door, without an ID or a key. */
export interface DoorInput {
	name: string;
	entry_client_id: string;
	listen: string;
	sources: string[];
	exit_client_id: string;
	target: string;
	enabled: boolean;
}

export const parseDoor = (raw: unknown): Door | null => {
	const o = obj(raw);
	const id = str(o?.id);
	if (!o || !id) return null;
	const entryId = str(o.entry_client_id);
	const exitId = str(o.exit_client_id);
	const today = obj(o.today) ?? {};
	return {
		id,
		name: str(o.name) || id,
		entryId,
		entryName: str(o.entry_name) || entryId,
		listen: str(o.listen),
		sources: (Array.isArray(o.sources) ? o.sources : []).map(str).filter(Boolean),
		exitId,
		exitName: str(o.exit_name) || exitId,
		target: str(o.target),
		enabled: o.enabled !== false,
		status: (DOOR_STATUSES as readonly unknown[]).includes(o.status) ? o.status as DoorStatusCode : '',
		statusDetail: str(o.status_detail),
		entryFingerprint: str(o.entry_fingerprint),
		exitFingerprint: str(o.exit_fingerprint),
		entryConfig: str(o.entry_config),
		exitConfig: str(o.exit_config),
		openConnections: num(o.open_connections),
		today: { connections: num(today.connections), denied: num(today.denied), failed: num(today.failed), bytes: num(today.bytes) },
	};
};

/** The doors of GET /doors, or null when the answer isn't a list of doors (an older server may send its web page). */
export const parseDoors = (raw: unknown): Door[] | null => {
	const data = obj(raw)?.data;
	if (!Array.isArray(data)) return null;
	return data.map(parseDoor).filter((d): d is Door => !!d);
};

// ---- Status ----

export type DoorTone = 'ok' | 'neutral' | 'warn' | 'danger';
export interface DoorStatusText {
	label: string;
	tone: DoorTone;
	/** The server's note: which setting, key or address it is about. Also possible for a door that listens. */
	detail: string;
	/** What to do; '' when the door works. */
	todo: string;
}

/** The server's details as a sentence. A detail that starts with a setting's name keeps it as it is written in the config. */
const sentence = (s: string): string => {
	const t = s.trim();
	if (!t) return '';
	const start = /^\w+_\w+/.test(t) ? t : t[0]!.toUpperCase() + t.slice(1);
	return /[.!?]$/.test(start) ? start : `${start}.`;
};

const configStatus = (device: string, other: string, detail: string): DoorStatusText => {
	// a 0.34.0+ client with its lines and [doors] enabled = false: the lines are there, they are turned off
	const off = /\benabled = false\b/.test(detail);
	const missing = !off && /isn't (in|enabled)\b/.test(detail);
	const different = /\bhas\b.*\bthe (?:door|tunnel) has\b|\bbut the key\b|\black the key\b|\bdiffers from\b/.test(detail);
	const key = /^exit_key\b|^entry_keys\b/.test(detail);
	return {
		label: off
			? `Turned off in ${device}’s config`
			: `${missing ? 'Missing' : different ? 'Different' : 'Missing or different'} in ${device}’s config`,
		tone: 'warn',
		detail: sentence(detail),
		todo: off
			? `Remove enabled = false from [doors] in ${device}’s config, or set it to true, then restart the Procy client on it.`
			: key
				? `Print the key on ${other} itself and compare it. If it is the key shown here, put it in ${device}’s config and restart the Procy client on ${device}.`
				: `Add the lines shown here to the config of ${device}, then restart the Procy client on it.`,
	};
};

export const doorStatus = (d: Door): DoorStatusText => {
	const entry = d.entryName;
	const exit = d.exitName;
	const detail = d.statusDetail;
	const offline = (name: string, effect: string): DoorStatusText => ({
		label: `${name} is offline`, tone: 'warn', detail: sentence(detail),
		todo: `${effect} until ${name} is connected to Procy again. Check that the device is on and that its Procy client is running.`,
	});
	const update = (name: string): DoorStatusText => {
		if (/server node .* is still being updated/.test(detail)) {
			return { label: 'Procy is being updated', tone: 'neutral', detail: sentence(detail), todo: 'This ends by itself when the update is done.' };
		}
		return {
			label: `${name} needs an update`, tone: 'warn', detail: sentence(detail),
			todo: `Update the Procy client on ${name} to ${FIRST_DOORS_CLIENT} or newer.`,
		};
	};
	const noKey = (name: string): DoorStatusText => ({
		label: `${name} can’t read its key`, tone: 'danger', detail: sentence(detail),
		todo: `Look in the log of the Procy client on ${name}. The client must be allowed to read its file device.key.`,
	});
	switch (d.status) {
		case 'listening': return { label: 'Listening', tone: 'ok', detail: sentence(detail), todo: '' };
		case 'disabled': return { label: 'Turned off', tone: 'neutral', detail: sentence(detail), todo: 'Nobody can connect until the tunnel is turned on.' };
		case 'entry_offline': return offline(entry, `Nothing listens on ${d.listen}`);
		case 'exit_offline': return offline(exit, 'New connections fail');
		case 'entry_needs_update': return update(entry);
		case 'exit_needs_update': return update(exit);
		case 'entry_no_key': return noKey(entry);
		case 'exit_no_key': return noKey(exit);
		case 'entry_not_configured': return configStatus(entry, exit, detail);
		case 'exit_not_configured': return configStatus(exit, entry, detail);
		case 'address_in_use': return {
			label: 'Address in use', tone: 'danger', detail: sentence(detail),
			todo: `Stop the other program on ${entry}, or give the tunnel another port here and in ${entry}’s config.`,
		};
		case 'error':
			if (/hasn't answered/.test(detail)) {
				return { label: `Waiting for ${entry}`, tone: 'neutral', detail: sentence(detail), todo: 'This usually takes a few seconds.' };
			}
			return {
				label: 'Not working', tone: 'danger', detail: sentence(detail),
				todo: /can't listen/.test(detail)
					? `Check that ${d.listen} is an address of ${entry}. On Linux, a port below 1024 needs an extra setting; the docs show it.`
					: `Look in the log of the Procy client on ${entry}.`,
			};
		default: return { label: 'Unknown status', tone: 'neutral', detail: sentence(detail), todo: 'Reload the page. If this stays, the website may be older than the server.' };
	}
};

// ---- Addresses (the rules of the server's share/doors/address.go) ----

export interface Ip { version: 4 | 6; text: string }

export const parseIp = (value: string): Ip | null => {
	const s = value.trim();
	if (!s.includes(':')) {
		return /^(?:(?:0|[1-9]\d{0,2})\.){3}(?:0|[1-9]\d{0,2})$/.test(s) && s.split('.').every(p => Number(p) <= 255) ? { version: 4, text: s } : null;
	}
	if (!/^[0-9a-f:.]+$/i.test(s)) return null;
	try {
		return { version: 6, text: new URL(`http://[${s}]/`).hostname.slice(1, -1) };
	}
	catch {
		return null;
	}
};

const bare = (host: string): string => host.trim().replace(/^\[(.*)\]$/, '$1');

/** "host:port" in its parts, IPv6 without brackets; null when it isn't one. */
export const splitAddress = (address: string): { host: string; port: string } | null => {
	const m = /^(?:\[([^\]]+)\]|([^:[\]]+)):(\d+)$/.exec(address.trim());
	return m ? { host: m[1] ?? m[2]!, port: m[3]! } : null;
};

export const joinAddress = (host: string, port: string): string => {
	const h = bare(host);
	return `${h.includes(':') ? `[${h}]` : h}:${port.trim()}`;
};

/** An address that never leaves its own device. */
export const isLoopback = (host: string): boolean => {
	const h = bare(host).toLowerCase();
	const ip = parseIp(h);
	return h === 'localhost' || (ip?.version === 4 ? h.startsWith('127.') : ip?.text === '::1');
};

const isUnspecified = (host: string): boolean => ['0.0.0.0', '::'].includes(parseIp(bare(host))?.text ?? '');

/** The addresses of a device that a machine on its network can reach. */
export const suggestedAddresses = (ips: readonly string[] | null | undefined): string[] => {
	const usable = (ips ?? []).map(s => parseIp(s)).filter((ip): ip is Ip => !!ip)
		.filter(ip => !isLoopback(ip.text) && !/^(169\.254\.|fe80:)/.test(ip.text));
	return [...new Set(usable.map(ip => ip.text))];
};

/**
 * The network of the entry's address, as a first guess: /24 for IPv4 and /64 for IPv6, and for a loopback address the
 * device itself. When the entry listens on every address, the network of the device's first one. '' when there is none.
 */
export const networkOf = (host: string, deviceIps?: readonly string[] | null): string => {
	const ip = parseIp(bare(host));
	if (!ip) return '';
	if (isUnspecified(ip.text)) {
		const first = suggestedAddresses(deviceIps).find(a => parseIp(a)?.version === ip.version);
		return first ? networkOf(first) : '';
	}
	if (isLoopback(ip.text)) return ip.version === 4 ? '127.0.0.0/8' : '::1';
	if (ip.version === 4) return `${ip.text.split('.').slice(0, 3).join('.')}.0/24`;
	const [head = '', tail] = ip.text.split('::');
	const left = head ? head.split(':') : [];
	const right = tail ? tail.split(':') : [];
	const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
	return `${parseIp(`${groups.slice(0, 4).join(':')}::`)?.text}/64`;
};

export const splitSources = (text: string): string[] => text.split(/[\s,]+/).filter(Boolean);

/** Why an allowed source can't be used, or ''. */
export const sourceProblem = (source: string): string => {
	const [host = '', bits, ...more] = source.split('/');
	const ip = parseIp(host);
	const most = ip?.version === 4 ? 32 : 128;
	if (!ip || more.length || (bits !== undefined && (!/^\d{1,3}$/.test(bits) || Number(bits) > most))) {
		return `${source} isn’t an address or a range. Write it like 192.0.2.31 or 192.0.2.0/24.`;
	}
	if (bits === undefined) return '';
	// An IPv4 address written as IPv6 counts as IPv4.
	const mapped = ip.version === 6 && ip.text.startsWith('::ffff:') && Number(bits) >= 96;
	const prefix = Number(bits) - (mapped ? 96 : 0);
	if (prefix === 0) return `${source} allows every address. Enter the machines or the network that may connect.`;
	return prefix < (ip.version === 4 || mapped ? 8 : 32) ? `${source} is too wide. The widest range is /8 for IPv4 and /32 for IPv6.` : '';
};

const isHostName = (host: string): boolean => {
	const labels = host.toLowerCase().split('.');
	return host.length <= 253 && labels.every(l => /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/.test(l)) && !/^\d+$/.test(labels.at(-1)!);
};

// ---- The form ----

export interface DoorForm {
	name: string;
	entryId: string;
	listenHost: string;
	listenPort: string;
	/** One per line, or with commas. */
	sources: string;
	exitId: string;
	targetHost: string;
	targetPort: string;
	enabled: boolean;
}
export type DoorFormErrors = Partial<Record<keyof DoorForm, string>>;

export const emptyDoorForm = (): DoorForm => ({
	name: '', entryId: '', listenHost: '', listenPort: '', sources: '', exitId: '', targetHost: '', targetPort: '', enabled: true,
});

const portProblem = (port: string): string => {
	const p = port.trim();
	if (!p) return 'Enter a port.';
	return /^\d{1,5}$/.test(p) && Number(p) >= 1 && Number(p) <= 65535 ? '' : 'Use a number from 1 to 65535.';
};

/** What is wrong with the form, by field. */
export const checkDoorForm = (f: DoorForm): DoorFormErrors => {
	const errors: DoorFormErrors = {};
	const name = f.name.trim();
	if (!name) errors.name = 'Give the tunnel a name.';
	else if ([...name].length > 100) errors.name = 'Use at most 100 characters.';

	if (!f.entryId) errors.entryId = 'Choose the entry device.';
	if (!f.exitId) errors.exitId = 'Choose the exit device.';
	else if (f.exitId === f.entryId) errors.exitId = 'Choose another device. The entry device can’t also be the exit device.';

	const listen = bare(f.listenHost);
	if (!listen) errors.listenHost = 'Enter an address of the entry device.';
	else if (!parseIp(listen)) errors.listenHost = 'Enter one IP address of the entry device, not a name or a range.';

	const target = bare(f.targetHost);
	if (!target) errors.targetHost = 'Enter the address of the service.';
	else if (!parseIp(target) && !isHostName(target)) errors.targetHost = 'Enter one IP address or host name.';

	const listenPort = portProblem(f.listenPort);
	if (listenPort) errors.listenPort = listenPort;
	const targetPort = portProblem(f.targetPort);
	if (targetPort) errors.targetPort = targetPort;

	const sources = splitSources(f.sources);
	const wrong = sources.map(sourceProblem).find(Boolean);
	if (!sources.length) errors.sources = 'Enter at least one address or range that may connect.';
	else if (wrong) errors.sources = wrong;
	else if (isLoopback(listen) && !sources.some(s => isLoopback(s.split('/')[0]!))) {
		errors.sources = `Only programs on the entry device can reach ${listen}. Use ${networkOf(listen)} here, or listen on another address.`;
	}
	return errors;
};

export const inputOfForm = (f: DoorForm): DoorInput => ({
	name: f.name.trim(),
	entry_client_id: f.entryId,
	listen: joinAddress(f.listenHost, f.listenPort),
	sources: splitSources(f.sources),
	exit_client_id: f.exitId,
	target: joinAddress(f.targetHost, f.targetPort),
	enabled: f.enabled,
});

/** The door as it is, turned on or off. */
export const inputOfDoor = (d: Door, enabled: boolean): DoorInput => ({
	name: d.name, entry_client_id: d.entryId, listen: d.listen, sources: d.sources, exit_client_id: d.exitId, target: d.target, enabled,
});

/** A single address without its /32 or /128. */
export const sourceText = (source: string): string => source.replace(source.includes(':') ? /\/128$/ : /\/32$/, '');

export const formOfDoor = (d: Door): DoorForm => {
	const listen = splitAddress(d.listen);
	const target = splitAddress(d.target);
	return {
		name: d.name, entryId: d.entryId, listenHost: listen?.host ?? '', listenPort: listen?.port ?? '',
		sources: d.sources.map(sourceText).join('\n'), exitId: d.exitId, targetHost: target?.host ?? '', targetPort: target?.port ?? '', enabled: d.enabled,
	};
};

/** Whether an edit changed something that is also in the devices' own configs. */
export const needsConfigChange = (before: Door, after: Door): boolean =>
	before.entryId !== after.entryId || before.exitId !== after.exitId || before.listen !== after.listen || before.target !== after.target
	|| before.sources.join() !== after.sources.join();

const FIELD_OF: Record<string, keyof DoorForm> = {
	name: 'name', entry_client_id: 'entryId', exit_client_id: 'exitId', listen: 'listenHost', target: 'targetHost', sources: 'sources',
};

/** An error of the API: what went wrong and what to do, with the field of the form it is about. */
export const doorErrorOf = (err: unknown): { field?: keyof DoorForm; text: string } => {
	const code = apiErrorCode(err);
	const title = apiErrorTitle(err);
	const status = httpStatusOf(err);
	if (code === 'listen_taken' || (status === 409 && !code)) {
		return { field: 'listenPort', text: 'The entry device already has a tunnel on this address. Choose another port, or change the other tunnel.' };
	}
	if (code === 'too_many') {
		return { text: 'The entry device already has the most tunnels between devices that this server allows. Delete one you don’t need, or ask whoever runs the server to raise the limit.' };
	}
	if (code === 'invalid_door') {
		const m = /^(\w+): ([\s\S]+)$/.exec(title);
		const field = m ? FIELD_OF[m[1]!] : undefined;
		const text = field ? m![2]! : title;
		return { ...(field ? { field } : {}), text: text ? text[0]!.toUpperCase() + text.slice(1) : 'The server didn’t accept this tunnel. Check the fields.' };
	}
	if (status === 403 && !title) return { text: 'Only administrators can change tunnels between devices.' };
	if (status === 404) return { text: 'This tunnel no longer exists. Somebody may have deleted it.' };
	return { text: `${apiErrorMessage(err).replace(/[.\s]+$/, '')}. Try again.` };
};

// ---- What each device needs ----

export type OsKind = 'windows' | 'linux' | 'other';

/** null: not known. */
export const osKind = (device: { os_kernel?: string } | null | undefined): OsKind | null => {
	const kernel = device?.os_kernel?.toLowerCase();
	if (!kernel) return null;
	return kernel === 'windows' || kernel === 'linux' ? kernel : 'other';
};

export const configPath = (os: OsKind): string => (os === 'windows' ? 'C:\\Program Files\\rport\\rport.conf' : '/etc/rport/rport.conf');

/**
 * What turns tunnels between devices on for a client before ENABLED_BY_LINES_CLIENT. A file may have only one [doors]
 * section: with two, the client doesn't start.
 */
export const DOORS_SECTION = '[doors]\n  enabled = true';
/** The first server that has tunnels between devices without a setting. */
export const DOORS_ON_SERVER = '0.34.0';
/** The first client that has a key to report and knows doors. */
export const FIRST_DOORS_CLIENT = '0.33.0';
/** From here on the lines alone are enough: without `enabled`, a client with a [[doors.…]] in its file uses it. */
export const ENABLED_BY_LINES_CLIENT = '0.34.0';

/**
 * Whether a device's file needs `enabled = true` under [doors]: for clients before 0.34, and when the version isn't
 * known. Release candidates and other builds of 0.34.0 count as 0.34.
 */
export const needsDoorsEnabled = (version: string | null | undefined): boolean => {
	const numbers = /^\s*v?(\d+\.\d+(?:\.\d+)?)/i.exec(version ?? '')?.[1];
	return !numbers || compareVersions(numbers, ENABLED_BY_LINES_CLIENT) < 0;
};

/**
 * Whether the lines for a device can be used as they are: they need the other device's key. While that isn't known, the
 * server comments all of them out (or, in an earlier build, writes SHA256:… for it).
 */
export const linesReady = (d: Door, role: 'entry' | 'exit'): boolean => {
	const key = role === 'entry' ? d.exitFingerprint : d.entryFingerprint;
	const used = (role === 'entry' ? d.entryConfig : d.exitConfig).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
	return !!key && used.length > 0 && !used.some(l => l.includes('SHA256:…'));
};

/** Prints the device's key. Only the client's own user and administrators may read it. */
export const keyCommand = (os: OsKind): string => (os === 'windows'
	? '& \'C:\\Program Files\\rport\\rport.exe\' --print-device-key -c \'C:\\Program Files\\rport\\rport.conf\''
	: 'sudo rport --print-device-key -c /etc/rport/rport.conf');

/** '' where it depends on the system. */
export const restartCommand = (os: OsKind): string => ({ windows: 'Restart-Service rport', linux: 'sudo systemctl restart rport', other: '' })[os];

/** PowerShell for a Windows entry device: lets the allowed sources in. '' when nothing comes from the network. */
export const firewallCommand = (d: Pick<Door, 'listen' | 'sources'>): string => {
	const listen = splitAddress(d.listen);
	if (!listen || isLoopback(listen.host)) return '';
	return `New-NetFirewallRule -DisplayName 'Procy tunnel ${listen.port}' -Direction Inbound -Protocol TCP -LocalPort ${listen.port} -RemoteAddress ${d.sources.map(sourceText).join(',')} -Action Allow`;
};

// ---- The path ----

const PLAIN = 'Not encrypted by Procy';
const staysOn = (address: string, device: string): string => (isLoopback(splitAddress(address)?.host ?? '') ? `Stays on ${device}` : PLAIN);

/** The two ends that Procy doesn't encrypt: to the entry device, and from the exit device to the target. */
export const doorPath = (d: Door): { before: string; after: string; local: boolean } => ({
	before: staysOn(d.listen, d.entryName),
	after: staysOn(d.target, d.exitName),
	local: isLoopback(splitAddress(d.listen)?.host ?? ''),
});

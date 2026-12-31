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
import { parsePath, pathLabel, type Path } from './direct.ts';
import { intlLocale, language, t, tc } from './i18n.ts';

/**
 * The only thing Procy claims about the privacy of a tunnel between devices. Always shown with both ends of the path
 * (doorPath). The constants hold the English; the functions next to them say it in the current language.
 */
export const DOORS_CLAIM = 'Procy servers relay this traffic encrypted and don\'t see its contents.'; // i18n-ignore
export const doorsClaim = (path: Path = 'relay'): string => (path === 'relay'
	? t('Procy servers relay this traffic encrypted and don\'t see its contents.')
	: path === 'direct'
		? t('This traffic is encrypted from device to device and doesn’t go through Procy servers.')
		: t('This traffic is encrypted from device to device. Procy servers relay it only when there is no direct way, and don’t see its contents.'));
export const DOORS_DOCS_URL = 'https://procy.sh/docs/remote-access/tunnels-between-devices/';
export const DOORS_FAILOVER_DOCS_URL = `${DOORS_DOCS_URL}#failover-several-entry-or-exit-devices`;
/** What a tunnel with several entry or exit devices does when one fails. Nothing more is claimed. */
export const DOORS_FAILOVER_NOTE = 'New connections continue through the devices that work; connections open through a device that fails end, and the application connects again.'; // i18n-ignore
export const doorsFailoverNote = (): string => t('New connections continue through the devices that work; connections open through a device that fails end, and the application connects again.');
/** What a site with several entry devices has to do itself. */
export const DOORS_SHARED_ADDRESS_NOTE = 'With several entry devices, your site must move the shared address to a working entry device, for example with keepalived.'; // i18n-ignore
export const doorsSharedAddressNote = (): string => t('With several entry devices, your site must move the shared address to a working entry device, for example with keepalived.');
/** The most entry devices, and the most exit devices, of one tunnel (the server's MaxDevices). */
export const DOOR_MAX_DEVICES = 8;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

// ---- A door ----

export const DOOR_STATUSES = [
	'disabled', 'entry_offline', 'exit_offline', 'entry_needs_update', 'exit_needs_update', 'entry_no_key', 'exit_no_key',
	'entry_not_configured', 'exit_not_configured', 'address_in_use', 'error', 'listening',
	// several entry or exit devices: works through some, while at least one other has a problem
	'degraded',
] as const;
export type DoorStatusCode = typeof DOOR_STATUSES[number];
/** The status of one device of a tunnel: an entry's, or an exit's (`ready` when nothing is missing). */
export const DEVICE_STATUSES = [...DOOR_STATUSES.filter(s => s !== 'disabled' && s !== 'degraded'), 'ready'] as const;
export type DoorDeviceStatusCode = typeof DEVICE_STATUSES[number];

export type DoorRole = 'entry' | 'exit';

/** One device of a tunnel, as the server sees it. */
export interface DoorDevice {
	clientId: string;
	role: DoorRole;
	/** The device's name, else its ID. */
	name: string;
	/** As the device reported it; '' when unknown. */
	fingerprint: string;
	/** '' when unknown: the server is older, or sent a status this UI doesn't know. */
	status: DoorDeviceStatusCode | '';
	statusDetail: string;
	/** The lines for its config file. */
	config: string;
	/** The open connections it is the entry of; 0 for an exit. */
	open: number;
	/**
	 * Whether Procy sets the tunnel up on it: `off` when its own config doesn't allow that, `needs_update` when its client
	 * is too old; both need the lines. '' from an older server, which can't: every device needs them.
	 */
	fromServer: 'on' | 'off' | 'needs_update' | '';
}

export interface Door {
	id: string;
	name: string;
	/** The first entry device. */
	entryId: string;
	/** All entry devices in order, the first included. */
	entryIds: string[];
	/** The device's name, else its ID. */
	entryName: string;
	listen: string;
	sources: string[];
	/** The first exit device: new connections try it first. */
	exitId: string;
	/** All exit devices in the order in which they are tried, the first included. */
	exitIds: string[];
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
	/** Those of them that go directly between the two devices. */
	openDirect: number;
	/** Through the Procy server or directly; `relay` from an older server. */
	path: Path;
	/** Since midnight UTC. */
	today: { connections: number; denied: number; failed: number; bytes: number };
	/** Each device: the entries, then the exits, in order. */
	devices: DoorDevice[];
	/** The device profile that made it and changes it; '' for a tunnel that people keep. */
	profileId: string;
	profileName: string;
}

/** What the API takes: a whole door, without an ID or a key. */
export interface DoorInput {
	name: string;
	entry_client_id: string;
	/** All entry devices in order; the first is entry_client_id. Only to a server with door_members. */
	entry_client_ids?: string[];
	listen: string;
	sources: string[];
	exit_client_id: string;
	/** All exit devices in order; the first is exit_client_id. Only to a server with door_members. */
	exit_client_ids?: string[];
	target: string;
	enabled: boolean;
	/** Only to a server with direct_connections; left out, it stays. */
	path?: Path;
}

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

const parseDevice = (raw: unknown): DoorDevice | null => {
	const o = obj(raw);
	const clientId = str(o?.client_id);
	if (!o || !clientId || (o.role !== 'entry' && o.role !== 'exit')) return null;
	return {
		clientId,
		role: o.role,
		name: str(o.name) || clientId,
		fingerprint: str(o.fingerprint),
		status: (DEVICE_STATUSES as readonly unknown[]).includes(o.status) ? o.status as DoorDeviceStatusCode : '',
		statusDetail: str(o.detail),
		config: str(o.config),
		open: num(o.open),
		fromServer: o.from_server === 'on' || o.from_server === 'off' || o.from_server === 'needs_update' ? o.from_server : '',
	};
};

export const parseDoor = (raw: unknown): Door | null => {
	const o = obj(raw);
	const id = str(o?.id);
	if (!o || !id) return null;
	// An older server sends only the first of each.
	const entryList = ids(o.entry_client_ids);
	const exitList = ids(o.exit_client_ids);
	const entryId = str(o.entry_client_id) || entryList[0] || '';
	const exitId = str(o.exit_client_id) || exitList[0] || '';
	const entryIds = entryList.length ? entryList : entryId ? [entryId] : [];
	const exitIds = exitList.length ? exitList : exitId ? [exitId] : [];
	const today = obj(o.today) ?? {};
	const door: Door = {
		id,
		name: str(o.name) || id,
		entryId,
		entryIds,
		entryName: str(o.entry_name) || entryId,
		listen: str(o.listen),
		sources: (Array.isArray(o.sources) ? o.sources : []).map(str).filter(Boolean),
		exitId,
		exitIds,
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
		openDirect: num(o.open_direct),
		path: parsePath(o.path),
		today: { connections: num(today.connections), denied: num(today.denied), failed: num(today.failed), bytes: num(today.bytes) },
		devices: [],
		profileId: str(o.profile_id),
		profileName: str(o.profile_name) || str(o.profile_id),
	};
	const devices = (Array.isArray(o.devices) ? o.devices : []).map(parseDevice).filter((x): x is DoorDevice => !!x);
	// Without the devices (an older server), the two ends as the door's own fields have them, without a status of their own.
	door.devices = devices.length
		? devices
		: [
				...entryIds.map((clientId, i): DoorDevice => ({
					clientId, role: 'entry', name: i ? clientId : door.entryName, fingerprint: i ? '' : door.entryFingerprint,
					status: '', statusDetail: '', config: i ? '' : door.entryConfig, open: i ? 0 : door.openConnections, fromServer: '',
				})),
				...exitIds.map((clientId, i): DoorDevice => ({
					clientId, role: 'exit', name: i ? clientId : door.exitName, fingerprint: i ? '' : door.exitFingerprint,
					status: '', statusDetail: '', config: i ? '' : door.exitConfig, open: 0, fromServer: '',
				})),
			];
	return door;
};

/** Whether the tunnel has more than one entry device or more than one exit device. */
export const isGroup = (d: Pick<Door, 'entryIds' | 'exitIds'>): boolean => d.entryIds.length > 1 || d.exitIds.length > 1;

/** How a tunnel goes that may go directly, with how many of its open connections do; '' for one through the server. */
export const doorWay = (d: Pick<Door, 'path' | 'enabled' | 'openConnections' | 'openDirect'>): string => {
	if (d.path === 'relay' || !d.enabled) return '';
	if (!d.openConnections) return pathLabel(d.path);
	if (d.openDirect >= d.openConnections) return t('Direct');
	return d.openDirect ? t('{direct} of {n} direct', { direct: d.openDirect, n: d.openConnections }) : t('Through the Procy server for now');
};

/** Whether a device needs the tunnel in its own config: Procy doesn't set it up there. */
export const needsLines = (device: Pick<DoorDevice, 'fromServer'>): boolean => device.fromServer !== 'on';

export const devicesOf = (d: Door, role: DoorRole): DoorDevice[] => d.devices.filter(x => x.role === role);

/** "a", "a and b", "a, b and c"; in another language, as it lists things. */
export const listNames = (names: readonly string[]): string => {
	if (names.length < 2) return names.join('');
	if (language() !== 'en') return new Intl.ListFormat(intlLocale(), { type: 'conjunction' }).format(names);
	return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`; // i18n-ignore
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
	const text = s.trim();
	if (!text) return '';
	const start = /^\w+_\w+/.test(text) ? text : text[0]!.toUpperCase() + text.slice(1);
	return /[.!?]$/.test(start) ? start : `${start}.`;
};

const configStatus = (device: string, other: string, detail: string, fromServer: DoorDevice['fromServer']): DoorStatusText => {
	if (/^tunnel_allowed\b/.test(detail)) {
		return {
			label: t('{device} doesn’t allow the target', { device }), tone: 'warn', detail: sentence(detail),
			todo: t('Add the target to tunnel_allowed in the config of {device}, then restart the Procy client on it.', { device }),
		};
	}
	// a 0.34.0+ client with its lines and [doors] enabled = false: the lines are there, they are turned off
	const off = /\benabled = false\b/.test(detail);
	const missing = !off && /isn't (in|enabled)\b/.test(detail);
	const different = /\bhas\b.*\bthe (?:door|tunnel) has\b|\bbut the key\b|\blacks? the key\b|\bdiffers from\b/.test(detail);
	const key = /^exit_keys?\b|^entry_keys\b/.test(detail);
	const lines = (): string => {
		if (fromServer === 'needs_update') {
			return t('Update the Procy client on {device} to {version} or newer, and Procy sets the tunnel up there. If you can’t update it, add the lines shown here to its config and restart the client.', { device, version: FROM_SERVER_CLIENT });
		}
		if (fromServer === 'off' && missing) {
			return t('{device} takes no tunnels between devices from Procy. Add the lines shown here to its config, or set from_server = true under [doors] in it. Then restart the Procy client on it.', { device });
		}
		return t('Add the lines shown here to the config of {device}, then restart the Procy client on it.', { device });
	};
	return {
		label: off
			? t('Turned off in {device}’s config', { device })
			: missing
				? t('Missing in {device}’s config', { device })
				: different ? t('Different in {device}’s config', { device }) : t('Missing or different in {device}’s config', { device }),
		tone: 'warn',
		detail: sentence(detail),
		todo: off
			? t('Remove enabled = false from [doors] in {device}’s config, or set it to true, then restart the Procy client on it.', { device })
			: key
				? t('Print the key on {other} itself and compare it. If it is the key shown here, put it in {device}’s config and restart the Procy client on {device}.', { device, other })
				: lines(),
	};
};

/** The names a status is about: of the entry and the exit device, and the address the entry listens on. */
interface StatusNames { entry: DoorDevice; exit: DoorDevice; listen: string; /** one device of several, which the others stand in for */ member?: boolean }

/**
 * The device of a role that `detail` names (the longest name that is in it, so that gw-10 wins over gw-1); else the
 * first of that role.
 */
const namedIn = (d: Door, role: DoorRole, detail: string): DoorDevice => {
	const all = devicesOf(d, role);
	const named = all.filter(x => x.name && detail.includes(x.name)).sort((a, b) => b.name.length - a.name.length)[0];
	return named ?? all[0] ?? {
		clientId: '', role, name: role === 'entry' ? d.entryName : d.exitName, fingerprint: '', status: '', statusDetail: '', config: '', open: 0, fromServer: '',
	};
};

const UPDATE_FOR_FAILOVER = /uses only the first exit device/;

const statusText = (status: DoorDeviceStatusCode | DoorStatusCode | '', detail: string, n: StatusNames): DoorStatusText => {
	const entry = n.entry.name;
	const exit = n.exit.name;
	const offline = (name: string, todo: string): DoorStatusText => ({
		label: t('{name} is offline', { name }), tone: 'warn', detail: sentence(detail), todo,
	});
	const update = (name: string): DoorStatusText => {
		if (UPDATE_FOR_FAILOVER.test(detail)) {
			return {
				label: t('{name} uses only the first exit device', { name }), tone: 'warn', detail: sentence(detail),
				todo: t('Update the Procy client on {name} to the newest version. Until then, it doesn’t switch to another exit device when the first one fails.', { name }),
			};
		}
		if (/server node .* is still being updated/.test(detail)) {
			return { label: t('Procy is being updated'), tone: 'neutral', detail: sentence(detail), todo: t('This ends by itself when the update is done.') };
		}
		return {
			label: t('{name} needs an update', { name }), tone: 'warn', detail: sentence(detail),
			todo: t('Update the Procy client on {name} to {version} or newer.', { name, version: FIRST_DOORS_CLIENT }),
		};
	};
	const noKey = (name: string): DoorStatusText => ({
		label: t('{name} can’t read its key', { name }), tone: 'danger', detail: sentence(detail),
		todo: t('Look in the log of the Procy client on {name}. The client must be allowed to read its file device.key.', { name }),
	});
	switch (status) {
		case 'listening': return { label: t('Listening'), tone: 'ok', detail: sentence(detail), todo: '' };
		case 'ready': return { label: tc('tunnel device', 'Ready'), tone: 'ok', detail: sentence(detail), todo: '' };
		case 'disabled': return { label: t('Turned off'), tone: 'neutral', detail: sentence(detail), todo: t('Nobody can connect until the tunnel is turned on.') };
		case 'degraded': return {
			label: t('Degraded'), tone: 'warn', detail: sentence(detail),
			todo: t('New connections go through the devices that work. The list of devices says what each one needs.'),
		};
		case 'entry_offline': return offline(entry, n.member
			? t('It takes no connections until {name} is connected to Procy again. Check that the device is on and that its Procy client is running.', { name: entry })
			: t('Nothing listens on {listen} until {name} is connected to Procy again. Check that the device is on and that its Procy client is running.', { name: entry, listen: n.listen }));
		case 'exit_offline': return offline(exit, n.member
			? t('New connections go to the other exit devices until {name} is connected to Procy again. Check that the device is on and that its Procy client is running.', { name: exit })
			: t('New connections fail until {name} is connected to Procy again. Check that the device is on and that its Procy client is running.', { name: exit }));
		case 'entry_needs_update': return update(entry);
		case 'exit_needs_update': return update(exit);
		case 'entry_no_key': return noKey(entry);
		case 'exit_no_key': return noKey(exit);
		case 'entry_not_configured': return configStatus(entry, exit, detail, n.entry.fromServer);
		case 'exit_not_configured': return configStatus(exit, entry, detail, n.exit.fromServer);
		case 'address_in_use': return {
			label: t('Address in use'), tone: 'danger', detail: sentence(detail),
			todo: needsLines(n.entry)
				? t('Stop the other program on {entry}, or give the tunnel another port here and in {entry}’s config.', { entry })
				: t('Stop the other program on {entry}, or give the tunnel another port.', { entry }),
		};
		case 'error':
			if (/hasn't answered/.test(detail)) {
				return { label: t('Waiting for {entry}', { entry }), tone: 'neutral', detail: sentence(detail), todo: t('This usually takes a few seconds.') };
			}
			return {
				label: t('Not working'), tone: 'danger', detail: sentence(detail),
				todo: /can't listen/.test(detail)
					? t('Check that {listen} is an address of {entry}. On Linux, a port below 1024 needs an extra setting; the docs show it.', { listen: n.listen, entry })
					: t('Look in the log of the Procy client on {name}.', { name: entry }),
			};
		default: return { label: t('Unknown status'), tone: 'neutral', detail: sentence(detail), todo: t('Reload the page. If this stays, the website may be older than the server.') };
	}
};

/** The status of the whole tunnel. With several devices, a problem is about the device that the server's detail names. */
export const doorStatus = (d: Door): DoorStatusText => statusText(d.status, d.statusDetail, {
	entry: namedIn(d, 'entry', d.statusDetail), exit: namedIn(d, 'exit', d.statusDetail), listen: d.listen,
});

/** The status of one device of the tunnel. */
export const deviceStatus = (d: Door, device: DoorDevice): DoorStatusText => {
	const other: DoorRole = device.role === 'entry' ? 'exit' : 'entry';
	const names = { entry: device, exit: device, listen: d.listen, member: devicesOf(d, device.role).length > 1 };
	names[other] = namedIn(d, other, device.statusDetail);
	return statusText(device.status, device.statusDetail, names);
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
		return t('{source} isn’t an address or a range. Write it like 192.0.2.31 or 192.0.2.0/24.', { source });
	}
	if (bits === undefined) return '';
	// An IPv4 address written as IPv6 counts as IPv4.
	const mapped = ip.version === 6 && ip.text.startsWith('::ffff:') && Number(bits) >= 96;
	const prefix = Number(bits) - (mapped ? 96 : 0);
	if (prefix === 0) return t('{source} allows every address. Enter the machines or the network that may connect.', { source });
	return prefix < (ip.version === 4 || mapped ? 8 : 32) ? t('{source} is too wide. The widest range is /8 for IPv4 and /32 for IPv6.', { source }) : '';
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
	/** The entry devices after the first, in order; '' for a row without a device yet. */
	moreEntryIds: string[];
	/** The exit devices after the first, in the order in which they are tried. */
	moreExitIds: string[];
	path: Path;
}
export type DoorFormErrors = Partial<Record<keyof DoorForm, string>>;

export const emptyDoorForm = (): DoorForm => ({
	name: '', entryId: '', listenHost: '', listenPort: '', sources: '', exitId: '', targetHost: '', targetPort: '', enabled: true,
	moreEntryIds: [], moreExitIds: [], path: 'relay',
});

/** All devices of a role in the form, the first included. */
export const devicesInForm = (f: DoorForm, role: DoorRole): string[] =>
	(role === 'entry' ? [f.entryId, ...f.moreEntryIds] : [f.exitId, ...f.moreExitIds]);

/** Puts the devices of a role into the form: the first, and the others. */
export const setDevicesInForm = (f: DoorForm, role: DoorRole, list: readonly string[]): void => {
	const [first = '', ...more] = list;
	if (role === 'entry') {
		f.entryId = first;
		f.moreEntryIds = more;
	}
	else {
		f.exitId = first;
		f.moreExitIds = more;
	}
};

/** The list with the device at `index` moved one place up (-1) or down (1); unchanged at either end. */
export const moveDevice = (list: readonly string[], index: number, by: -1 | 1): string[] => {
	const out = [...list];
	const to = index + by;
	if (index < 0 || index >= out.length || to < 0 || to >= out.length) return out;
	[out[index], out[to]] = [out[to]!, out[index]!];
	return out;
};

/** The list without the device at `index`. The last row stays, without a device. */
export const removeDevice = (list: readonly string[], index: number): string[] => {
	const out = list.filter((_, i) => i !== index);
	return out.length ? out : [''];
};

const portProblem = (port: string): string => {
	const p = port.trim();
	if (!p) return t('Enter a port.');
	return /^\d{1,5}$/.test(p) && Number(p) >= 1 && Number(p) <= 65535 ? '' : t('Use a number from 1 to 65535.');
};

/** What is wrong with the form, by field. */
/**
 * `members`: the server takes several entry and exit devices (its capability door_members); without it, only one of
 * each.
 */
export const checkDoorForm = (f: DoorForm, members = true): DoorFormErrors => {
	const errors: DoorFormErrors = {};
	const name = f.name.trim();
	if (!name) errors.name = t('Give the tunnel a name.');
	else if ([...name].length > 100) errors.name = t('Use at most {n} characters.', { n: 100 });

	const entries = devicesInForm(f, 'entry');
	const exits = devicesInForm(f, 'exit');
	const listProblem = (role: DoorRole, list: string[]): string => {
		if (!members && list.length > 1) {
			return role === 'entry' ? t('This server takes one entry device per tunnel. Remove the others.') : t('This server takes one exit device per tunnel. Remove the others.');
		}
		if (list.slice(1).some(id => !id)) return t('Choose a device in each row, or remove the row.');
		if (list.length > DOOR_MAX_DEVICES) {
			return role === 'entry' ? t('Use at most {n} entry devices.', { n: DOOR_MAX_DEVICES }) : t('Use at most {n} exit devices.', { n: DOOR_MAX_DEVICES });
		}
		return new Set(list).size < list.length ? t('Each device can be in the list only once.') : '';
	};
	if (!f.entryId) errors.entryId = t('Choose the entry device.');
	const moreEntries = listProblem('entry', entries);
	if (moreEntries) errors.moreEntryIds = moreEntries;
	if (!f.exitId) errors.exitId = t('Choose the exit device.');
	else if (entries.includes(f.exitId)) errors.exitId = t('Choose another device. The entry device can’t also be the exit device.');
	const moreExits = listProblem('exit', exits);
	if (moreExits) errors.moreExitIds = moreExits;
	else if (f.moreExitIds.some(id => entries.includes(id))) errors.moreExitIds = t('A device can’t be both an entry and an exit device.');

	const listen = bare(f.listenHost);
	if (!listen) errors.listenHost = t('Enter an address of the entry device.');
	else if (!parseIp(listen)) errors.listenHost = t('Enter one IP address of the entry device, not a name or a range.');

	const target = bare(f.targetHost);
	if (!target) errors.targetHost = t('Enter the address of the service.');
	else if (!parseIp(target) && !isHostName(target)) errors.targetHost = t('Enter one IP address or host name.');

	const listenPort = portProblem(f.listenPort);
	if (listenPort) errors.listenPort = listenPort;
	const targetPort = portProblem(f.targetPort);
	if (targetPort) errors.targetPort = targetPort;

	const sources = splitSources(f.sources);
	const wrong = sources.map(sourceProblem).find(Boolean);
	if (!sources.length) errors.sources = t('Enter at least one address or range that may connect.');
	else if (wrong) errors.sources = wrong;
	else if (isLoopback(listen) && !sources.some(s => isLoopback(s.split('/')[0]!))) {
		errors.sources = t('Only programs on the entry device can reach {listen}. Use {network} here, or listen on another address.', { listen, network: networkOf(listen) });
	}
	return errors;
};

/**
 * What the API takes. `members`: the server takes several entry and exit devices (its capability door_members): then
 * the whole list of each role goes with the first device. A server without it refuses the lists (it doesn't know the
 * fields), so it gets the first of each only. The same for `direct` (its capability direct_connections) and the path.
 */
export const inputOfForm = (f: DoorForm, members: boolean, direct = false): DoorInput => ({
	name: f.name.trim(),
	entry_client_id: f.entryId,
	...(members ? { entry_client_ids: devicesInForm(f, 'entry') } : {}),
	listen: joinAddress(f.listenHost, f.listenPort),
	sources: splitSources(f.sources),
	exit_client_id: f.exitId,
	...(members ? { exit_client_ids: devicesInForm(f, 'exit') } : {}),
	target: joinAddress(f.targetHost, f.targetPort),
	enabled: f.enabled,
	...(direct ? { path: f.path } : {}),
});

/** The door as it is, turned on or off, with all its devices (`members`, as for inputOfForm). */
export const inputOfDoor = (d: Door, enabled: boolean, members: boolean): DoorInput => ({
	name: d.name, entry_client_id: d.entryId, ...(members ? { entry_client_ids: d.entryIds } : {}), listen: d.listen, sources: d.sources,
	exit_client_id: d.exitId, ...(members ? { exit_client_ids: d.exitIds } : {}), target: d.target, enabled,
});

/** A single address without its /32 or /128. */
export const sourceText = (source: string): string => source.replace(source.includes(':') ? /\/128$/ : /\/32$/, '');

export const formOfDoor = (d: Door): DoorForm => {
	const listen = splitAddress(d.listen);
	const target = splitAddress(d.target);
	return {
		name: d.name, entryId: d.entryId, listenHost: listen?.host ?? '', listenPort: listen?.port ?? '',
		sources: d.sources.map(sourceText).join('\n'), exitId: d.exitId, targetHost: target?.host ?? '', targetPort: target?.port ?? '', enabled: d.enabled,
		moreEntryIds: d.entryIds.slice(1), moreExitIds: d.exitIds.slice(1), path: d.path,
	};
};

/** Whether an edit changed something that is also in the devices' own configs. */
export const needsConfigChange = (before: Door, after: Door): boolean =>
	before.entryIds.join() !== after.entryIds.join() || before.exitIds.join() !== after.exitIds.join() || before.listen !== after.listen
	|| before.target !== after.target || before.sources.join() !== after.sources.join();

const FIELD_OF: Record<string, keyof DoorForm> = {
	name: 'name', entry_client_id: 'entryId', exit_client_id: 'exitId', listen: 'listenHost', target: 'targetHost', sources: 'sources',
	entry_client_ids: 'entryId', exit_client_ids: 'exitId',
};

/** An error of the API: what went wrong and what to do, with the field of the form it is about. */
export const doorErrorOf = (err: unknown): { field?: keyof DoorForm; text: string } => {
	const code = apiErrorCode(err);
	const title = apiErrorTitle(err);
	const status = httpStatusOf(err);
	if (code === 'listen_taken' || (status === 409 && !code)) {
		return { field: 'listenPort', text: t('The entry device already has a tunnel on this address. Choose another port, or change the other tunnel.') };
	}
	if (code === 'managed_by_profile') return { text: t('This tunnel comes from a device profile. Change it there.') };
	if (code === 'too_many') {
		return { text: t('The entry device already has the most tunnels between devices that this server allows. Delete one you don’t need, or ask whoever runs the server to raise the limit.') };
	}
	if (code === 'invalid_door') {
		const m = /^(\w+): ([\s\S]+)$/.exec(title);
		const field = m ? FIELD_OF[m[1]!] : undefined;
		const text = field ? m![2]! : title;
		return { ...(field ? { field } : {}), text: text ? text[0]!.toUpperCase() + text.slice(1) : t('The server didn’t accept this tunnel. Check the fields.') };
	}
	if (status === 403 && !title) return { text: t('Only administrators can change tunnels between devices.') };
	if (status === 404) return { text: t('This tunnel no longer exists. Somebody may have deleted it.') };
	return { text: t('{error}. Try again.', { error: apiErrorMessage(err).replace(/[.\s]+$/, '') }) };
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
/** From here on a client takes its tunnels from Procy, unless its own config says otherwise. */
export const FROM_SERVER_CLIENT = '0.46.0';

/** The release a version is of (release candidates and other builds count as it); '' when there is none. */
const releaseOf = (version: string | null | undefined): string => /^\s*v?(\d+\.\d+(?:\.\d+)?)/i.exec(version ?? '')?.[1] ?? '';

/**
 * Whether a device's file needs `enabled = true` under [doors]: for clients before 0.34, and when the version isn't
 * known. Release candidates and other builds of 0.34.0 count as 0.34.
 */
export const needsDoorsEnabled = (version: string | null | undefined): boolean => {
	const release = releaseOf(version);
	return !release || compareVersions(release, ENABLED_BY_LINES_CLIENT) < 0;
};

/**
 * The names of the chosen devices that need lines in their config, for the form: as the tunnel being changed says, else
 * by the version of the device's client.
 */
export const devicesNeedingLines = (chosen: readonly string[], devices: readonly { id: string; name?: string; version?: string }[], door: Door | null): string[] =>
	[...new Set(chosen.filter(Boolean))].flatMap((id) => {
		const known = door?.devices.find(x => x.clientId === id && x.fromServer);
		const device = devices.find(x => x.id === id);
		const release = releaseOf(device?.version);
		const needed = known ? needsLines(known) : !!release && compareVersions(release, FROM_SERVER_CLIENT) < 0;
		return needed ? [known?.name || device?.name || id] : [];
	});

/** The names of the devices of the other role whose keys the lines of `device` still lack. */
export const missingKeysFor = (d: Door, device: DoorDevice): string[] =>
	devicesOf(d, device.role === 'entry' ? 'exit' : 'entry').filter(x => !x.fingerprint).map(x => x.name);

/**
 * Whether the lines for a device can be used as they are: they need the keys of the devices of the other role. While
 * one isn't known, the server comments all of them out (or, in an earlier build, writes SHA256:… for it).
 */
export const deviceLinesReady = (d: Door, device: DoorDevice): boolean => {
	const others = devicesOf(d, device.role === 'entry' ? 'exit' : 'entry');
	const used = device.config.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
	return others.length > 0 && !missingKeysFor(d, device).length && used.length > 0 && !used.some(l => l.includes('SHA256:…'));
};

/** deviceLinesReady for the first device of a role. */
export const linesReady = (d: Door, role: DoorRole): boolean => {
	const first = devicesOf(d, role)[0];
	return !!first && deviceLinesReady(d, first);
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

/** "Stays on …" when the address is a loopback one; `several`: the text for a role with several devices. */
const staysOn = (address: string, several: string | null, device: string): string => {
	if (!isLoopback(splitAddress(address)?.host ?? '')) return t('Not encrypted by Procy');
	return several ?? t('Stays on {device}', { device });
};

/** The two ends that Procy doesn't encrypt: to the entry device, and from the exit device to the target. */
export const doorPath = (d: Door): { before: string; after: string; local: boolean } => ({
	before: staysOn(d.listen, d.entryIds.length > 1 ? t('Stays on each entry device') : null, d.entryName),
	after: staysOn(d.target, d.exitIds.length > 1 ? t('Stays on each exit device') : null, d.exitName),
	local: isLoopback(splitAddress(d.listen)?.host ?? ''),
});

/** The first device's name, and how many more devices a tunnel between devices has in that role (failover). */
export const withOthers = (name: string, ids: string[]): string => (ids.length > 1 ? `${name} +${ids.length - 1}` : name);

// ---- Deleting devices ----

/**
 * Said under what deleting devices does to tunnels between devices: the list holds only the tunnels the user may see, and
 * the server changes or deletes the others too.
 */
export const DELETION_UNSEEN_NOTE = 'Tunnels between devices you can’t see aren’t listed.'; // i18n-ignore
export const deletionUnseenNote = (): string => t('Tunnels between devices you can’t see aren’t listed.');

/** A tunnel that keeps working without the deleted devices. */
export interface DoorReduced {
	door: Door;
	/** The devices of the tunnel that are deleted, by name. */
	removed: string[];
	/** For each role whose first device is deleted, the device that becomes first, by name. */
	movedUp: { role: DoorRole; name: string }[];
}

/**
 * What the server does to the tunnels between devices when these devices are deleted together: a tunnel that would have
 * no entry device left, or no exit device, is deleted; any other only loses them, and the next device of a role moves up
 * when the first is deleted.
 */
export const deviceDeletionEffects = (doors: readonly Door[], deviceIds: readonly string[]): { deleted: Door[]; reduced: DoorReduced[] } => {
	const gone = new Set(deviceIds);
	const deleted: Door[] = [];
	const reduced: DoorReduced[] = [];
	const nameOf = (d: Door, id: string): string => d.devices.find(x => x.clientId === id)?.name || id;
	for (const d of doors) {
		const lists: [DoorRole, string[]][] = [['entry', d.entryIds], ['exit', d.exitIds]];
		if (!lists.some(([, list]) => list.some(id => gone.has(id)))) continue;
		if (lists.some(([, list]) => list.every(id => gone.has(id)))) {
			deleted.push(d);
			continue;
		}
		const removed = [...new Set([...d.entryIds, ...d.exitIds].filter(id => gone.has(id)))].map(id => nameOf(d, id));
		const movedUp = lists
			.filter(([, list]) => gone.has(list[0]!))
			.map(([role, list]) => ({ role, name: nameOf(d, list.find(id => !gone.has(id))!) }));
		reduced.push({ door: d, removed, movedUp });
	}
	return { deleted, reduced };
};

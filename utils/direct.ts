/**
 * Direct connections: the path of a tunnel between devices and of people's connections (`path`: through the server or
 * not), the tunnel from web pages to one port of a device (GET /direct-tunnels, /clients/{id}/direct), what the server's check of a
 * device says, and the organization's setting (/organization/direct). Pure helpers, tested in tests/direct.test.ts; the
 * test from this browser is in utils/directTest.ts.
 */
import { intlLocale, t, tn } from './i18n.ts';

export const DIRECT_DOCS_URL = 'https://procy.sh/docs/devices/direct-connections/';
/** The first Procy client with direct connections. */
export const DIRECT_CLIENT = '0.52.0';

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const boolOrNull = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const oneOf = <T extends string>(all: readonly T[], v: unknown): T | '' => ((all as readonly unknown[]).includes(v) ? v as T : '');

// ---- The path ----

export const PATHS = ['relay', 'direct_first', 'direct'] as const;
export type Path = typeof PATHS[number];
export const parsePath = (v: unknown): Path => oneOf(PATHS, v) || 'relay';

export const pathLabel = (p: Path): string => ({
	relay: t('Through the Procy server'),
	direct_first: t('Directly when possible'),
	direct: t('Only directly'),
})[p];
export const pathHelp = (p: Path): string => ({
	relay: t('Works on every network that lets the devices reach Procy.'),
	direct_first: t('The two ends exchange the data without the server in between. Where their networks don’t allow it, it goes through the Procy server.'),
	direct: t('The data never goes through the Procy server. Where the networks don’t allow a direct connection, there is none.'),
})[p];

// ---- A device ----

export const CHECK_RESULTS = ['ready', 'depends', 'unavailable', 'unknown'] as const;
export type CheckResult = typeof CHECK_RESULTS[number];
export interface DirectCheck {
	result: CheckResult;
	/** As the server has it; '' for none. */
	reason: string;
	detail: string;
	program: boolean | null;
	stun: boolean | null;
	samePort: boolean | null;
	portReached: boolean | null;
	checkedAt: string;
}
export interface DirectWebTunnel {
	name: string;
	target: string;
	enabled: boolean;
	programGroup: string;
	path: Path;
	/** The ID of the application that set it up; '' when an administrator did. */
	application: string;
}

export const DIRECT_STATES = ['works', 'depends', 'unlikely', 'unknown'] as const;
export type DirectState = typeof DIRECT_STATES[number];
/** What to expect of direct connections with a device, by its checks and the last connections (GET /direct-status). */
export interface DirectOutlook {
	state: DirectState;
	reason: string;
	checkedAt: string;
	lastDirectAt: string;
}
export interface DirectForwarded { udpPort: number; outsidePort: number; outsideAddresses: string[] }

/** One device: its tunnel from web pages, its forwarded port, and how it is. */
export interface DirectDevice {
	clientId: string;
	clientName: string;
	connected: boolean;
	supported: boolean;
	/** Its Procy client also takes web pages through the server. */
	relayable: boolean;
	outlook: DirectOutlook | null;
	tunnel: DirectWebTunnel | null;
	forwarded: DirectForwarded | null;
	check: DirectCheck;
	/** Web pages that are connected now. */
	browsers: number;
	/** Where the program on the device finds the secret; '' before the device said it. */
	programFile: string;
	updatedAt: string;
	updatedBy: string;
}

export const parseCheck = (raw: unknown): DirectCheck => {
	const o = obj(raw) ?? {};
	const at = str(o.checked_at);
	return {
		result: oneOf(CHECK_RESULTS, o.result) || 'unknown', reason: str(o.reason), detail: str(o.detail), program: boolOrNull(o.program),
		stun: boolOrNull(o.stun), samePort: boolOrNull(o.same_port), portReached: boolOrNull(o.port_reached), checkedAt: at.startsWith('0001') ? '' : at,
	};
};

const timeOf = (v: unknown): string => (str(v).startsWith('0001') ? '' : str(v));
export const parseOutlook = (raw: unknown): DirectOutlook | null => {
	const o = obj(raw);
	return o ? { state: oneOf(DIRECT_STATES, o.state) || 'unknown', reason: str(o.reason), checkedAt: timeOf(o.checked_at), lastDirectAt: timeOf(o.last_direct_at) } : null;
};
/** GET /direct-status: by device. Devices that don't use direct connections aren't there. */
export const parseDirectStatus = (raw: unknown): Record<string, DirectOutlook> => {
	const data = obj(raw)?.data;
	return Object.fromEntries((Array.isArray(data) ? data : []).flatMap((x) => {
		const id = str(obj(x)?.client_id);
		const outlook = parseOutlook(x);
		return id && outlook ? [[id, outlook]] : [];
	}));
};
export const stateLabel = (s: DirectState): string => ({
	works: t('Works directly'),
	depends: t('Directly with some networks'),
	unlikely: t('Goes through Procy'),
	unknown: t('Not checked lately'),
})[s];
const REASONS: Record<string, () => string> = {
	offline: () => t('The device is offline.'),
	update_needed: () => t('Its Procy client is too old for direct connections.'),
	refused_by_device: () => t('The config of its Procy client doesn’t allow it.'),
	device: () => t('Its Procy client reported an error.'),
	no_answer: () => t('It didn’t answer the last check.'),
	mixed: () => t('Some of the last connections were made directly, others weren’t.'),
	failed: () => t('The last direct connection couldn’t be made.'),
	device_udp: () => t('Its network blocks UDP.'),
	network: () => t('Its router is a strict one, so it depends on the network at the other end.'),
};
/** Why, and since when that is known: one sentence each. `ago` writes a time as "5 minutes ago". */
export const outlookDetails = (o: DirectOutlook, ago: (iso: string) => string): string[] => [
	...(REASONS[o.reason] ? [REASONS[o.reason]!()] : []),
	...(o.lastDirectAt ? [t('Last connected directly {time}.', { time: ago(o.lastDirectAt) })] : []),
	...(o.checkedAt ? [t('Checked {time}.', { time: ago(o.checkedAt) })] : []),
];

export const parseDirectDevice = (raw: unknown): DirectDevice | null => {
	const o = obj(raw);
	const clientId = str(o?.client_id);
	if (!o || !clientId) return null;
	const web = obj(o.tunnel);
	const port = obj(o.forwarded);
	const state = obj(o.state);
	return {
		clientId, clientName: str(o.client_name) || clientId, connected: o.connected === true, supported: o.supported === true,
		relayable: o.relayable === true, outlook: parseOutlook(o.outlook),
		tunnel: web
			? {
					name: str(web.name) || str(web.target), target: str(web.target), enabled: web.enabled === true, programGroup: str(web.program_group),
					path: oneOf(PATHS, web.path) || 'direct', application: str(web.application),
				}
			: null,
		forwarded: port && num(port.udp_port)
			? { udpPort: num(port.udp_port), outsidePort: num(port.outside_port), outsideAddresses: strings(port.outside_addresses) }
			: null,
		check: parseCheck(o.check),
		browsers: o.connected === true ? num(state?.browsers) : 0,
		programFile: str(state?.program_file),
		updatedAt: str(o.updated_at), updatedBy: str(o.updated_by),
	};
};

/** The devices of GET /direct-tunnels, or null when the answer isn't a list of them. */
export const parseDirectDevices = (raw: unknown): DirectDevice[] | null => {
	const data = obj(raw)?.data;
	return Array.isArray(data) ? data.map(parseDirectDevice).filter((d): d is DirectDevice => !!d) : null;
};

/** A device with a tunnel from web pages. */
export type WebTunnel = DirectDevice & { tunnel: DirectWebTunnel };
export const hasWebTunnel = (d: DirectDevice): d is WebTunnel => !!d.tunnel;

export type DirectTone = 'ok' | 'neutral' | 'warn' | 'danger';
export interface DirectStatusText { label: string; tone: DirectTone; detail: string; todo: string }

const detailOf = (s: string): string => {
	const text = s.trim();
	return text && !/[.!?]$/.test(text) ? `${text}.` : text;
};

/** What the last check says, and what to do about it. */
export const checkText = (d: Pick<DirectDevice, 'clientName' | 'check' | 'forwarded'>): DirectStatusText => {
	const { result, reason } = d.check;
	const device = d.clientName;
	const detail = detailOf(d.check.detail);
	const say = (label: string, tone: DirectTone, todo: string, own = detail): DirectStatusText => ({ label, tone, detail: own, todo });
	switch (reason) {
		case 'offline': return say(t('{name} is offline', { name: device }), 'warn', t('Check that the device is on and that its Procy client is running.'));
		case 'not_set_up': return say(t('Turned off'), 'neutral', '');
		case 'update_needed': return say(t('{name} needs an update', { name: device }), 'warn', t('Update the Procy client on {name} to {version} or newer.', { name: device, version: DIRECT_CLIENT }));
		case 'refused_by_device': return say(t('{name} doesn’t allow it', { name: device }), 'warn', t('The config of the Procy client on {name} doesn’t allow this port (tunnel_allowed), or takes no connections from the server.', { name: device }));
		case 'no_keys': return say(t('No key yet'), 'warn', t('Add the public key that your application signs with, on the Organization page.'));
		case 'program': return say(t('The program doesn’t answer'), 'danger', t('Nothing takes connections on this port of {name}. Start the program, or correct the port.', { name: device }));
		case 'device': return say(t('Not working on {name}', { name: device }), 'danger', t('Look in the log of the Procy client on {name}.', { name: device }));
		case 'device_udp': return say(t('UDP is blocked at {name}', { name: device }), 'danger', t('No answer from the internet over UDP. Ask whoever runs the network of {name} to allow outgoing UDP, or to forward a UDP port to it.', { name: device }));
		case 'port_not_reached': return say(t('The forwarded port isn’t reached'), 'warn', t('Procy couldn’t reach the forwarded port from outside. Check the rule on the router, and the firewall of {name}.', { name: device }));
		case 'network': return say(t('Depends on the network'), 'warn', d.forwarded || d.check.samePort !== false
			? t('Most people and devices get through; some networks don’t allow it.')
			: t('The router at {name} is a strict one: people at home usually get through, people in many company networks don’t. A UDP port that the router forwards to {name} solves it.', { name: device }));
		case 'not_checked': return say(t('Not checked yet'), 'neutral', '');
		case 'no_answer': return say(t('Not known'), 'neutral', t('{name} didn’t answer the check. Try again in a moment.', { name: device }));
	}
	switch (result) {
		case 'ready': return say(t('Ready'), 'ok', '');
		case 'depends': return say(t('Depends on the network'), 'warn', '');
		case 'unavailable': return say(t('Not working'), 'danger', '');
		default: return say(t('Not known'), 'neutral', '');
	}
};

/**
 * Whether direct connections get to the device whatever they are for: what the check says about its network, without
 * what only a tunnel from web pages needs.
 */
export const networkText = (d: DirectDevice): DirectStatusText => {
	const { reason, stun, samePort, portReached } = d.check;
	const as = (result: CheckResult, why: string) => checkText({ ...d, check: { ...d.check, result, reason: why, detail: why === reason ? d.check.detail : '' } });
	if (!d.connected) return as('unavailable', 'offline');
	if (!d.supported) return as('unavailable', 'update_needed');
	if (['refused_by_device', 'device', 'no_answer'].includes(reason)) return checkText(d);
	if (portReached) return as('ready', '');
	if (stun === false) return as('depends', 'device_udp');
	if (portReached === false) return as('depends', 'port_not_reached');
	if (samePort) return as('ready', '');
	return stun ? as('depends', 'network') : as('unknown', 'not_checked');
};

/** The status of a tunnel from web pages. */
export const webTunnelStatus = (d: WebTunnel): DirectStatusText => (d.tunnel.enabled ? checkText(d) : { label: t('Turned off'), tone: 'neutral', detail: '', todo: t('No web page can connect until the tunnel is turned on.') });

export const browsersText = (n: number): string => tn('{n} web page connected', '{n} web pages connected', n);

/** "UDP 7650", or "UDP 7650, from port 443 outside" */
export const forwardedText = (f: DirectForwarded): string => {
	const port = f.outsidePort && f.outsidePort !== f.udpPort
		? t('UDP port {outside} outside to port {port} of the device', { outside: String(f.outsidePort), port: String(f.udpPort) })
		: t('UDP port {port}', { port: String(f.udpPort) });
	return f.outsideAddresses.length ? `${port} (${new Intl.ListFormat(intlLocale('en-US'), { type: 'unit' }).format(f.outsideAddresses)})` : port;
};

// ---- The form of a tunnel from web pages ----

export interface WebForm { clientId: string; name: string; port: string; programGroup: string; path: Path; enabled: boolean }
export type WebFormErrors = Partial<Record<keyof WebForm, string>>;
export const emptyWebForm = (): WebForm => ({ clientId: '', name: '', port: '', programGroup: '', path: 'direct_first', enabled: true });

const LOOPBACK = /^(?:(127(?:\.\d{1,3}){3})|\[(::1)\]):(\d{1,5})$/;
/** The form has only a port; a loopback address other than 127.0.0.1 is written with it. */
const portText = (target: string): string => target.replace(/^127\.0\.0\.1:/, '');
export const formOfWeb = (d: WebTunnel): WebForm => ({
	clientId: d.clientId, name: d.tunnel.name, port: portText(d.tunnel.target), programGroup: d.tunnel.programGroup, path: d.tunnel.path, enabled: d.tunnel.enabled,
});
const isPort = (s: string): boolean => /^\d{1,5}$/.test(s) && Number(s) >= 1 && Number(s) <= 65535;

/** The address on the device, or '' when the text isn't a port or a loopback address with one. */
export const targetOfPort = (text: string): string => {
	const s = text.trim().replace(/^localhost:/i, '127.0.0.1:');
	if (isPort(s)) return `127.0.0.1:${Number(s)}`;
	const m = LOOPBACK.exec(s);
	return m && isPort(m[3]!) && (!m[1] || m[1].split('.').every(x => Number(x) <= 255)) ? s : '';
};

/** What usually listens on a port that nobody should open to web pages by mistake; '' for others. */
export const riskyPort = (text: string): string => {
	const port = Number(/(\d+)$/.exec(targetOfPort(text))?.[1] ?? 0);
	return ({
		22: 'SSH', 23: 'Telnet', 25: 'SMTP', 111: 'RPC', 135: 'Windows RPC', 139: 'SMB', 445: 'SMB', 1433: 'SQL Server', 1521: 'Oracle', 2375: 'Docker', 3306: 'MySQL',
		3389: 'RDP', 5432: 'PostgreSQL', 5900: 'VNC', 5985: 'WinRM', 5986: 'WinRM', 6379: 'Redis', 9200: 'Elasticsearch', 11211: 'memcached', 27017: 'MongoDB',
	} as Record<number, string>)[port] ?? '';
};

export const checkWebForm = (f: WebForm): WebFormErrors => {
	const errors: WebFormErrors = {};
	if (!f.clientId) errors.clientId = t('Choose a device.');
	const name = f.name.trim();
	if (!name) errors.name = t('Give the tunnel a name.');
	else if ([...name].length > 100) errors.name = t('Use at most {n} characters.', { n: 100 });
	if (!f.port.trim()) errors.port = t('Enter a port.');
	else if (!targetOfPort(f.port)) errors.port = t('Enter a port from 1 to 65535. It is always on the device itself.');
	if (f.programGroup.trim().length > 256) errors.programGroup = t('Use at most {n} characters.', { n: 256 });
	return errors;
};
export interface DirectDeviceInput {
	tunnel?: { name: string; target: string; enabled: boolean; program_group: string; path: Path } | null;
	forwarded?: { udp_port: number; outside_port?: number; outside_addresses?: string[] } | null;
}
export const inputOfWeb = (f: WebForm): DirectDeviceInput => ({ tunnel: { name: f.name.trim(), target: targetOfPort(f.port), enabled: f.enabled, program_group: f.programGroup.trim(), path: f.path } });
export const webTurned = (d: WebTunnel, enabled: boolean): DirectDeviceInput => ({ tunnel: { name: d.tunnel.name, target: d.tunnel.target, enabled, program_group: d.tunnel.programGroup, path: d.tunnel.path } });

// ---- The form of a forwarded port ----

export interface PortForm { udpPort: string; outsidePort: string; addresses: string }
export type PortFormErrors = Partial<Record<keyof PortForm, string>>;
export const formOfPort = (f: DirectForwarded | null): PortForm => ({
	udpPort: f ? String(f.udpPort) : '', outsidePort: f?.outsidePort && f.outsidePort !== f.udpPort ? String(f.outsidePort) : '', addresses: f?.outsideAddresses.join('\n') ?? '',
});
const splitList = (s: string): string[] => s.split(/[\s,]+/).filter(Boolean);
const isAddress = (s: string): boolean => {
	if (!s.includes(':')) return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(p => Number(p) <= 255) && !/^(127\.|0\.|22[4-9]\.|23\d\.)/.test(s);
	try {
		return !['[::]', '[::1]'].includes(new URL(`http://[${s}]/`).hostname);
	}
	catch {
		return false;
	}
};
export const checkPortForm = (f: PortForm): PortFormErrors => {
	const errors: PortFormErrors = {};
	if (!isPort(f.udpPort.trim())) errors.udpPort = t('Use a number from 1 to 65535.');
	if (f.outsidePort.trim() && !isPort(f.outsidePort.trim())) errors.outsidePort = t('Use a number from 1 to 65535.');
	const addresses = splitList(f.addresses);
	const wrong = addresses.find(a => !isAddress(a));
	if (wrong) errors.addresses = t('{address} isn’t an IP address of a site.', { address: wrong });
	else if (addresses.length > 8) errors.addresses = t('Use at most {n} addresses.', { n: 8 });
	return errors;
};
export const inputOfPort = (f: PortForm): DirectDeviceInput => {
	const port = Number(f.udpPort.trim());
	const outside = Number(f.outsidePort.trim());
	const addresses = splitList(f.addresses);
	return { forwarded: { udp_port: port, ...(outside && outside !== port ? { outside_port: outside } : {}), ...(addresses.length ? { outside_addresses: addresses } : {}) } };
};

// ---- The organization ----

export interface DirectKey { id: string; key: string }
/** A program that an administrator approved to set up its tunnels itself. */
export interface DirectApplication {
	id: string;
	name: string;
	keys: DirectKey[];
	origins: string[];
	/** The addresses on devices that it may set tunnels to. */
	targets: string[];
	/** 'direct', or 'direct_first': its data may go through the server too. */
	path: Path;
	enabled: boolean;
	approvedAt: string;
	approvedBy: string;
}
export interface OrgDirect {
	keys: DirectKey[];
	applications: DirectApplication[];
	/** Pages that may ask, as "https://app.example.com". */
	origins: string[];
	procyPath: Path;
	/** Where pages send their offers, below the server's address. */
	path: string;
	stunServers: string[];
	updatedAt: string;
	updatedBy: string;
}
const parseKeys = (raw: unknown): DirectKey[] => (Array.isArray(raw) ? raw : []).flatMap((k) => {
	const x = obj(k);
	return x && str(x.id) ? [{ id: str(x.id), key: str(x.key) }] : [];
});
const parseApplication = (raw: unknown): DirectApplication[] => {
	const o = obj(raw);
	if (!o || !str(o.id)) return [];
	return [{
		id: str(o.id), name: str(o.name) || str(o.id), keys: parseKeys(o.keys), origins: strings(o.origins), targets: strings(o.targets),
		path: oneOf(PATHS, o.path) || 'direct', enabled: o.enabled === true, approvedAt: timeOf(o.approved_at), approvedBy: str(o.approved_by),
	}];
};
export const parseOrgDirect = (raw: unknown): OrgDirect | null => {
	const o = obj(obj(raw)?.data);
	if (!o || !Array.isArray(o.keys)) return null;
	return {
		keys: parseKeys(o.keys), applications: (Array.isArray(o.applications) ? o.applications : []).flatMap(parseApplication),
		origins: strings(o.origins), procyPath: parsePath(o.procy_path), path: str(o.path), stunServers: strings(o.stun_servers),
		updatedAt: str(o.updated_at), updatedBy: str(o.updated_by),
	};
};

/** A public Ed25519 key as the API takes it: 32 bytes in base64url. Takes base64 and a PEM block too. '' when it is none. */
export const publicKeyOf = (text: string): string => {
	const pem = /-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----/.exec(text);
	const b64 = (pem?.[1] ?? text).replace(/\s+/g, '').replaceAll('-', '+').replaceAll('_', '/').replace(/=+$/, '');
	let bytes: string;
	try {
		bytes = atob(b64);
	}
	catch {
		return '';
	}
	// what comes before the 32 bytes in a PEM block (RFC 8410)
	const head = '\x30\x2a\x30\x05\x06\x03\x2b\x65\x70\x03\x21\x00';
	const key = bytes.startsWith(head) ? bytes.slice(head.length) : bytes;
	return key.length === 32 ? btoa(key).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') : '';
};

/** "https://App.example.com/page" → "https://app.example.com"; '' when it is no page's address. */
export const originOf = (text: string): string => {
	const s = text.trim();
	try {
		const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
		return s && !u.host.includes('*') && !u.username && (u.hostname.includes('.') || u.hostname === 'localhost' || u.hostname.startsWith('[')) ? u.origin : '';
	}
	catch {
		return '';
	}
};

/**
 * Sessions in the user's own SSH or remote desktop app: a tunnel to the device for this address only, the saved
 * username, and what to say when it doesn't work. Pure helpers with the API passed in, tested in
 * tests/ownApp.test.ts; composables/useOwnApp.ts puts them to work.
 */
import { apiErrorTitle } from './apiError.ts';
import { httpStatusOf } from './apiStatus.ts';
import { apiErrorCode, billingErrorMessage } from './billing.ts';
import { accountName, DEFAULT_PORT } from './credentials.ts';
import { t, tn } from './i18n.ts';
import { isDeviceHost } from './shareAddress.ts';
import { isOpenToAny } from './tunnelActivity.ts';
import type { Credential, Tunnel, TunnelPayload } from '../types';

export type SessionKind = 'ssh' | 'rdp';
/** Where a session opens: in the browser, or in an app on the user's computer or phone. */
export type SessionMethod = 'browser' | 'app';

/** Tunnels close after this many minutes without a connection. */
export const IDLE_MINUTES = 5;

export const appName = (kind: SessionKind): string => (kind === 'rdp' ? t('remote desktop app') : t('SSH app'));

/** The way a click opens a session: the preferred one, else the other, else null. Anything but 'app' is the default. */
export const sessionMethod = (prefer: unknown, offered: { browser: boolean; app: boolean }): SessionMethod | null => {
	if (offered.app && (prefer === 'app' || !offered.browser)) return 'app';
	return offered.browser ? 'browser' : null;
};

// ---- Addresses ----

/** An IPv4 address written as IPv6 (::ffff:1.2.3.4) in its usual form. */
export const normalizeIp = (ip: string | null | undefined): string => (ip ?? '').trim().replace(/^::ffff:(?=\d+\.)/i, '');

const ipv4Number = (ip: string): number | null => {
	const parts = ip.split('.');
	if (parts.length !== 4 || parts.some(p => !/^\d{1,3}$/.test(p) || Number(p) > 255)) return null;
	return parts.reduce((n, p) => n * 256 + Number(p), 0);
};

/** Whether an access list names this IPv4 address. A tunnel open to everyone has no list, so: no. */
export const aclIncludes = (acl: string | null | undefined, ip: string): boolean => {
	const address = ipv4Number(ip);
	if (address === null || isOpenToAny(acl)) return false;
	return (acl ?? '').split(',').some((entry) => {
		const [base = '', bits = '32'] = entry.trim().split('/');
		const network = ipv4Number(base);
		if (network === null || !/^\d{1,2}$/.test(bits) || Number(bits) > 32) return false;
		const size = 2 ** (32 - Number(bits));
		return Math.floor(network / size) === Math.floor(address / size);
	});
};

/**
 * A tunnel to this port of the device that lets `ip` in, the one for `ip` alone first. Others are never used:
 * the app would be turned away, or the device would be open to more people than the user was told.
 * One that closes at a fixed time could cut the session short, so it only counts with `anyLifetime`.
 */
export const reusableTunnel = (
	tunnels: Tunnel[] | null | undefined,
	{ port, ip, anyLifetime = false }: { port: number; ip: string; anyLifetime?: boolean },
): Tunnel | undefined => {
	const usable = (tunnels ?? []).filter(t => isDeviceHost(t.rhost) && Number(t.rport) === port
		&& (t.protocol || 'tcp').split('+').includes('tcp') && !t.http_proxy && !t.tunnel_url
		&& (anyLifetime || !t.auto_close) && aclIncludes(t.acl, ip));
	return usable.find(t => t.acl === ip) ?? usable[0];
};

/** Who can use the tunnel and when it closes. */
export const tunnelAccessText = (tunnel: Pick<Tunnel, 'acl' | 'idle_timeout_minutes'>, ip: string): string => {
	const who = tunnel.acl === ip
		? t('Only your current address, {ip}, can connect.', { ip })
		: t('These addresses can connect: {addresses}. Yours is {ip}.', { addresses: tunnel.acl, ip });
	const minutes = tunnel.idle_timeout_minutes;
	// i18n-ignore -- two sentences
	return minutes > 0 ? `${who} ${tn('The tunnel closes after {n} minute without a connection.', 'The tunnel closes after {n} minutes without a connection.', minutes)}` : who;
};

// ---- Usernames ----

/** A username that can go to an app, or ''. A leading "-" reads as an option, a line break as another .rdp setting. */
export const usableUsername = (name: string | null | undefined): string => {
	const trimmed = (name ?? '').trim();
	// eslint-disable-next-line no-control-regex
	return trimmed.startsWith('-') || /[\u0000-\u001f\u007f]/.test(trimmed) ? '' : trimmed;
};

/** What the user typed instead of a saved username. It counts until the saved one changes. */
export interface RememberedUsername { saved: string; used: string }

export const chooseUsername = (saved: string, remembered?: RememberedUsername, lastUsed = ''): string =>
	(remembered?.used && remembered.saved === saved ? remembered.used : saved || lastUsed);

/** The command for a terminal. Saved usernames are other people's input: unusual ones are quoted. */
export const sshCommandLine = (host: string, port: string | number, user: string): string => {
	const quoted = /^[\w.@+][\w.@+-]*$/.test(user) ? user : `'${user.replace(/'/g, '\'\\\'\'')}'`;
	return `ssh -p ${port} ${user ? `${quoted}@` : ''}${host}`;
};

// ---- The procy command ----

/** How to install procy and what its commands do. */
export const PROCY_DOCS_URL = 'https://procy.sh/docs/remote-access/connecting-with-procy/';

/** Plain in Bash and PowerShell alike. A leading @ would be splatting in PowerShell, a leading - an option. */
const BOTH_PLAIN = /^[\w.][\w.-]*$/;

/**
 * One argument written so that Bash and PowerShell both pass it on unchanged, or null. Single quotes keep everything
 * in both, but PowerShell ends them at typographic quotes too; double quotes then, if nothing in them is special.
 */
const bothShellsWord = (word: string): string | null => {
	// eslint-disable-next-line no-control-regex
	if (!word || /[\u0000-\u001f\u007f]/.test(word)) return null;
	if (BOTH_PLAIN.test(word)) return word;
	if (!/['‘-‛]/.test(word)) return `'${word}'`;
	if (!/["$`\\!%“-„]/.test(word)) return `"${word}"`;
	return null;
};

/**
 * The procy command that opens this session in the user's own app, the same in a terminal on Linux, macOS and
 * Windows. A device name that can't be written for both shells is replaced by the id; null if neither can.
 */
export const procyCommand = (kind: SessionKind, name: string, { id, port }: { id?: string; port?: number } = {}): string | null => {
	const device = bothShellsWord(name) ?? (id ? bothShellsWord(id) : null);
	if (!device) return null;
	const end = device.startsWith('-') || device.startsWith('\'-') || device.startsWith('"-') ? '-- ' : '';
	const extra = kind === 'rdp' && port && port !== DEFAULT_PORT.rdp ? ` ${port}` : '';
	return `procy ${kind} ${end}${device}${extra}`;
};

/** `procy forward DEVICE PORT`, written for both shells as procyCommand is; null if the device can't be named. */
export const procyForwardCommand = (name: string, port: number, { id }: { id?: string } = {}): string | null => {
	const device = bothShellsWord(name) ?? (id ? bothShellsWord(id) : null);
	if (!device || !Number.isInteger(port) || port < 1 || port > 65535) return null;
	const end = device.startsWith('-') || device.startsWith('\'-') || device.startsWith('"-') ? '-- ' : '';
	return `procy forward ${end}${device} ${port}`;
};

// ---- Opening the tunnel ----

export interface TunnelApi {
	/** The address the server sees this browser at. */
	ip: () => Promise<string>;
	tunnels: (clientId: string) => Promise<Tunnel[]>;
	/** Saved sign-ins, the default first; empty where the server has none. */
	credentials: (clientId: string) => Promise<Credential[]>;
	/** The username of an older ssh-user entry, or ''. */
	sshUsername: (clientId: string) => Promise<string>;
	createTunnel: (clientId: string, payload: TunnelPayload) => Promise<Tunnel>;
}

export interface DeviceRef { id: string; name?: string }

export interface ReadyTunnel {
	tunnel: Tunnel;
	ip: string;
	/** The saved username, or ''. */
	username: string;
}

export type OwnAppErrorCode = 'ipv6' | 'no_ip' | 'unavailable';

export class OwnAppError extends Error {
	code: OwnAppErrorCode;
	constructor(code: OwnAppErrorCode) {
		super(code);
		this.code = code;
	}
}

/** The first saved sign-in for the device itself, not for a machine on its network. The default comes first. */
export const deviceCredential = (list: Credential[], kind: SessionKind): Credential | undefined =>
	list.find(c => c.type === kind && isDeviceHost(c.settings?.host));

/** The saved username and port for the device itself. Not knowing them is no reason to stop. */
const signInOf = async (api: TunnelApi, clientId: string, kind: SessionKind): Promise<{ username: string; port: number }> => {
	const list = await api.credentials(clientId).catch(() => []);
	const credential = deviceCredential(list, kind);
	if (credential) {
		return {
			username: usableUsername(kind === 'rdp' ? accountName(credential) : credential.username),
			port: credential.settings?.port || DEFAULT_PORT[kind],
		};
	}
	const username = kind === 'ssh' ? await api.sshUsername(clientId).catch(() => '') : '';
	return { username: usableUsername(username), port: DEFAULT_PORT[kind] };
};

const EXISTS = ['ERR_CODE_TUNNEL_TO_PORT_EXIST', 'ERR_CODE_TUNNEL_EXIST'];

const openTunnel = async (api: TunnelApi, clientId: string, kind: SessionKind): Promise<ReadyTunnel> => {
	const [address, { username, port }, tunnels] = await Promise.all([
		api.ip(), signInOf(api, clientId, kind), api.tunnels(clientId),
	]);
	const ip = normalizeIp(address);
	if (!ip) throw new OwnAppError('no_ip');
	// Tunnels listen on IPv4 only.
	if (ipv4Number(ip) === null) throw new OwnAppError('ipv6');

	const existing = reusableTunnel(tunnels, { port, ip });
	if (existing) return { tunnel: existing, ip, username };
	try {
		const tunnel = await api.createTunnel(clientId, {
			'remote': String(port), 'scheme': kind, 'acl': ip, 'protocol': 'tcp', 'idle-timeout-minutes': IDLE_MINUTES,
		});
		return { tunnel, ip, username };
	}
	catch (err) {
		if (!EXISTS.includes(apiErrorCode(err))) throw err;
		const other = reusableTunnel(await api.tunnels(clientId), { port, ip, anyLifetime: true });
		if (!other) throw err;
		return { tunnel: other, ip, username };
	}
};

/** Opens or finds the tunnel. Asked again while it is still at it, as by a double click, it gives the same answer. */
export const createTunnelOpener = (api: TunnelApi) => {
	const underWay = new Map<string, Promise<ReadyTunnel>>();
	return (device: DeviceRef, kind: SessionKind): Promise<ReadyTunnel> => {
		if (!device.id) return Promise.reject(new Error('no device'));
		const key = `${kind}|${device.id}`;
		const running = underWay.get(key);
		if (running) return running;
		const started = openTunnel(api, device.id, kind).finally(() => underWay.delete(key));
		underWay.set(key, started);
		return started;
	};
};

// ---- Problems ----

export interface Problem { title: string; text: string }

/** Why it didn't work, and what helps. */
export const problemText = (err: unknown, { kind, deviceName }: { kind: SessionKind; deviceName: string }): Problem => {
	const code = err instanceof OwnAppError ? err.code : apiErrorCode(err);
	const title = apiErrorTitle(err);
	const status = httpStatusOf(err);
	const billing = billingErrorMessage(code);

	if (billing) return { title: t('Tunnels are paused for your organization'), text: billing };
	if (code === 'unavailable') {
		return { title: t('No tunnels on this server'), text: t('This server doesn’t offer tunnels that your own apps can connect to. Its administrator can turn them on.') };
	}
	if (code === 'ipv6') {
		return { title: t('Your connection uses IPv6'), text: t('Tunnels work with IPv4 addresses only. Connect over a network with IPv4, or open the tunnel yourself on the device’s Tunnels tab.') };
	}
	if (code === 'no_ip') {
		return { title: t('Your address is unknown'), text: t('The server couldn’t tell which address you connect from, so the tunnel can’t be limited to it.') };
	}
	if (code === 'ERR_CODE_REMOTE_PORT_NOT_OPEN') {
		return kind === 'rdp'
			? { title: t('Remote desktop doesn’t answer'), text: t('Turn on Remote Desktop on {device}. If it uses another port, save that port with the remote desktop credential on the device’s Meta-data tab.', { device: deviceName }) }
			: { title: t('SSH doesn’t answer'), text: t('{device} has no SSH server running on this port. If it uses another port, save that port with the SSH credential on the device’s Meta-data tab.', { device: deviceName }) };
	}
	if (/no ports available/i.test(title)) {
		return { title: t('The server has no free port'), text: t('All its tunnel ports are in use. Close tunnels nobody needs on the Tunnels page, or try again in a few minutes.') };
	}
	if (/not allowed by client/i.test(title)) {
		return { title: t('The device doesn’t allow this tunnel'), text: t('The settings of the Procy client on {device} (tunnel_allowed in rport.conf) don’t include this port.', { device: deviceName }) };
	}
	if (/paused/i.test(title)) {
		return { title: t('{device} is paused', { device: deviceName }), text: t('The server doesn’t open tunnels to a paused device.') };
	}
	if (status === 404 || /not connected/i.test(title)) {
		return { title: t('{device} is offline', { device: deviceName }), text: t('Try again when the device is connected.') };
	}
	if (status === 403) {
		return { title: t('You can’t open tunnels to this device'), text: t('You need the tunnels permission and access to the device. Ask an administrator of your organization.') };
	}
	if (!status && !title) {
		return { title: t('Can’t reach the server'), text: t('Check your internet connection and try again.') };
	}
	return { title: t('The tunnel couldn’t be opened'), text: title || t('The server reported an error. Try again.') };
};

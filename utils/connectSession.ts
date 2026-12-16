/** Addresses of the session page (pages/connect/[id].vue), and who is offered which session. */
import { platformOf, type DeviceLike } from './deviceList.ts';

const CONNECT_PREFIX = '/connect/';

/** What a session's address can say. Never a username or password: addresses end up in histories and logs. */
export interface SessionTarget {
	credentialId?: number;
	/** One of the user's own SSH keys. */
	keyId?: number;
	host?: string;
	port?: number;
	/** Ask for the target and sign-in first ("Other connection…"). */
	other?: boolean;
}

export const connectPath = (deviceId: string, target: SessionTarget = {}, type: 'ssh' | 'rdp' = 'ssh'): string => {
	const q = new URLSearchParams({ type });
	if (target.credentialId) q.set('credential', String(target.credentialId));
	if (target.keyId) q.set('key', String(target.keyId));
	if (target.host) q.set('host', target.host);
	if (target.port) q.set('port', String(target.port));
	if (target.other) q.set('other', '1');
	return `${CONNECT_PREFIX}${encodeURIComponent(deviceId)}?${q.toString()}`;
};

const one = (v: unknown): string => {
	const s = Array.isArray(v) ? v[0] : v;
	return typeof s === 'string' ? s.trim() : '';
};

export const parsePort = (v: unknown): number | undefined => {
	const s = typeof v === 'number' ? String(v) : one(v);
	if (!/^\d{1,5}$/.test(s)) return undefined;
	const n = Number(s);
	return n >= 1 && n <= 65535 ? n : undefined;
};

export const targetFromQuery = (query: Record<string, unknown>): SessionTarget => {
	const id = (v: unknown) => (/^\d+$/.test(one(v)) ? Number(one(v)) : undefined);
	const target: SessionTarget = {
		credentialId: id(query.credential),
		keyId: id(query.key),
		host: one(query.host) || undefined,
		port: parsePort(query.port),
		other: one(query.other) === '1' || undefined,
	};
	return Object.fromEntries(Object.entries(target).filter(([, v]) => v !== undefined));
};

export const isConnectPath = (path: string): boolean =>
	path.toLowerCase().startsWith(CONNECT_PREFIX) && path.length > CONNECT_PREFIX.length;

/** Where this tab keeps the session of an address, so a reload finds it. Another target is another session. */
export const sessionStorageKey = (deviceId: string, target: SessionTarget, type: 'ssh' | 'rdp' = 'ssh'): string =>
	[type === 'rdp' ? 'procy-desktop' : 'procy-session', deviceId, target.credentialId ?? '', target.host ?? '', target.port ?? '', ...(target.keyId ? [`key${target.keyId}`] : [])].join('|');

/**
 * What a device's main button opens: a remote desktop on Windows, where few devices run an SSH server, else a
 * terminal. A device page starts with an empty device; without its id there is nothing to open yet.
 */
export const mainSessionKind = (device: Partial<DeviceLike> | null | undefined): 'ssh' | 'rdp' | null => {
	if (!device?.id) return null;
	return platformOf(device as DeviceLike) === 'windows' ? 'rdp' : 'ssh';
};

/** Whether a device offers a kind of session: the one of its platform always, the other with a credential for it. */
export const offersSession = (main: 'ssh' | 'rdp' | null, kind: 'ssh' | 'rdp', saved: boolean): boolean => main === kind || saved;

/** What "Other connection…" starts with. On Windows never SSH, unless the device has a credential for it. */
export const otherConnection = (main: 'ssh' | 'rdp' | null, savedSsh: boolean, desktopInBrowser: boolean): 'ssh' | 'rdp' | null => {
	if (main !== 'rdp') return main;
	if (desktopInBrowser) return 'rdp';
	return savedSsh ? 'ssh' : null;
};

/**
 * Tunnels between devices in device profiles (`tunnels` of /device-profiles; server/deviceprofiles/tunnels.go): each device
 * of a profile gets a tunnel of its own, with the same devices at the other end. The form with the checks of a tunnel's
 * (utils/doors.ts), and what became of each tunnel on each device. Pure helpers, tested in tests/profileTunnels.test.ts.
 */
import { checkDoorForm, joinAddress, listNames, parseIp, sourceText, splitAddress, splitSources, type DoorForm, type DoorFormErrors } from './doors.ts';
import { parsePath, type Path } from './direct.ts';
import { t, tn } from './i18n.ts';

/** The server's limits. */
export const MAX_PROFILE_TUNNELS = 20;
export const MAX_TUNNEL_NAME = 60;
export const MAX_PORT_RANGE = 1000;

/** The private networks: who may connect from a site's network, whatever its size is. */
export const PRIVATE_NETWORKS = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];

export type TunnelDirection = 'from_device' | 'to_device';

/** As the API has it. */
export interface ProfileTunnel {
	/** Made by the server; none for a tunnel that wasn't saved yet. */
	id?: string;
	name: string;
	enabled: boolean;
	direction: TunnelDirection;
	client_ids: string[];
	/** An IP address, or `lan`: each entry device's address on the card of its default route. */
	listen_host: string;
	port: number;
	/** With `to_device`: each device gets a port from `port` to `port_to`. */
	port_to?: number;
	sources: string[];
	target: string;
	/** Not from, or for, a server without direct_connections. */
	path?: Path;
}

export const TUNNEL_PROBLEMS = ['pending', 'no_address', 'no_device', 'listen_used', 'no_port', 'too_many'] as const;
export type TunnelProblem = typeof TUNNEL_PROBLEMS[number];

export interface ProfileTunnelDevice { tunnelId: string; clientId: string; doorId: string; listen: string; problem: TunnelProblem | '' }

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown): string[] => list(v).map(str).filter(Boolean);

export const parseProfileTunnels = (raw: unknown): ProfileTunnel[] => list(raw).flatMap((x): ProfileTunnel[] => {
	const o = obj(x);
	const id = str(o?.id);
	if (!o || !id) return [];
	const portTo = num(o.port_to);
	return [{
		id, name: str(o.name) || id, enabled: o.enabled !== false, direction: o.direction === 'to_device' ? 'to_device' : 'from_device',
		client_ids: strings(o.client_ids), listen_host: str(o.listen_host), port: num(o.port), ...(portTo ? { port_to: portTo } : {}),
		sources: strings(o.sources), target: str(o.target), ...(o.path ? { path: parsePath(o.path) } : {}),
	}];
});

export const parseTunnelDevices = (raw: unknown): ProfileTunnelDevice[] => list(raw).flatMap((x): ProfileTunnelDevice[] => {
	const o = obj(x);
	const tunnelId = str(o?.tunnel_id);
	const clientId = str(o?.client_id);
	if (!o || !tunnelId || !clientId) return [];
	return [{
		tunnelId, clientId, doorId: str(o.door_id), listen: str(o.listen),
		problem: (TUNNEL_PROBLEMS as readonly unknown[]).includes(o.problem) ? o.problem as TunnelProblem : '',
	}];
});

// ---- Words ----

/** Why a device has no tunnel, or not yet the one the profile says. */
export const tunnelProblemText = (p: TunnelProblem): string => {
	switch (p) {
		case 'pending': return t('Being set up');
		case 'no_address': return t('Waiting for the device to say its address. It needs a Procy client of version 0.47.0 or later.');
		case 'no_device': return t('The device at the other end no longer exists. Choose another one.');
		case 'listen_used': return t('Another tunnel uses this address and port.');
		case 'no_port': return t('No port of the range is free.');
		case 'too_many': return t('The entry device has the most tunnels this server allows.');
	}
};

const portsText = (x: ProfileTunnel): string => (x.port_to && x.port_to !== x.port ? `${x.port}–${x.port_to}` : String(x.port));

const listenText = (x: ProfileTunnel): string => (x.listen_host === 'lan'
	? t('its network address, port {port}', { port: portsText(x) })
	: joinAddress(x.listen_host, portsText(x)));

/** The path of a tunnel in one sentence. `names`: the devices at the other end. */
export const tunnelText = (x: ProfileTunnel, names: string[]): string => (x.direction === 'from_device'
	? t('From each device ({listen}) through {devices} to {target}', { listen: listenText(x), devices: listNames(names), target: x.target })
	: t('From {devices} ({listen}) through each device to {target}', { listen: listenText(x), devices: listNames(names), target: x.target }));

/** "2 tunnels: Orders and Printer" */
export const tunnelsText = (tunnels: ProfileTunnel[]): string =>
	tn('{n} tunnel between devices: {names}', '{n} tunnels between devices: {names}', tunnels.length, { names: listNames(tunnels.map(x => x.name)) });

// ---- The form ----

export type ListenChoice = 'lan' | 'loopback' | 'any' | 'address';

export interface TunnelForm {
	id: string;
	name: string;
	enabled: boolean;
	direction: TunnelDirection;
	/** The devices at the other end; '' for a row without one. */
	others: string[];
	listen: ListenChoice;
	/** With `address`. */
	host: string;
	port: string;
	portTo: string;
	sources: string;
	targetHost: string;
	targetPort: string;
	path: Path;
}
export type TunnelFormErrors = Partial<Record<'name' | 'others' | 'moreOthers' | 'host' | 'port' | 'portTo' | 'sources' | 'targetHost' | 'targetPort', string>>;

export const suggestedSources = (listen: ListenChoice): string[] => (listen === 'loopback' ? ['127.0.0.0/8'] : listen === 'address' ? [] : PRIVATE_NETWORKS);

export const emptyTunnelForm = (): TunnelForm => ({
	id: '', name: '', enabled: true, direction: 'from_device', others: [''], listen: 'lan', host: '', port: '', portTo: '',
	sources: suggestedSources('lan').join('\n'), targetHost: '', targetPort: '', path: 'relay',
});

const hostOf = (f: TunnelForm): string => ({ lan: 'lan', loopback: '127.0.0.1', any: '0.0.0.0', address: f.host.trim().replace(/^\[(.*)\]$/, '$1') })[f.listen];

/** The form for the other direction: what fits the entry of one doesn't fit the other's. */
export const turned = (f: TunnelForm, direction: TunnelDirection): TunnelForm => {
	if (f.direction === direction) return f;
	const listen: ListenChoice = direction === 'from_device' ? 'lan' : 'loopback';
	return { ...f, direction, listen, host: '', portTo: '', sources: suggestedSources(listen).join('\n') };
};

export const formOfTunnel = (x: ProfileTunnel): TunnelForm => {
	const target = splitAddress(x.target);
	const listen: ListenChoice = x.listen_host === 'lan' ? 'lan' : x.listen_host === '127.0.0.1' ? 'loopback' : x.listen_host === '0.0.0.0' ? 'any' : 'address';
	return {
		id: x.id ?? '', name: x.name, enabled: x.enabled, direction: x.direction, others: x.client_ids.length ? [...x.client_ids] : [''], listen,
		host: listen === 'address' ? x.listen_host : '', port: String(x.port), portTo: x.port_to && x.port_to !== x.port ? String(x.port_to) : '',
		sources: x.sources.map(sourceText).join('\n'), targetHost: target?.host ?? '', targetPort: target?.port ?? '', path: x.path ?? 'relay',
	};
};

/** What is wrong with the form, by field: the checks of a tunnel, with a device that stands for each of the profile's. */
export const checkTunnelForm = (f: TunnelForm): TunnelFormErrors => {
	const [first = '', ...more] = f.others;
	const from = f.direction === 'from_device';
	const each = '(each)';
	const host = hostOf(f);
	const door: DoorForm = {
		name: f.name, enabled: f.enabled, listenHost: host === 'lan' ? '192.0.2.1' : host, listenPort: f.port, sources: f.sources,
		targetHost: f.targetHost, targetPort: f.targetPort, entryId: from ? each : first, exitId: from ? first : each,
		moreEntryIds: from ? [] : more, moreExitIds: from ? more : [], path: f.path,
	};
	const e: DoorFormErrors = checkDoorForm(door);
	const out: TunnelFormErrors = {
		name: e.name || ([...f.name.trim()].length > MAX_TUNNEL_NAME ? t('Use at most {n} characters.', { n: MAX_TUNNEL_NAME }) : ''),
		others: from ? e.exitId : e.entryId, moreOthers: from ? e.moreExitIds : e.moreEntryIds,
		host: e.listenHost, port: e.listenPort, sources: e.sources, targetHost: e.targetHost, targetPort: e.targetPort,
	};
	const last = f.portTo.trim();
	if (!from && last && !e.listenPort) {
		const n = /^\d{1,5}$/.test(last) ? Number(last) : 0;
		const start = Number(f.port);
		if (n < start || n > 65535) out.portTo = t('Use a number from {min} to {max}.', { min: start, max: 65535 });
		else if (n - start >= MAX_PORT_RANGE) out.portTo = t('Use a range of at most {n} ports.', { n: MAX_PORT_RANGE });
	}
	return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
};

/** The tunnel of a form without errors. `direct`: the server has direct_connections. */
export const tunnelOfForm = (f: TunnelForm, direct = false): ProfileTunnel => {
	const host = hostOf(f);
	return {
		...(f.id ? { id: f.id } : {}), name: f.name.trim(), enabled: f.enabled, direction: f.direction, client_ids: [...f.others],
		listen_host: host === 'lan' ? host : parseIp(host)?.text ?? host, port: Number(f.port),
		...(f.direction === 'to_device' && f.portTo.trim() ? { port_to: Number(f.portTo) } : {}),
		sources: splitSources(f.sources), target: joinAddress(f.targetHost, f.targetPort), ...(direct ? { path: f.path } : {}),
	};
};

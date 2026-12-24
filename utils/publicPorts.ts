/**
 * An organization's public ports setting (GET/PUT /organization/public-ports, connections step 2): the three modes, what
 * lowering it closes (the impact list), the IP list rule, the server's refusal codes, and what a device refuses (its
 * `[connections]` settings) with the way in that still works. Pure helpers, tested in tests/publicPorts.test.ts.
 */
import { apiErrorTitle } from './apiError.ts';
import { apiErrorCode } from './billing.ts';
import { language, t, tc, tn } from './i18n.ts';
import { procyCommand, procyForwardCommand } from './ownApp.ts';

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// ---- Modes ----

export type PortsMode = 'off' | 'list' | 'open';
export const PORTS_MODES: readonly PortsMode[] = ['off', 'list', 'open'];

export const isPortsMode = (v: unknown): v is PortsMode => PORTS_MODES.includes(v as PortsMode);
/** off < list < open. */
export const modeRank = (m: PortsMode): number => PORTS_MODES.indexOf(m);

export const MODE_TEXT: Record<PortsMode, { label: string; line: string }> = {
	off: {
		get label() { return tc('public ports', 'Off'); },
		get line() { return t('No public ports. People connect with procy or the website.'); },
	},
	list: {
		get label() { return t('With an IP list'); },
		get line() { return t('Every tunnel needs a list of addresses, none wider than /8.'); },
	},
	open: {
		get label() { return t('Open to everyone'); },
		get line() { return t('As before: a tunnel may be open to any address.'); },
	},
};

export interface PublicPortsSetting {
	/** Stored. */
	mode: PortsMode;
	/** The lower of the stored mode and the server's cap: what applies. */
	effective: PortsMode;
	/** The most this server allows ([public_ports] max in rportd.conf). */
	max: PortsMode;
	choices: PortsMode[];
	updatedAt: string;
	updatedBy: string;
}

/** GET /organization/public-ports ({ data } or bare), or null for an answer this UI doesn't understand. */
export const parsePublicPorts = (raw: unknown): PublicPortsSetting | null => {
	const root = obj(raw);
	const o = obj(root?.data) ?? root;
	if (!o || !isPortsMode(o.mode)) return null;
	const max = isPortsMode(o.max) ? o.max : 'open';
	const effective = isPortsMode(o.effective) ? o.effective : (modeRank(o.mode) <= modeRank(max) ? o.mode : max);
	const choices = list(o.choices).filter(isPortsMode);
	return {
		mode: o.mode,
		effective,
		max,
		choices: choices.length ? choices : PORTS_MODES.filter(m => modeRank(m) <= modeRank(max)),
		updatedAt: str(o.updated_at),
		updatedBy: str(o.updated_by),
	};
};

/** Why a choice can't be taken, or '' when it can. */
export const choiceNote = (setting: Pick<PublicPortsSetting, 'max' | 'choices'>, mode: PortsMode): string =>
	(setting.choices.includes(mode) ? '' : t('Your server allows at most “{mode}”.', { mode: MODE_TEXT[setting.max].label }));

/** Why the mode that applies is lower than the one chosen, or ''. */
export const effectiveNote = (setting: Pick<PublicPortsSetting, 'mode' | 'effective' | 'max'>): string => {
	if (modeRank(setting.effective) >= modeRank(setting.mode)) return '';
	return t('“{chosen}” was chosen, but your server allows at most “{max}”, so that applies.', {
		chosen: MODE_TEXT[setting.mode].label, max: MODE_TEXT[setting.max].label,
	});
};

/** Going from one mode to another needs the impact list and a confirmation. */
export const lowers = (from: PortsMode, to: PortsMode): boolean => modeRank(to) < modeRank(from);

export const portsHint = (): string => t('Nobody in your organization needs public ports to use procy or the website. Consider turning them off.');
export const noOpenersHint = (): string => t('No one has opened a public port in the last 30 days.');

/** What is not possible with ports off, said with the setting and in the tunnel form. */
export const portsOffNotes = (): string[] => [
	t('Web pages of devices open with procy forward on your computer.'),
	t('UDP needs a public port, so UDP services can’t be reached.'),
];

// ---- What lowering it does (GET …/impact?mode=, and the 409 of PUT) ----

/** Why a port isn't allowed by the new mode. */
export type Why = 'off' | 'no_list' | 'too_wide' | '';
const whyOf = (v: unknown): Why => (v === 'off' || v === 'no_list' || v === 'too_wide' ? v : '');

export const WHY_TEXT: Record<Exclude<Why, ''>, string> = {
	get off() { return t('Public ports off'); },
	get no_list() { return t('No IP list'); },
	get too_wide() { return t('IP list too wide'); },
};

export interface ImpactTunnel {
	clientId: string; clientName: string; tunnelId: string; port: number; protocol: string;
	acl: string; owner: string; why: Why; openConnections: number;
}
export interface ImpactStored { clientId: string; clientName: string; id: string; name: string; acl: string; why: Why }
export interface ImpactDevice { clientId: string; clientName: string; port: number; protocol: string; why: Why; lastOpenedAt: string }
export interface ImpactOpener {
	username: string; clientId: string; clientName: string; port: number; protocol: string;
	openedBy: string; why: Why; times: number; lastOpenedAt: string;
}
export interface PortsImpact {
	mode: PortsMode | '';
	tunnels: ImpactTunnel[];
	stored: ImpactStored[];
	devices: ImpactDevice[];
	openers: ImpactOpener[];
	etag: string;
}

const many = <T>(v: unknown, f: (o: Record<string, unknown>) => T): T[] =>
	list(v).map(obj).filter((o): o is Record<string, unknown> => !!o).map(f);

/** The impact ({ data } or bare). */
export const parseImpact = (raw: unknown): PortsImpact => {
	const root = obj(raw);
	const o = obj(root?.data) ?? root ?? {};
	return {
		mode: isPortsMode(o.mode) ? o.mode : '',
		tunnels: many(o.tunnels, t => ({
			clientId: str(t.client_id), clientName: str(t.client_name), tunnelId: str(t.tunnel_id), port: num(t.port),
			protocol: str(t.protocol), acl: str(t.acl), owner: str(t.owner), why: whyOf(t.why), openConnections: num(t.open_connections),
		})),
		stored: many(o.stored, t => ({
			clientId: str(t.client_id), clientName: str(t.client_name), id: str(t.id), name: str(t.name), acl: str(t.acl), why: whyOf(t.why),
		})),
		devices: many(o.devices, d => ({
			clientId: str(d.client_id), clientName: str(d.client_name), port: num(d.port), protocol: str(d.protocol),
			why: whyOf(d.why), lastOpenedAt: str(d.last_opened_at),
		})),
		openers: many(o.openers, p => ({
			username: str(p.username), clientId: str(p.client_id), clientName: str(p.client_name), port: num(p.port),
			protocol: str(p.protocol), openedBy: str(p.opened_by), why: whyOf(p.why), times: num(p.times), lastOpenedAt: str(p.last_opened_at),
		})),
		etag: str(o.etag),
	};
};

export const impactIsEmpty = (i: PortsImpact): boolean =>
	!i.tunnels.length && !i.stored.length && !i.devices.length && !i.openers.length;

export interface ImpactGroup {
	id: 'tunnels' | 'stored' | 'devices' | 'openers';
	title: string;
	rows: { key: string; main: string; detail: string }[];
}

const deviceName = (r: { clientName: string; clientId: string }) => r.clientName || r.clientId;
const portOf = (port: number, protocol: string) => `${port}${protocol && protocol !== 'tcp' ? `/${protocol}` : ''}`;
const reason = (why: Why) => (why ? WHY_TEXT[why] : '');
const join = (...parts: string[]) => parts.filter(Boolean).join(' · ');

/** The four groups of the confirmation, empty ones left out. */
export const impactGroups = (i: PortsImpact): ImpactGroup[] => {
	const groups: ImpactGroup[] = [
		{
			id: 'tunnels',
			title: t('Open tunnels that will close'),
			rows: i.tunnels.map(x => ({
				key: `${x.clientId}|${x.tunnelId}`,
				main: t('{device}, port {port}', { device: deviceName(x), port: portOf(x.port, x.protocol) }),
				detail: join(
					x.owner ? t('opened by {person}', { person: x.owner }) : t('opened by the device'),
					x.openConnections ? tn('{n} open connection will end', '{n} open connections will end', x.openConnections) : '',
					reason(x.why),
				),
			})),
		},
		{
			id: 'stored',
			title: t('Saved tunnels that won’t start'),
			rows: i.stored.map(x => ({ key: `${x.clientId}|${x.id}`, main: `${deviceName(x)}: ${x.name || x.id}`, detail: reason(x.why) })),
		},
		{
			id: 'devices',
			title: t('Devices whose own tunnels (remotes in rport.conf) will stop'),
			rows: i.devices.map(d => ({
				key: `${d.clientId}|${d.port}|${d.protocol}`,
				main: t('{device}, port {port}', { device: deviceName(d), port: portOf(d.port, d.protocol) }),
				detail: reason(d.why),
			})),
		},
		{
			id: 'openers',
			title: t('People and scripts who opened public ports in the last 30 days'),
			rows: i.openers.map(p => ({
				key: `${p.username}|${p.clientId}|${p.port}|${p.protocol}`,
				main: p.username
					? t('{person}: {device}, port {port}', { person: p.username, device: deviceName(p), port: portOf(p.port, p.protocol) })
					: t('The device itself: {device}, port {port}', { device: deviceName(p), port: portOf(p.port, p.protocol) }),
				detail: join(tn('{n} time', '{n} times', p.times), p.openedBy ? t('with {opener}', { opener: p.openedBy }) : '', reason(p.why)),
			})),
		},
	];
	return groups.filter(g => g.rows.length);
};

// ---- The server's answers ----

export const ERR_PORTS_OFF = 'ERR_CODE_PUBLIC_PORTS_OFF';
export const ERR_PORTS_LIST_REQUIRED = 'ERR_CODE_PUBLIC_PORTS_LIST_REQUIRED';
export const ERR_PORTS_LIST_TOO_WIDE = 'ERR_CODE_PUBLIC_PORTS_LIST_TOO_WIDE';
export const ERR_PORTS_UNKNOWN = 'ERR_CODE_PUBLIC_PORTS_UNKNOWN';
export const ERR_PORTS_CONFIRM = 'ERR_CODE_PUBLIC_PORTS_CONFIRM';
export const ERR_PORTS_ABOVE_MAX = 'ERR_CODE_PUBLIC_PORTS_ABOVE_MAX';
export const ERR_PORTS_NODES_UPDATING = 'ERR_CODE_PUBLIC_PORTS_NODES_UPDATING';
export const ERR_DEVICE_REFUSES_SERVER = 'ERR_CODE_DEVICE_REFUSES_SERVER';

/** The messages of the codes, as the server words them; used when an answer comes without one. */
export const PORTS_MESSAGES: Record<string, string> = {
	get [ERR_PORTS_OFF]() { return t('Public ports are off in this organization. Connect with procy forward instead: procy forward DEVICE PORT.'); },
	get [ERR_PORTS_LIST_REQUIRED]() { return t('This organization allows public ports only with an IP list. Add the addresses that may connect.'); },
	get [ERR_PORTS_LIST_TOO_WIDE]() { return t('An entry of the IP list is wider than this organization allows (at most /8 for IPv4, /32 for IPv6).'); },
	get [ERR_PORTS_UNKNOWN]() { return t('The server couldn\'t check this organization\'s public ports setting. Try again in a minute.'); },
	get [ERR_PORTS_ABOVE_MAX]() { return t('Your server doesn’t allow this setting.'); },
	get [ERR_PORTS_NODES_UPDATING]() { return t('The server is being updated. Try again when the update is finished.'); },
	get [ERR_DEVICE_REFUSES_SERVER]() { return t('This device doesn\'t accept connections made by the Procy server (its [connections] accept_from_server setting).'); },
};

/** The message for a public ports refusal, or null for any other error. */
export const portsErrorMessage = (err: unknown): string | null => {
	const code = apiErrorCode(err);
	if (!(code in PORTS_MESSAGES)) return null;
	// The server words them in English
	return (language() === 'en' && apiErrorTitle(err)) || PORTS_MESSAGES[code]!;
};

/** Why a tunnel for the user's own app couldn't open, when the public ports setting is the reason; else null. */
export const portsProblem = (err: unknown): { title: string; text: string } | null => {
	const text = portsErrorMessage(err);
	if (!text) return null;
	const code = apiErrorCode(err);
	if (code === ERR_PORTS_OFF) return { title: t('Public ports are off'), text };
	if (code === ERR_DEVICE_REFUSES_SERVER) return { title: t('The device doesn’t accept this connection'), text };
	return { title: t('The tunnel couldn’t be opened'), text };
};

/** The impact sent with a 409 ERR_CODE_PUBLIC_PORTS_CONFIRM (in the answer's meta, or the error's), or null. */
export const impactOfConflict = (err: unknown): PortsImpact | null => {
	if (apiErrorCode(err) !== ERR_PORTS_CONFIRM) return null;
	const data = obj((err as { data?: unknown } | null)?.data);
	const first = obj(list(data?.errors)[0]);
	const impact = obj(obj(data?.meta)?.impact) ?? obj(obj(first?.meta)?.impact);
	return impact ? parseImpact(impact) : null;
};

// ---- The IP list rule ----

export const MAX_PREFIX_V4 = 8;
export const MAX_PREFIX_V6 = 32;

export const tooWideMessage = (entry: string): string =>
	t('{entry} is wider than this organization allows (at most /8 for IPv4, /32 for IPv6).', { entry });

/** The first entry of a list wider than /8 (IPv4) or /32 (IPv6), or ''. Single addresses are never too wide. */
export const tooWideEntry = (acl: string | null | undefined): string => {
	for (const raw of (acl ?? '').split(',')) {
		const entry = raw.trim();
		const slash = entry.lastIndexOf('/');
		if (!entry || slash < 0) continue;
		const bits = entry.slice(slash + 1);
		if (!/^\d{1,3}$/.test(bits)) continue;
		const v6 = entry.slice(0, slash).includes(':');
		if (Number(bits) < (v6 ? MAX_PREFIX_V6 : MAX_PREFIX_V4)) return entry;
	}
	return '';
};

/** Why a tunnel's list can't be used in this mode, or ''. Mode off is said elsewhere: the form isn't offered. */
export const listProblem = (mode: PortsMode | null | undefined, acl: string | null | undefined): string => {
	if (mode !== 'list') return '';
	if (!(acl ?? '').split(',').some(e => e.trim())) return PORTS_MESSAGES[ERR_PORTS_LIST_REQUIRED]!;
	const wide = tooWideEntry(acl);
	return wide ? tooWideMessage(wide) : '';
};

/** Why a saved tunnel can't start in this mode, or '' when it can. */
export const storedTunnelNote = (mode: PortsMode | null | undefined, acl: string | null | undefined): string => {
	if (mode === 'off') return t('Can’t start while public ports are off');
	if (mode !== 'list') return '';
	if (!(acl ?? '').trim()) return t('Can’t start without an IP list');
	return tooWideEntry(acl) ? t('Can’t start: its IP list is too wide') : '';
};

// ---- The way in without a public port ----

export interface WayInDevice { id: string; name?: string; windows: boolean }

/**
 * The procy command for a tunnel's service when public ports are off: `procy ssh` for SSH (not on Windows), `procy rdp`
 * for a remote desktop, else `procy forward DEVICE PORT`. Never SSH for a Windows device unless it was asked for by port.
 */
export const portsOffCommand = (device: WayInDevice, service: string, port: number): string | null => {
	const name = device.name ?? '';
	if (service === 'rdp') return procyCommand('rdp', name, { id: device.id, port });
	if (service === 'ssh' && !device.windows && port === 22) return procyCommand('ssh', name, { id: device.id });
	return procyForwardCommand(name, port, { id: device.id });
};

// ---- What a device refuses (GET /clients: connections) ----

export interface DeviceConnections { acceptFromServer: boolean; acceptPeople: boolean }

/** What a device reported in `[connections]`, or null when it reported nothing (an older client, or an older server). */
export const deviceConnections = (client: { connections?: unknown } | null | undefined): DeviceConnections | null => {
	const c = obj(client?.connections);
	if (!c || c.reported !== true) return null;
	return { acceptFromServer: c.accept_from_server !== false, acceptPeople: c.accept_people !== false };
};

export const refusesServer = (client: { connections?: unknown } | null | undefined): boolean =>
	deviceConnections(client)?.acceptFromServer === false;
export const refusesPeople = (client: { connections?: unknown } | null | undefined): boolean =>
	deviceConnections(client)?.acceptPeople === false;

/** The way in from the user's computer: `procy rdp NAME` for a Windows device, else `procy ssh NAME`. */
export const wayInCommand = (device: WayInDevice): string | null =>
	procyCommand(device.windows ? 'rdp' : 'ssh', device.name ?? '', { id: device.id });

/** The server's sentence for a device that refuses connections it makes (I-4). */
export const refusesServerText = (device: WayInDevice): string => {
	const name = device.name || device.id;
	const way = wayInCommand(device) ?? (device.windows ? 'procy rdp' : 'procy ssh');
	return t('{device} doesn\'t accept connections made by the Procy server, so the website can\'t open a terminal, desktop or files there. From your computer: {command}.', { device: name, command: way });
};

export const refusesPeopleText = (): string => t('This device doesn’t accept connections from people’s procy.');

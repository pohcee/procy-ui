/**
 * The two kinds of tunnels in one list: "to a device" starts at a port on the Procy server (GET /tunnels), "between
 * devices" starts at an address on the entry device (GET /doors). Each kind is loaded on its own, so that one which
 * fails, or which the server or the user doesn't have, never hides the other. Also the addresses of the Tunnels page,
 * with the old ones of /local-doors. Pure helpers, tested in tests/tunnelList.test.ts.
 */
import { apiErrorMessage } from './apiError.ts';
import { httpStatusOf } from './apiStatus.ts';
import type { Door } from './doors.ts';
import { t } from './i18n.ts';

export type TunnelStart = 'device' | 'between';
/** `drives`: mapped drives, cloud drives and copies, in a list of their own. */
export type TunnelFilter = 'all' | TunnelStart | 'drives';

/**
 * The choices above the list. Without drives, both kinds of tunnels or no choice at all (the list says which kind it
 * has). With drives, the tunnels that are there and the drives.
 */
export const tunnelFilters = (offer: { device: boolean; between: boolean; drives: boolean } = { device: true, between: true, drives: false }): { value: TunnelFilter; label: string }[] => {
	const both = offer.device && offer.between;
	if (!offer.drives) {
		return both ? [{ value: 'all', label: t('All') }, { value: 'device', label: t('To a device') }, { value: 'between', label: t('Between devices') }] : [];
	}
	return [
		{ value: 'all', label: both ? t('All tunnels') : t('Tunnels') },
		...(both ? [{ value: 'device' as const, label: t('To a device') }, { value: 'between' as const, label: t('Between devices') }] : []),
		{ value: 'drives', label: t('Drives') },
	];
};

// ---- Loading ----

/**
 * One kind of tunnels. `absent`: the server doesn't have this kind, and `forbidden`: the user may not see it; neither
 * is an error. After a failure, `items` is what was loaded before.
 */
export interface TunnelPart<T> {
	state: 'loading' | 'ready' | 'absent' | 'forbidden' | 'failed';
	items: T[];
	error: string;
}

export const emptyPart = <T>(): TunnelPart<T> => ({ state: 'loading', items: [], error: '' });

/** Loads one kind. Only tunnels between devices can be missing on a server; a 404 of the others is a failure. */
export const loadPart = async <T>(kind: TunnelStart, list: () => Promise<T[]>, before: readonly T[] = []): Promise<TunnelPart<T>> => {
	try {
		return { state: 'ready', items: await list(), error: '' };
	}
	catch (e) {
		const status = httpStatusOf(e);
		if (status === 403) return { state: 'forbidden', items: [], error: '' };
		if (status === 404 && kind === 'between') return { state: 'absent', items: [], error: '' };
		const reason = apiErrorMessage(e).replace(/[.\s]+$/, '');
		const error = kind === 'device'
			? t('Couldn’t load the tunnels to a device: {reason}.', { reason })
			: t('Couldn’t load the tunnels between devices: {reason}.', { reason });
		return { state: 'failed', items: [...before], error };
	}
};

/** Whether this kind is there for the user. Unknown after a failure counts as there: the page says that it failed. */
export const partOffered = (part: Pick<TunnelPart<unknown>, 'state'>): boolean => part.state === 'ready' || part.state === 'failed';

/** The filter that applies: a kind that isn't there can't be picked, so a link to it shows the other kind. */
export const filterFor = (filter: TunnelFilter, device: Pick<TunnelPart<unknown>, 'state'>, between: Pick<TunnelPart<unknown>, 'state'>): TunnelFilter => {
	if (filter === 'drives') return filter;
	const there = (part: Pick<TunnelPart<unknown>, 'state'>) => part.state !== 'absent' && part.state !== 'forbidden';
	if (!there(between)) return there(device) ? 'device' : 'all';
	return there(device) ? filter : 'between';
};

// ---- The list ----

/** What the list needs of a tunnel to a device. */
export interface DeviceTunnel { id: string; client_id: string; client_name: string; lport: string | number }

export type TunnelListRow<T extends DeviceTunnel = DeviceTunnel>
	= | { kind: 'device'; key: string; tunnel: T }
		| { kind: 'between'; key: string; door: Door };

const compare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Both kinds together, by the device they lead to, then by port and name. */
export const mergeTunnels = <T extends DeviceTunnel>(tunnels: readonly T[], doors: readonly Door[], filter: TunnelFilter = 'all'): TunnelListRow<T>[] => {
	const rows: { to: string; then: string; row: TunnelListRow<T> }[] = [];
	if (filter === 'drives') return [];
	if (filter !== 'between') {
		// The server numbers the tunnels of each device.
		for (const tunnel of tunnels) rows.push({ to: tunnel.client_name, then: String(tunnel.lport), row: { kind: 'device', key: `device/${tunnel.client_id}/${tunnel.id}`, tunnel } });
	}
	if (filter !== 'device') {
		for (const door of doors) rows.push({ to: door.exitName, then: door.name, row: { kind: 'between', key: `between/${door.id}`, door } });
	}
	return rows.sort((a, b) => compare(a.to, b.to) || compare(a.then, b.then) || compare(a.row.key, b.row.key)).map(r => r.row);
};

// ---- Addresses ----

export const firstQuery = (v: unknown): string => String((Array.isArray(v) ? v[0] : v) ?? '');

/** The filter of the URL (?kind=), `all` for anything else. */
export const filterOfQuery = (query: Record<string, unknown>): TunnelFilter => {
	const kind = firstQuery(query.kind);
	return kind === 'device' || kind === 'between' || kind === 'drives' ? kind : 'all';
};

/** Which view the URL asks for: a filter is about the list. null: the one that was used last. */
export const viewOfQuery = (query: Record<string, unknown>): 'map' | 'list' | null => {
	const view = firstQuery(query.view);
	if (view === 'map' || view === 'list') return view;
	return filterOfQuery(query) === 'all' ? null : 'list';
};

export const TUNNELS_LIST = '/tunnels?view=list';
export const BETWEEN_LIST = '/tunnels?kind=between';
export const DRIVES_LIST = '/tunnels?kind=drives';

/** The page of one tunnel between devices. */
export const betweenLink = (id: string): string => `/tunnels/${encodeURIComponent(id)}`;

/** Where /local-doors leads now: the list, one tunnel (?door=ID), or the form with its entry device (?new=ID). */
export const localDoorsTarget = (query: Record<string, unknown>): string => {
	const id = firstQuery(query.door);
	if (id) return betweenLink(id);
	if (query.new === undefined) return BETWEEN_LIST;
	const device = firstQuery(query.new);
	return `${BETWEEN_LIST}&new=between${device ? `&device=${encodeURIComponent(device)}` : ''}`;
};

/** Tabs of a device's page that became part of another one. */
const OLD_TABS: Record<string, string> = { commands: 'run', scripts: 'run', doors: 'tunnels', inventory: 'overview' };
export const deviceTabOf = (value: unknown): string => {
	const tab = firstQuery(value);
	return Object.hasOwn(OLD_TABS, tab) ? OLD_TABS[tab]! : tab;
};

// ---- New tunnel ----

/** The kinds of a new tunnel that are possible here. With one, the question where it starts is skipped. */
export const newTunnelKinds = (can: { device: boolean; between: boolean }): TunnelStart[] => [
	...(can.device ? ['device' as const] : []),
	...(can.between ? ['between' as const] : []),
];

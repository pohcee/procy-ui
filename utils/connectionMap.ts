/**
 * The connection map of the Tunnels page: which devices are shown in which group, and where everything goes. Pure
 * functions, tested in tests/connectionMap.test.ts; components/tunnels/ConnectionMap.vue draws the result.
 */
import { isOnline, type DeviceLike } from './deviceList.ts';
import { intlLocale, t, tn } from './i18n.ts';

/**
 * What a line to a device stands for. Copies and cloud drives (cloud storage) go from the device to a storage location
 * directly, not through the hub.
 */
export type LinkKind = 'ssh' | 'rdp' | 'web' | 'vnc' | 'other' | 'drive' | 'cloud_drive' | 'copy';
/** The kinds whose lines lead to a storage location instead of the hub. */
export const CLOUD_KINDS: readonly LinkKind[] = ['cloud_drive', 'copy'];
export interface MapLink { kind: LinkKind; label: string; count: number }
export type MapDevice = DeviceLike & { labels?: Record<string, string> | null };

export interface MapGroup<D extends MapDevice = MapDevice> {
	key: string;
	/** What to add to the opened groups to show all devices. Both halves of a split group have the same. */
	openKey: string;
	title: string;
	/** A place, not the devices without one. */
	located: boolean;
	devices: D[];
	/** Devices that are not shown. */
	hidden: number;
	expandable: boolean;
	online: number;
	total: number;
	/** The second half of a split group, whose numbers are on the first. */
	continued?: boolean;
}

/** More groups than this are joined. */
export const MAX_GROUPS = 8;
/** Devices without an open tunnel that a group shows until it is opened. */
const IDLE_SHOWN = 6;
/** The same with more than four groups, so that the middle of the map stays in view. */
const IDLE_SHOWN_CROWDED = 3;

const labelOf = (kind: LinkKind): string =>
	({ ssh: 'SSH', rdp: 'RDP', web: t('Web'), vnc: 'VNC', other: t('Port'), drive: t('Drive'), cloud_drive: t('Cloud drive'), copy: t('Copy') })[kind];
const SCHEMES: Record<string, LinkKind> = { ssh: 'ssh', rdp: 'rdp', vnc: 'vnc', realvnc: 'vnc', http: 'web', https: 'web' };
const PORTS: Record<string, LinkKind> = { 22: 'ssh', 3389: 'rdp', 5900: 'vnc', 80: 'web', 443: 'web' };

interface TunnelLike { scheme?: string | null; rport: string | number; http_proxy?: boolean; tunnel_url?: string | null }

export const linkKind = (tunnel: TunnelLike): LinkKind =>
	SCHEMES[(tunnel.scheme || '').toLowerCase()] ?? (tunnel.http_proxy || tunnel.tunnel_url ? 'web' : PORTS[String(tunnel.rport)] ?? 'other');

/** What is open to each device, by device ID: one entry per kind, mapped drives, cloud drives and copies last. */
export const linksOf = (
	tunnels: (TunnelLike & { client_id: string })[],
	drives: { client_id: string }[] = [],
	storage: { copies: { client_id: string }[]; drives: { client_id: string }[] } = { copies: [], drives: [] },
): Map<string, MapLink[]> => {
	const result = new Map<string, MapLink[]>();
	const add = (id: string, kind: LinkKind) => {
		const links = result.get(id) ?? [];
		result.set(id, links);
		const link = links.find(l => l.kind === kind);
		if (link) link.count++;
		else links.push({ kind, label: labelOf(kind), count: 1 });
	};
	for (const tunnel of tunnels) add(tunnel.client_id, linkKind(tunnel));
	for (const drive of drives) add(drive.client_id, 'drive');
	for (const drive of storage.drives) add(drive.client_id, 'cloud_drive');
	for (const copy of storage.copies) add(copy.client_id, 'copy');
	return result;
};

/** What is open, below the hub. `drives` is null where the server has none; `cloud`: copies and cloud drives. */
export const hubText = (tunnels: number, drives: number | null, cloud: { copies: number; drives: number } = { copies: 0, drives: 0 }): string => {
	if (cloud.copies || cloud.drives) {
		const parts = [
			tunnels ? tn('{n} tunnel', '{n} tunnels', tunnels) : '',
			drives ? tn('{n} drive', '{n} drives', drives) : '',
			cloud.drives ? tn('{n} cloud drive', '{n} cloud drives', cloud.drives) : '',
			cloud.copies ? tn('{n} copy', '{n} copies', cloud.copies) : '',
		].filter(Boolean);
		return new Intl.ListFormat(intlLocale('en-US'), { style: 'short', type: 'unit' }).format(parts);
	}
	if (tunnels && drives) {
		return t('{tunnels}, {drives}', { tunnels: tn('{n} tunnel', '{n} tunnels', tunnels), drives: tn('{n} drive', '{n} drives', drives) });
	}
	if (tunnels) return tn('{n} tunnel open', '{n} tunnels open', tunnels);
	if (drives) return tn('{n} drive mapped', '{n} drives mapped', drives);
	return drives === null ? t('No tunnels open') : t('Nothing open');
};

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

interface Place<D> { key: string; title: string; located: boolean; devices: D[] }

const byName = (a: MapDevice, b: MapDevice) => (a.name || a.id).localeCompare(b.name || b.id, undefined, { numeric: true });

/** The places of the devices, largest first, with the smallest joined if there are many. */
const placesOf = <D extends MapDevice>(devices: D[]): Place<D>[] => {
	const places = new Map<string, Place<D> & { country: string }>();
	const without: D[] = [];
	for (const device of devices) {
		const city = text(device.labels?.city);
		const country = text(device.labels?.country);
		if (!city) {
			without.push(device);
			continue;
		}
		const key = `place:${city}|${country}`.toLowerCase();
		const place = places.get(key) ?? { key, title: city, country, located: true, devices: [] };
		places.set(key, place);
		place.devices.push(device);
	}
	const all = [...places.values()];
	const sorted: Place<D>[] = all
		.map(p => ({
			...p,
			title: p.country && all.some(o => o !== p && o.title.toLowerCase() === p.title.toLowerCase()) ? `${p.title}, ${p.country}` : p.title,
		}))
		.sort((a, b) => b.devices.length - a.devices.length || a.title.localeCompare(b.title));
	const room = MAX_GROUPS - (without.length ? 1 : 0);
	if (sorted.length > room) {
		const rest = sorted.splice(room - 1);
		sorted.push({ key: 'others', title: t('Other places'), located: true, devices: rest.flatMap(p => p.devices) });
	}
	if (without.length) sorted.push({ key: 'none', title: sorted.length ? t('No location set') : t('Devices'), located: false, devices: without });
	return sorted;
};

export const groupDevices = <D extends MapDevice>(
	devices: D[],
	links: ReadonlyMap<string, MapLink[]>,
	open: ReadonlySet<string> = new Set(),
): MapGroup<D>[] => {
	const places = placesOf(devices);
	const single = places.length === 1;
	const idleShown = single ? 2 * IDLE_SHOWN : places.length > 4 ? IDLE_SHOWN_CROWDED : IDLE_SHOWN;
	const rank = (d: D) => (links.has(d.id) ? 0 : isOnline(d) ? 1 : 2);
	const groups = places.map((place): MapGroup<D> => {
		const sorted = [...place.devices].sort((a, b) => rank(a) - rank(b) || byName(a, b));
		const used = sorted.filter(d => links.has(d.id)).length;
		// "1 more" would take as much room as the device itself.
		const limit = sorted.length - used - idleShown <= 1 ? sorted.length : used + idleShown;
		const shown = open.has(place.key) ? sorted : sorted.slice(0, limit);
		return {
			key: place.key,
			openKey: place.key,
			title: place.title,
			located: place.located,
			devices: shown,
			hidden: sorted.length - shown.length,
			expandable: limit < sorted.length,
			online: sorted.filter(isOnline).length,
			total: sorted.length,
		};
	});
	const [only] = groups;
	if (!single || !only || only.devices.length < 2) return groups;
	const half = Math.ceil(only.devices.length / 2);
	return [
		{ ...only, key: `${only.key}:1`, devices: only.devices.slice(0, half), hidden: 0, expandable: false },
		{ ...only, key: `${only.key}:2`, devices: only.devices.slice(half), continued: true },
	];
};

// --- layout ----------------------------------------------------------------------

export const CARD_WIDTH = 300;
export const HEADER_HEIGHT = 42;
export const ROW_HEIGHT = 48;
export const HUB_SIZE = 128;
/** Narrower than this, the groups are stacked without lines. */
export const MIN_MAP_WIDTH = 860;
const CARD_PADDING = 8;
const GAP = 28;
const MIN_HEIGHT = 400;

export interface MapCard<D extends MapDevice = MapDevice> { group: MapGroup<D>; side: 'left' | 'right'; x: number; y: number; height: number }
/** `kind` is null for a device that is connected with nothing open. */
export interface MapLine { key: string; device: string; kind: LinkKind | null; d: string; x: number; y: number }
/** A storage location on the map, right of the hub. */
export interface MapCloud { id: string; x: number; y: number }
export type CloudLineState = 'active' | 'idle' | 'error';
/** A line from a device straight to a storage location. */
export interface MapCloudLine { key: string; device: string; location: string; state: CloudLineState; d: string; x: number; y: number; ex: number; ey: number }
export interface MapLayout<D extends MapDevice = MapDevice> {
	width: number;
	height: number;
	hub: { x: number; y: number };
	cards: MapCard<D>[];
	lines: MapLine[];
	clouds: MapCloud[];
	cloudLines: MapCloudLine[];
}

export const CLOUD_WIDTH = 188;
export const CLOUD_HEIGHT = 56;
const CLOUD_GAP = 14;
/** Between the hub and the storage locations. */
const CLOUD_OFFSET = 72;
/** Narrower than this, all devices are left of the hub when there are storage locations. */
export const MIN_CLOUD_BOTH_SIDES = 1140;

/** The storage locations to show, and a line for each device and location (cloudLinks of utils/storage.ts). */
export interface MapStorage { locations: string[]; lines: { device: string; location: string; state: CloudLineState }[] }

const heightOf = (group: MapGroup) => HEADER_HEIGHT + (group.devices.length + (group.expandable ? 1 : 0)) * ROW_HEIGHT + CARD_PADDING;

export const layoutMap = <D extends MapDevice>(
	groups: MapGroup<D>[],
	width: number,
	links: ReadonlyMap<string, MapLink[]> = new Map(),
	storage: MapStorage = { locations: [], lines: [] },
): MapLayout<D> => {
	const withClouds = storage.locations.length > 0;
	// Storage locations stand right of the hub; without room for devices beyond them, all devices go left.
	const oneSide = withClouds && width < MIN_CLOUD_BOTH_SIDES;
	const filled = { left: 0, right: 0 };
	const cards = groups.map((group): MapCard<D> => {
		const side = oneSide || filled.left <= filled.right ? 'left' : 'right';
		const height = heightOf(group);
		const y = filled[side] + GAP;
		filled[side] = y + height;
		return { group, side, x: side === 'left' ? GAP : width - GAP - CARD_WIDTH, y, height };
	});
	const cloudsHeight = storage.locations.length * (CLOUD_HEIGHT + CLOUD_GAP) - CLOUD_GAP;
	const height = Math.max(MIN_HEIGHT, filled.left + GAP, filled.right + GAP, withClouds ? cloudsHeight + 2 * GAP : 0);
	for (const card of cards) card.y += Math.round((height - GAP - filled[card.side]) / 2);

	let hubX = Math.round(width / 2);
	if (withClouds) {
		// The hub and the locations together in the middle, between the cards.
		const from = GAP + CARD_WIDTH;
		const to = oneSide ? width - GAP : width - GAP - CARD_WIDTH;
		const both = HUB_SIZE + CLOUD_OFFSET + CLOUD_WIDTH;
		hubX = Math.round(from + Math.max(0, (to - from - both) / 2) + HUB_SIZE / 2);
	}
	const hub = { x: hubX, y: Math.round(height / 2) };
	const cloudX = hub.x + HUB_SIZE / 2 + CLOUD_OFFSET;
	const clouds: MapCloud[] = storage.locations.map((id, i) => ({ id, x: cloudX, y: Math.round(hub.y - cloudsHeight / 2 + i * (CLOUD_HEIGHT + CLOUD_GAP)) }));
	const idle: MapLine[] = [];
	const used: MapLine[] = [];
	for (const card of cards) {
		const out = card.side === 'left' ? -1 : 1;
		const edge = card.side === 'left' ? card.x + CARD_WIDTH : card.x;
		const from = hub.x + out * (HUB_SIZE / 2);
		const bend = out * Math.max(40, Math.abs(edge - from) * 0.55);
		card.group.devices.forEach((device, i) => {
			if (!isOnline(device)) return;
			const row = card.y + HEADER_HEIGHT + i * ROW_HEIGHT + ROW_HEIGHT / 2;
			// The lines leave the hub spread over its side, in the order of the rows.
			const start = hub.y + ((row - hub.y) / height) * (HUB_SIZE * 0.8);
			const own = links.get(device.id)?.map(l => l.kind).filter(k => !CLOUD_KINDS.includes(k)) ?? [];
			// Connected with only cloud storage: still connected to Procy, which tells it what to do.
			const kinds: (LinkKind | null)[] = own.length ? own : [null];
			kinds.forEach((kind, k) => {
				const shift = (k - (kinds.length - 1) / 2) * 8;
				const y = row + shift;
				(kind ? used : idle).push({
					key: `${device.id}:${kind ?? 'idle'}`,
					device: device.id,
					kind,
					d: `M${from} ${(start + shift * 0.5).toFixed(1)} C${(from + bend).toFixed(1)} ${(start + shift * 0.5).toFixed(1)} ${(edge - bend).toFixed(1)} ${y} ${edge} ${y}`,
					x: edge,
					y,
				});
			});
		});
	}
	return { width, height, hub, cards, lines: [...idle, ...used], clouds, cloudLines: cloudLinesOf(cards, clouds, hub, storage.lines) };
};

/** Lines from the devices' rows to their locations; those from the left go around the hub, above or below it. */
const cloudLinesOf = <D extends MapDevice>(cards: MapCard<D>[], clouds: MapCloud[], hub: { x: number; y: number }, wanted: MapStorage['lines']): MapCloudLine[] => {
	const lines: MapCloudLine[] = [];
	const at = new Map(clouds.map(c => [c.id, c]));
	// Where each line ends on its location, spread over its height.
	const arriving = new Map<string, number>();
	const ends = new Map<string, number>();
	for (const line of wanted) ends.set(line.location, (ends.get(line.location) ?? 0) + 1);
	for (const card of cards) {
		card.group.devices.forEach((device, i) => {
			if (!isOnline(device)) return;
			const row = card.y + HEADER_HEIGHT + i * ROW_HEIGHT + ROW_HEIGHT / 2;
			const mine = wanted.filter(l => l.device === device.id && at.has(l.location));
			mine.forEach((line, k) => {
				const cloud = at.get(line.location)!;
				const n = arriving.get(line.location) ?? 0;
				arriving.set(line.location, n + 1);
				const total = ends.get(line.location) ?? 1;
				const ey = Math.round(cloud.y + CLOUD_HEIGHT / 2 + (n - (total - 1) / 2) * Math.min(8, (CLOUD_HEIGHT - 16) / Math.max(1, total)));
				const y = row + (k - (mine.length - 1) / 2) * 8 + 12;
				let d: string;
				let x: number;
				let ex: number;
				if (card.side === 'left') {
					x = card.x + CARD_WIDTH;
					ex = cloud.x;
					// Above the hub for rows above its middle, else below its text.
					const wy = y <= hub.y ? hub.y - HUB_SIZE / 2 - 24 - k * 6 : hub.y + HUB_SIZE / 2 + 136 + k * 6;
					const bend = Math.max(40, (hub.x - x) * 0.5);
					d = `M${x} ${y} C${x + bend} ${y} ${hub.x - 90} ${wy} ${hub.x} ${wy} C${hub.x + 90} ${wy} ${ex - 40} ${ey} ${ex} ${ey}`;
				}
				else {
					x = card.x;
					ex = cloud.x + CLOUD_WIDTH;
					const bend = Math.max(30, (x - ex) * 0.5);
					d = `M${x} ${y} C${x - bend} ${y} ${ex + bend} ${ey} ${ex} ${ey}`;
				}
				lines.push({ key: `${device.id}>${line.location}`, device: device.id, location: line.location, state: line.state, d, x, y, ex, ey });
			});
		});
	}
	return lines;
};

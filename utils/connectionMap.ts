/**
 * The connection map of the Tunnels page: which devices are shown in which group, and where everything goes. Pure
 * functions, tested in tests/connectionMap.test.ts; components/tunnels/ConnectionMap.vue draws the result.
 */
import { isOnline, type DeviceLike } from './deviceList.ts';
import type { Path } from './direct.ts';
import { intlLocale, t, tn } from './i18n.ts';

/**
 * What a line to a device stands for. `between`: a tunnel between devices through the Procy server; `direct`: one that
 * goes straight to the other device; `page`: web pages that connect straight to the device. Copies and cloud drives
 * (cloud storage) go from the device to a storage location directly, not through the hub.
 */
export type LinkKind = 'ssh' | 'rdp' | 'web' | 'vnc' | 'other' | 'drive' | 'between' | 'direct' | 'page' | 'cloud_drive' | 'copy';
export const CLOUD_KINDS: readonly LinkKind[] = ['cloud_drive', 'copy'];
/** The kinds whose lines don't lead to the hub. */
export const AROUND_KINDS: readonly LinkKind[] = ['direct', 'page', ...CLOUD_KINDS];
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
	({ ssh: 'SSH', rdp: 'RDP', web: t('Web'), vnc: 'VNC', other: t('Port'), drive: t('Drive'), between: t('Between devices'), direct: t('Direct'), page: t('Web pages'), cloud_drive: t('Cloud drive'), copy: t('Copy') })[kind];
const SCHEMES: Record<string, LinkKind> = { ssh: 'ssh', rdp: 'rdp', vnc: 'vnc', realvnc: 'vnc', http: 'web', https: 'web' };
const PORTS: Record<string, LinkKind> = { 22: 'ssh', 3389: 'rdp', 5900: 'vnc', 80: 'web', 443: 'web' };

interface TunnelLike { scheme?: string | null; rport: string | number; http_proxy?: boolean; tunnel_url?: string | null }

export const linkKind = (tunnel: TunnelLike): LinkKind =>
	SCHEMES[(tunnel.scheme || '').toLowerCase()] ?? (tunnel.http_proxy || tunnel.tunnel_url ? 'web' : PORTS[String(tunnel.rport)] ?? 'other');

/** What the map needs of a tunnel between devices. */
export interface MapDoor { entryIds: string[]; exitIds: string[]; enabled: boolean; path: Path; openConnections: number; openDirect: number }

/**
 * Which way a tunnel between devices goes now, or would go with nothing open: through the server, directly, or both
 * when some of its connections found no direct way.
 */
export const doorWays = (d: MapDoor): { relay: boolean; direct: boolean } => ({
	relay: d.enabled && (d.path === 'relay' || d.openConnections > d.openDirect),
	direct: d.enabled && (d.openDirect > 0 || (d.path !== 'relay' && !d.openConnections)),
});

/** What is open to each device, by device ID: one entry per kind, mapped drives, cloud drives and copies last. */
export const linksOf = (
	tunnels: (TunnelLike & { client_id: string })[],
	drives: { client_id: string }[] = [],
	storage: { copies: { client_id: string }[]; drives: { client_id: string }[] } = { copies: [], drives: [] },
	doors: readonly MapDoor[] = [],
	pages: readonly string[] = [],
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
	for (const door of doors) {
		const ways = doorWays(door);
		for (const id of [...door.entryIds, ...door.exitIds]) {
			if (ways.relay) add(id, 'between');
			if (ways.direct) add(id, 'direct');
		}
	}
	for (const id of pages) add(id, 'page');
	for (const drive of storage.drives) add(drive.client_id, 'cloud_drive');
	for (const copy of storage.copies) add(copy.client_id, 'copy');
	return result;
};

/** Two devices with a direct way between them; `active`: with a connection open on it. */
export interface MapPair { from: string; to: string; active: boolean }
/** One per pair of an entry and an exit device, whichever way round. */
export const directPairs = (doors: readonly MapDoor[]): MapPair[] => {
	const pairs = new Map<string, MapPair>();
	for (const door of doors) {
		if (!doorWays(door).direct) continue;
		for (const from of door.entryIds) {
			for (const to of door.exitIds) {
				const key = [from, to].sort().join('>');
				const active = door.openDirect > 0 || pairs.get(key)?.active === true;
				pairs.set(key, { from, to, active });
			}
		}
	}
	return [...pairs.values()];
};

/**
 * What is open, below the hub. `drives` is null where the server has none; `cloud`: copies and cloud drives, tunnels
 * between devices and from web pages.
 */
export const hubText = (tunnels: number, drives: number | null, cloud: { copies: number; drives: number; between?: number; pages?: number } = { copies: 0, drives: 0 }): string => {
	if (cloud.copies || cloud.drives || cloud.between || cloud.pages) {
		const parts = [
			tunnels ? tn('{n} tunnel', '{n} tunnels', tunnels) : '',
			cloud.between ? tn('{n} between devices', '{n} between devices', cloud.between) : '',
			cloud.pages ? tn('{n} from web pages', '{n} from web pages', cloud.pages) : '',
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
/**
 * A line from a device to a storage location. From the right it goes straight to the location (`end` true); from the
 * left it ends where the lines to that location join (`end` false), and the location's trunk goes on from there.
 */
export interface MapCloudLine { key: string; device: string; location: string; state: CloudLineState; d: string; x: number; y: number; ex: number; ey: number; end: boolean }
/** The bundled lines from the left to a location: one arc above the hub, or below its text, never through Procy. */
export interface MapCloudTrunk { key: string; location: string; state: CloudLineState; d: string; ex: number; ey: number }
/** A direct way between two devices: around the hub, never through it. */
export interface MapDirectLine { key: string; active: boolean; d: string; x: number; y: number; ex: number; ey: number }
export interface MapLayout<D extends MapDevice = MapDevice> {
	width: number;
	height: number;
	hub: { x: number; y: number };
	cards: MapCard<D>[];
	lines: MapLine[];
	clouds: MapCloud[];
	cloudLines: MapCloudLine[];
	cloudTrunks: MapCloudTrunk[];
	directLines: MapDirectLine[];
}

export const CLOUD_WIDTH = 188;
export const CLOUD_HEIGHT = 56;
const CLOUD_GAP = 14;
/** Between the hub and the storage locations: room for the trunks to rise or fall beside the hub's text. */
const CLOUD_OFFSET = 96;
/** Half the width of the hub's text (w-[200px] in ConnectionMap.vue), and how far below the hub it may reach. */
const HUB_TEXT_HALF = 100;
const HUB_TEXT_BELOW = 112;
/** Between bundled arcs. */
const TRUNK_GAP = 10;
/** Direct ways between devices share this many arcs above the hub, and as many below. */
const DIRECT_ARCS = 5;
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
	pairs: readonly MapPair[] = [],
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
	// With locations, room for an arc below the hub's text.
	const arcsRoom = withClouds ? 2 * (HUB_SIZE / 2 + HUB_TEXT_BELOW + storage.locations.length * TRUNK_GAP + GAP) : 0;
	const sideOf = (id: string) => cards.find(c => c.group.devices.some(d => d.id === id))?.side;
	// How far from the hub's middle the first arc of a direct way across the map is: beyond the hub, its text and the locations.
	const across = pairs.some(p => sideOf(p.from) && sideOf(p.to) && sideOf(p.from) !== sideOf(p.to));
	const trunks = withClouds ? storage.locations.length * TRUNK_GAP : 0;
	const above = Math.max(HUB_SIZE / 2 + 28 + trunks, withClouds ? cloudsHeight / 2 + 20 : 0);
	const below = Math.max(HUB_SIZE / 2 + HUB_TEXT_BELOW + trunks, withClouds ? cloudsHeight / 2 + 20 : 0);
	const directRoom = across ? 2 * (below + DIRECT_ARCS * TRUNK_GAP + GAP) : 0;
	const height = Math.max(MIN_HEIGHT, filled.left + GAP, filled.right + GAP, withClouds ? cloudsHeight + 2 * GAP : 0, arcsRoom, directRoom);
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
			const own = links.get(device.id)?.map(l => l.kind).filter(k => !AROUND_KINDS.includes(k)) ?? [];
			// Connected with only what goes around the hub: still connected to Procy, which tells it what to do.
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
	return { width, height, hub, cards, lines: [...idle, ...used], clouds, ...cloudLinesOf(cards, clouds, hub, storage.lines), directLines: directLinesOf(cards, hub, pairs, { above, below }) };
};

/** Where a device's row is on the map; null when it isn't shown or is offline. */
const rowOn = <D extends MapDevice>(cards: MapCard<D>[], device: string): { card: MapCard<D>; y: number } | null => {
	for (const card of cards) {
		const i = card.group.devices.findIndex(d => d.id === device);
		if (i >= 0) return isOnline(card.group.devices[i]!) ? { card, y: card.y + HEADER_HEIGHT + i * ROW_HEIGHT + ROW_HEIGHT / 2 } : null;
	}
	return null;
};

/** Two devices of one side are joined beside their cards, those of two sides by an arc above the hub or below its text. */
const directLinesOf = <D extends MapDevice>(
	cards: MapCard<D>[], hub: { x: number; y: number }, pairs: readonly MapPair[], first: { above: number; below: number },
): MapDirectLine[] => {
	const out: MapDirectLine[] = [];
	const arcs = { above: 0, below: 0 };
	let beside = 0;
	for (const pair of pairs) {
		const a = rowOn(cards, pair.from);
		const b = rowOn(cards, pair.to);
		if (!a || !b) continue;
		const [l, r] = a.card.side === 'left' || b.card.side === 'right' ? [a, b] : [b, a];
		// Above the middle of the row, where no other line starts.
		const y = l.y - 14;
		const ey = r.y - 14;
		const key = `${pair.from}<>${pair.to}`;
		if (l.card.side === r.card.side) {
			const out1 = l.card.side === 'left' ? 1 : -1;
			const x = l.card.side === 'left' ? l.card.x + CARD_WIDTH : l.card.x;
			const bend = x + out1 * (30 + (beside++ % 4) * 5);
			out.push({ key, active: pair.active, d: `M${x} ${y} C${bend} ${y} ${bend} ${ey} ${x} ${ey}`, x, y, ex: x, ey });
			continue;
		}
		const x = l.card.x + CARD_WIDTH;
		const ex = r.card.x;
		const where = (y + ey) / 2 <= hub.y ? 'above' : 'below';
		const wy = Math.round(hub.y + (where === 'above' ? -1 : 1) * (first[where] + (arcs[where]++ % DIRECT_ARCS) * TRUNK_GAP + 4));
		const join = Math.max(x + 20, hub.x - HUB_TEXT_HALF - 8);
		const leave = Math.min(ex - 20, hub.x + HUB_TEXT_HALF + 8);
		const bend = Math.max(16, (join - x) * 0.5);
		const endBend = Math.max(16, (ex - leave) * 0.5);
		out.push({
			key, active: pair.active, x, y, ex, ey,
			d: `M${x} ${y} C${x + bend} ${y} ${join - bend} ${wy} ${join} ${wy} L${leave} ${wy} C${leave + endBend} ${wy} ${ex - endBend} ${ey} ${ex} ${ey}`,
		});
	}
	return out;
};

const RANK: Record<CloudLineState, number> = { idle: 0, active: 1, error: 2 };

/**
 * Lines from the devices' rows to their locations. Cloud storage goes from the device straight to the bucket, so no
 * line touches the hub: those from the left join per location left of the hub and go on as one arc, above the hub for
 * the locations above its middle, else below its text; those from the right go straight to the location.
 */
const cloudLinesOf = <D extends MapDevice>(
	cards: MapCard<D>[], clouds: MapCloud[], hub: { x: number; y: number }, wanted: MapStorage['lines'],
): { cloudLines: MapCloudLine[]; cloudTrunks: MapCloudTrunk[] } => {
	const at = new Map(clouds.map(c => [c.id, c]));
	const centre = (cloud: MapCloud) => cloud.y + CLOUD_HEIGHT / 2;
	const leftEdge = Math.max(0, ...cards.filter(c => c.side === 'left').map(c => c.x + CARD_WIDTH));
	const shown = wanted.map(line => ({ line, row: rowOn(cards, line.device), cloud: at.get(line.location) })).filter(w => w.row && w.cloud) as
		{ line: MapStorage['lines'][number]; row: { card: MapCard<D>; y: number }; cloud: MapCloud }[];

	// Where each location's arc runs: the outermost arcs go to the outermost locations, so that no two cross.
	const fromLeft = clouds.filter(c => shown.some(w => w.cloud === c && w.row.card.side === 'left'));
	const above = fromLeft.filter(c => centre(c) <= hub.y);
	const below = fromLeft.filter(c => centre(c) > hub.y);
	const arcY = new Map<string, number>();
	above.forEach((c, i) => arcY.set(c.id, Math.round(hub.y - HUB_SIZE / 2 - 28 - (above.length - 1 - i) * TRUNK_GAP)));
	below.forEach((c, i) => arcY.set(c.id, Math.round(hub.y + HUB_SIZE / 2 + HUB_TEXT_BELOW + i * TRUNK_GAP)));
	// The arcs start left of the hub's text (or just right of the cards when the map is narrow) and end right of it.
	const joinX = Math.round(Math.max(leftEdge + 24, hub.x - HUB_TEXT_HALF - 8));
	const leaveX = Math.round(hub.x + HUB_TEXT_HALF + 8);

	const arriving = new Map<string, number>();
	const ends = new Map<string, number>();
	for (const w of shown) if (w.row.card.side === 'right') ends.set(w.cloud.id, (ends.get(w.cloud.id) ?? 0) + 1);
	const perDevice = new Map<string, number>();
	const cloudLines: MapCloudLine[] = [];
	const trunkState = new Map<string, CloudLineState>();
	for (const { line, row, cloud } of shown) {
		const k = perDevice.get(line.device) ?? 0;
		perDevice.set(line.device, k + 1);
		const mine = shown.filter(w => w.line.device === line.device).length;
		const y = Math.round(row.y + (k - (mine - 1) / 2) * 8 + 12);
		const key = `${line.device}>${line.location}`;
		if (row.card.side === 'left') {
			const x = row.card.x + CARD_WIDTH;
			const wy = arcY.get(cloud.id)!;
			const bend = Math.max(24, (joinX - x) * 0.5);
			cloudLines.push({ key, device: line.device, location: line.location, state: line.state, d: `M${x} ${y} C${x + bend} ${y} ${joinX - bend} ${wy} ${joinX} ${wy}`, x, y, ex: joinX, ey: wy, end: false });
			const was = trunkState.get(cloud.id);
			if (!was || RANK[line.state] > RANK[was]) trunkState.set(cloud.id, line.state);
		}
		else {
			const n = arriving.get(cloud.id) ?? 0;
			arriving.set(cloud.id, n + 1);
			const total = ends.get(cloud.id) ?? 1;
			const ey = Math.round(centre(cloud) + (n - (total - 1) / 2) * Math.min(8, (CLOUD_HEIGHT - 16) / Math.max(1, total)));
			const x = row.card.x;
			const ex = cloud.x + CLOUD_WIDTH;
			const bend = Math.max(30, (x - ex) * 0.5);
			cloudLines.push({ key, device: line.device, location: line.location, state: line.state, d: `M${x} ${y} C${x - bend} ${y} ${ex + bend} ${ey} ${ex} ${ey}`, x, y, ex, ey, end: true });
		}
	}
	const cloudTrunks: MapCloudTrunk[] = fromLeft.map((cloud) => {
		const wy = arcY.get(cloud.id)!;
		const ex = cloud.x;
		const ey = Math.round(centre(cloud));
		const bend = Math.max(20, (ex - leaveX) * 0.6);
		return { key: `trunk>${cloud.id}`, location: cloud.id, state: trunkState.get(cloud.id)!, d: `M${joinX} ${wy} L${leaveX} ${wy} C${leaveX + bend} ${wy} ${ex - bend} ${ey} ${ex} ${ey}`, ex, ey };
	});
	return { cloudLines, cloudTrunks };
};

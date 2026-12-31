import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CARD_WIDTH, CLOUD_HEIGHT, CLOUD_WIDTH, HUB_SIZE, MAX_GROUPS, MIN_CLOUD_BOTH_SIDES, directPairs, doorWays, groupDevices, hubText, layoutMap, linkKind, linksOf, type MapDevice, type MapDoor, type MapLink } from '../utils/connectionMap.ts';

const device = (id: string, city?: string, over: Partial<MapDevice> = {}): MapDevice => ({
	id, name: id, connection_state: 'connected', disconnected_at: null, labels: city ? { city } : {}, ...over,
});
const offline: Partial<MapDevice> = { connection_state: 'disconnected', disconnected_at: '2026-12-01T00:00:00Z' };
const links = (entries: Record<string, MapLink[]> = {}) => new Map(Object.entries(entries));
const ssh: MapLink = { kind: 'ssh', label: 'SSH', count: 1 };

describe('linkKind', () => {
	it('goes by the scheme, then by the proxy, then by the port', () => {
		assert.equal(linkKind({ scheme: 'SSH', rport: '2222' }), 'ssh');
		assert.equal(linkKind({ scheme: 'realvnc', rport: '5900' }), 'vnc');
		assert.equal(linkKind({ scheme: 'http', rport: '80' }), 'web');
		assert.equal(linkKind({ scheme: '', rport: '8080', http_proxy: true }), 'web');
		assert.equal(linkKind({ scheme: '', rport: '3389' }), 'rdp');
		assert.equal(linkKind({ scheme: '', rport: '5432' }), 'other');
	});
});

describe('linksOf', () => {
	it('joins tunnels of one kind to one device', () => {
		const result = linksOf([
			{ client_id: 'a', scheme: 'ssh', rport: '22' },
			{ client_id: 'a', scheme: 'rdp', rport: '3389' },
			{ client_id: 'a', scheme: 'ssh', rport: '22' },
			{ client_id: 'b', scheme: '', rport: '5432' },
		]);
		assert.deepEqual(result.get('a'), [{ kind: 'ssh', label: 'SSH', count: 2 }, { kind: 'rdp', label: 'RDP', count: 1 }]);
		assert.deepEqual(result.get('b'), [{ kind: 'other', label: 'Port', count: 1 }]);
	});
});

describe('drives on the map', () => {
	it('are one more kind, after the tunnels', () => {
		const result = linksOf([{ client_id: 'a', scheme: 'ssh', rport: '22' }], [{ client_id: 'a' }, { client_id: 'b' }, { client_id: 'a' }]);
		assert.deepEqual(result.get('a'), [{ kind: 'ssh', label: 'SSH', count: 1 }, { kind: 'drive', label: 'Drive', count: 2 }]);
		assert.deepEqual(result.get('b'), [{ kind: 'drive', label: 'Drive', count: 1 }]);
		const lines = layoutMap(groupDevices([device('a')], result), 1000, result).lines;
		assert.deepEqual(lines.map(l => l.kind), ['ssh', 'drive']);
	});
	it('are counted in the middle', () => {
		assert.equal(hubText(0, null), 'No tunnels open');
		assert.equal(hubText(1, null), '1 tunnel open');
		assert.equal(hubText(0, 0), 'Nothing open');
		assert.equal(hubText(4, 0), '4 tunnels open');
		assert.equal(hubText(4, 2), '4 tunnels, 2 drives');
		assert.equal(hubText(0, 1), '1 drive mapped');
	});
});

describe('groupDevices', () => {
	it('groups by city, the largest first and devices without one last', () => {
		const groups = groupDevices([device('x'), device('y'), device('z'), device('a', 'Austin'), device('b', 'Chicago'), device('c', ' chicago ')], links());
		assert.deepEqual(groups.map(g => [g.title, g.total]), [['Chicago', 2], ['Austin', 1], ['No location set', 3]]);
	});

	it('keeps cities of the same name in different countries apart', () => {
		const groups = groupDevices([
			device('a', undefined, { labels: { city: 'Paris', country: 'France' } }),
			device('b', undefined, { labels: { city: 'Paris', country: 'United States' } }),
		], links());
		assert.deepEqual(groups.map(g => g.title).sort(), ['Paris, France', 'Paris, United States']);
	});

	it('shows what is in use first, then online, then offline, and says how many are left', () => {
		const many = Array.from({ length: 12 }, (_, i) => device(`d${String(i).padStart(2, '0')}`, 'Austin', i === 0 ? offline : {}));
		const [group] = groupDevices([...many, device('e', 'Chicago')], links({ d11: [ssh] }));
		assert.equal(group!.devices[0]!.id, 'd11');
		assert.equal(group!.devices.length, 7); // the one in use and six others
		assert.equal(group!.hidden, 5);
		assert.equal(group!.online, 11);
		assert.ok(!group!.devices.some(d => d.id === 'd00'));
	});

	it('shows fewer devices of each place when there are many places', () => {
		const devices = ['A', 'B', 'C', 'D', 'E'].flatMap(city => Array.from({ length: 9 }, (_, i) => device(`${city}${i}`, city)));
		assert.deepEqual(groupDevices(devices, links({ A8: [ssh] })).map(g => [g.devices.length, g.hidden]), [[4, 5], [3, 6], [3, 6], [3, 6], [3, 6]]);
	});

	it('shows every device in use, however many there are', () => {
		const many = Array.from({ length: 10 }, (_, i) => device(`d${i}`, 'Austin'));
		const [group] = groupDevices([...many, device('e', 'Chicago')], links(Object.fromEntries(many.map(d => [d.id, [ssh]]))));
		assert.equal(group!.devices.length, 10);
		assert.equal(group!.hidden, 0);
	});

	it('shows one more device instead of "1 more"', () => {
		const [group] = groupDevices([...Array.from({ length: 7 }, (_, i) => device(`d${i}`, 'Austin')), device('e', 'Chicago')], links());
		assert.equal(group!.devices.length, 7);
		assert.equal(group!.hidden, 0);
	});

	it('shows all devices of a group that was opened', () => {
		const many = Array.from({ length: 30 }, (_, i) => device(`d${i}`, 'Austin'));
		const all = [...many, device('e', 'Chicago')];
		const key = groupDevices(all, links())[0]!.key;
		const [group] = groupDevices(all, links(), new Set([key]));
		assert.equal(group!.devices.length, 30);
		assert.equal(group!.hidden, 0);
		assert.equal(group!.expandable, true);
	});

	it('joins the smallest places when there are too many', () => {
		const devices = Array.from({ length: 20 }, (_, i) => [device(`a${i}`, `City ${i}`), ...(i < 3 ? [device(`b${i}`, `City ${i}`)] : [])]).flat();
		const groups = groupDevices([...devices, device('x')], links());
		assert.equal(groups.length, MAX_GROUPS);
		assert.equal(groups.reduce((n, g) => n + g.total, 0), 24);
		assert.equal(groups.at(-2)!.title, 'Other places');
		assert.equal(groups.at(-1)!.title, 'No location set');
	});

	it('splits a single group over both sides of the map', () => {
		const groups = groupDevices(['a', 'b', 'c', 'd', 'e'].map(id => device(id)), links());
		assert.deepEqual(groups.map(g => g.devices.map(d => d.id)), [['a', 'b', 'c'], ['d', 'e']]);
		assert.deepEqual(groups.map(g => g.title), ['Devices', 'Devices']);
		assert.notEqual(groups[0]!.key, groups[1]!.key);
		assert.equal(groupDevices([device('a')], links()).length, 1);
		assert.deepEqual(groupDevices([], links()), []);
	});

	it('opens both halves of a split group together, and counts what is hidden once', () => {
		const many = Array.from({ length: 40 }, (_, i) => device(`d${i}`));
		const closed = groupDevices(many, links());
		assert.deepEqual(closed.map(g => g.devices.length), [6, 6]);
		assert.deepEqual(closed.map(g => g.hidden), [0, 28]);
		const open = groupDevices(many, links(), new Set([closed[1]!.openKey]));
		assert.equal(open.reduce((n, g) => n + g.devices.length, 0), 40);
	});

	it('does not mistake a label that is not text, or has a name like a built-in, for a place', () => {
		const groups = groupDevices([
			device('a', undefined, { labels: null }),
			device('b', undefined, { labels: { city: 7 as unknown as string } }),
			device('c', '__proto__'),
		], links());
		assert.deepEqual(groups.map(g => [g.title, g.total]), [['__proto__', 1], ['No location set', 2]]);
	});
});

describe('layoutMap', () => {
	const used = links({ a0: [ssh, { kind: 'rdp', label: 'RDP', count: 1 }] });
	const groups = groupDevices([
		...Array.from({ length: 5 }, (_, i) => device(`a${i}`, 'Austin')), device('b', 'Boston'), device('c', 'Chicago', offline), device('d'),
	], used);
	const map = layoutMap(groups, 1100, used);

	it('puts cards on both sides, without overlap and inside the map', () => {
		assert.ok(map.cards.some(c => c.side === 'left') && map.cards.some(c => c.side === 'right'));
		for (const side of ['left', 'right'] as const) {
			const cards = map.cards.filter(c => c.side === side);
			cards.forEach((c, i) => {
				assert.ok(c.y >= 0 && c.y + c.height <= map.height);
				assert.ok(c.x >= 0 && c.x + CARD_WIDTH <= 1100);
				if (i) assert.ok(c.y >= cards[i - 1]!.y + cards[i - 1]!.height);
			});
		}
	});

	it('draws one line per kind of use, one plain line for an idle device and none for an offline one', () => {
		assert.deepEqual(map.lines.filter(l => l.device === 'a0').map(l => l.kind), ['ssh', 'rdp']);
		assert.deepEqual(map.lines.filter(l => l.device === 'a1').map(l => l.kind), [null]);
		assert.equal(map.lines.some(l => l.device === 'c'), false);
		assert.equal(new Set(map.lines.map(l => l.key)).size, map.lines.length);
		assert.ok(map.lines.every(l => !/NaN|undefined/.test(l.d)));
	});

	it('draws lines in use last, so that they lie on top', () => {
		const firstUsed = map.lines.findIndex(l => l.kind);
		assert.ok(map.lines.slice(firstUsed).every(l => l.kind));
	});

	it('works with no devices', () => {
		const empty = layoutMap([], 1000);
		assert.deepEqual([empty.cards, empty.lines], [[], []]);
		assert.ok(empty.height > 0);
	});
});

describe('cloud storage on the map', () => {
	const storage = { copies: [{ client_id: 'a0' }, { client_id: 'a0' }, { client_id: 'b' }], drives: [{ client_id: 'a0' }, { client_id: 'c' }] };
	const used = linksOf([{ client_id: 'a0', scheme: 'ssh', rport: '22' }], [], storage);
	const devices = [...Array.from({ length: 5 }, (_, i) => device(`a${i}`, 'Austin')), device('b', 'Boston'), device('c', 'Chicago', offline), device('d')];
	const groups = groupDevices(devices, used);
	const lines = [
		{ device: 'a0', location: 'l1', state: 'active' as const },
		{ device: 'b', location: 'l2', state: 'error' as const },
		{ device: 'c', location: 'l1', state: 'idle' as const },
	];
	const wide = layoutMap(groups, 1300, used, { locations: ['l1', 'l2'], lines });
	const narrow = layoutMap(groups, 900, used, { locations: ['l1', 'l2'], lines });

	it('gives devices badges for cloud drives and copies, after the tunnels', () => {
		assert.deepEqual(used.get('a0')!.map(l => [l.kind, l.count]), [['ssh', 1], ['cloud_drive', 1], ['copy', 2]]);
		assert.deepEqual(used.get('b')!.map(l => l.label), ['Copy']);
		assert.deepEqual(used.get('c')!.map(l => l.label), ['Cloud drive']);
	});

	it('draws no line to the hub for them', () => {
		assert.deepEqual(wide.lines.filter(l => l.device === 'a0').map(l => l.kind), ['ssh']);
		// Connected with only a copy: the plain line to the hub.
		assert.deepEqual(wide.lines.filter(l => l.device === 'b').map(l => l.kind), [null]);
	});

	it('puts the locations right of the hub, between the cards, without overlap', () => {
		assert.equal(wide.clouds.length, 2);
		for (const map of [wide, narrow]) {
			for (const cloud of map.clouds) {
				assert.ok(cloud.x > map.hub.x + HUB_SIZE / 2);
				assert.ok(cloud.y >= 0 && cloud.y + CLOUD_HEIGHT <= map.height);
				for (const card of map.cards) {
					const apart = cloud.x + CLOUD_WIDTH <= card.x || card.x + CARD_WIDTH <= cloud.x;
					assert.ok(apart, `cloud at ${cloud.x} and card at ${card.x} (${map.width})`);
				}
			}
			assert.ok(map.clouds[1]!.y >= map.clouds[0]!.y + CLOUD_HEIGHT);
		}
	});

	it('keeps devices on both sides when there is room, else left of the hub', () => {
		assert.ok(1300 >= MIN_CLOUD_BOTH_SIDES);
		assert.ok(wide.cards.some(c => c.side === 'right'));
		assert.ok(narrow.cards.every(c => c.side === 'left'));
	});

	it('draws a line from each online device to each location it uses', () => {
		for (const map of [wide, narrow]) {
			assert.deepEqual(map.cloudLines.map(l => [l.device, l.location, l.state]).sort(), [['a0', 'l1', 'active'], ['b', 'l2', 'error']]);
			assert.ok([...map.cloudLines, ...map.cloudTrunks].every(l => !/NaN|undefined/.test(l.d)));
			// Each ends on its location, straight or through its location's trunk.
			for (const line of map.cloudLines) {
				const cloud = map.clouds.find(c => c.id === line.location)!;
				const end = line.end ? line : map.cloudTrunks.find(t => t.location === line.location)!;
				assert.ok(end.ey >= cloud.y && end.ey <= cloud.y + CLOUD_HEIGHT);
				if (!line.end) assert.deepEqual([line.ex, line.ey], (end as { d: string }).d.match(/^M(-?[\d.]+) (-?[\d.]+)/)!.slice(1).map(Number));
			}
		}
	});

	it('takes the lines from the left around the hub and its text, one arc per location', () => {
		for (const map of [wide, narrow]) {
			const left = map.cloudLines.filter(l => !l.end);
			assert.ok(left.length > 0);
			assert.equal(map.cloudTrunks.length, new Set(left.map(l => l.location)).size);
			for (const trunk of map.cloudTrunks) {
				// M joinX wy L leaveX wy C …: a level stretch above the hub, or below its text, then to the location.
				const [jx, wy, lx, wy2] = trunk.d.match(/-?[\d.]+/g)!.map(Number);
				assert.equal(wy, wy2);
				assert.ok(jx! <= map.hub.x - HUB_SIZE / 2 && lx! >= map.hub.x + HUB_SIZE / 2);
				assert.ok(wy! < map.hub.y - HUB_SIZE / 2 || wy! > map.hub.y + HUB_SIZE / 2 + 100, `${trunk.key} at ${wy}`);
				assert.ok(wy! > 0 && wy! < map.height);
			}
			// The branches stay left of where the arcs start.
			for (const line of left) assert.ok(line.ex <= map.hub.x - HUB_SIZE / 2);
		}
		// From the right: straight to the location's right edge.
		for (const line of wide.cloudLines.filter(l => l.end)) {
			const cloud = wide.clouds.find(c => c.id === line.location)!;
			assert.equal(line.ex, cloud.x + CLOUD_WIDTH);
		}
	});

	it('gives the arc of a location the worst state of its lines', () => {
		const both = layoutMap(groups, 900, used, { locations: ['l1'], lines: [
			{ device: 'a0', location: 'l1', state: 'active' },
			{ device: 'b', location: 'l1', state: 'error' },
		] });
		assert.deepEqual(both.cloudTrunks.map(t => t.state), ['error']);
	});

	it('leaves the map as it was without locations', () => {
		const plain = layoutMap(groups, 1100, used);
		assert.deepEqual([plain.clouds, plain.cloudLines, plain.cloudTrunks], [[], [], []]);
		assert.equal(plain.hub.x, 550);
	});

	it('counts them in the middle', () => {
		assert.equal(hubText(2, 1, { copies: 3, drives: 1 }), '2 tunnels, 1 drive, 1 cloud drive, 3 copies');
		assert.equal(hubText(0, null, { copies: 1, drives: 0 }), '1 copy');
		assert.equal(hubText(4, 2, { copies: 0, drives: 0 }), '4 tunnels, 2 drives');
	});
});

describe('tunnels between devices and from web pages', () => {
	const door = (over: Partial<MapDoor> = {}): MapDoor => ({ entryIds: ['a'], exitIds: ['b'], enabled: true, path: 'relay', openConnections: 0, openDirect: 0, ...over });

	it('go the way of their open connections, else that of their setting', () => {
		assert.deepEqual(doorWays(door()), { relay: true, direct: false });
		assert.deepEqual(doorWays(door({ path: 'direct_first' })), { relay: false, direct: true });
		assert.deepEqual(doorWays(door({ path: 'direct_first', openConnections: 2 })), { relay: true, direct: false });
		assert.deepEqual(doorWays(door({ path: 'direct_first', openConnections: 2, openDirect: 1 })), { relay: true, direct: true });
		assert.deepEqual(doorWays(door({ path: 'direct', enabled: false })), { relay: false, direct: false });
	});
	it('are shown at both devices', () => {
		const result = linksOf([], [], undefined, [door(), door({ path: 'direct' })], ['b']);
		assert.deepEqual(result.get('a')?.map(l => l.kind), ['between', 'direct']);
		assert.deepEqual(result.get('b')?.map(l => l.kind), ['between', 'direct', 'page']);
	});
	it('have one line per pair of devices, whichever way round', () => {
		assert.deepEqual(directPairs([door({ path: 'direct' }), door({ path: 'direct', entryIds: ['b'], exitIds: ['a'], openConnections: 1, openDirect: 1 }), door()]).map(p => p.active), [true]);
		assert.equal(directPairs([door({ path: 'direct', entryIds: ['a', 'c'], exitIds: ['b', 'd'] })]).length, 4);
	});
	it('go around the hub when they are direct', () => {
		const used = linksOf([], [], undefined, [door({ path: 'direct' }), door({ path: 'direct', entryIds: ['a'], exitIds: ['c'] })]);
		const groups = groupDevices([device('a', 'Basel'), device('a2', 'Basel'), device('b', 'Zug'), device('c', 'Bern')], used, new Set());
		const map = layoutMap(groups, 1200, used, undefined, directPairs([door({ path: 'direct' }), door({ path: 'direct', exitIds: ['c'] }), door({ path: 'direct', exitIds: ['gone'] })]));
		assert.equal(map.directLines.length, 2);
		assert.ok(map.lines.every(l => l.kind === null), 'nothing but the plain connection leads to the hub');
		const sideOf = (id: string) => map.cards.find(c => c.group.devices.some(d => d.id === id))!.side;
		for (const line of map.directLines) {
			const [from, to] = line.key.split('<>');
			if (sideOf(from!) === sideOf(to!)) continue;
			const level = Number(/ L-?[\d.]+ (-?[\d.]+)/.exec(line.d)![1]);
			assert.ok(level < map.hub.y - HUB_SIZE / 2 || level > map.hub.y + HUB_SIZE / 2, `${line.key} at ${level}`);
			assert.ok(level > 0 && level < map.height);
		}
	});
	it('are counted in the middle', () => {
		assert.equal(hubText(1, 0, { copies: 0, drives: 0, between: 2, pages: 1 }), '1 tunnel, 2 between devices, 1 from web pages');
	});
});

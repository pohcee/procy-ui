import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CARD_WIDTH, MAX_GROUPS, groupDevices, hubText, layoutMap, linkKind, linksOf, type MapDevice, type MapLink } from '../utils/connectionMap.ts';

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

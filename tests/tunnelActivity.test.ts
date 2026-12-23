import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	activityLink, activityParams, activityQuery, connectionDuration, emptyFilters, formatConnectionDuration, formatSource,
	hasActivityFilters, isOpenToAny, nodeLabel, operatorActivityLink, operatorActivityParams, operatorPeriod,
	orgDisplayName, parseActivityQuery, parseActivitySummary, parseConnection, parseConnectionPage, parseCrossOrg,
	parseOpenTunnels, parseOperatorActivityQuery, parseOperatorSummary, parseStatusList, protocolLabel, tunnelLabel,
	doorOf, encryptionLabel, parsePortUse, reasonLabel, connectionSource,
} from '../utils/tunnelActivity.ts';

const row = (over: Record<string, unknown> = {}) => ({
	id: 'k1',
	client_id: 'c1',
	client_name: 'web-1',
	tunnel_id: '1',
	node_id: 'procy-prod-usc1-1',
	protocol: 'tcp',
	scheme: 'ssh',
	local_port: 20005,
	remote: '127.0.0.1:22',
	source_ip: '203.0.113.7',
	source_port: 51234,
	status: 'allowed',
	reason: '',
	attempts: 1,
	started_at: '2026-11-28T10:00:00Z',
	ended_at: null,
	state: 'active',
	bytes_to_device: 10,
	bytes_to_user: 20,
	source_familiar: true,
	...over,
});

describe('parseConnection', () => {
	it('reads the contract', () => {
		const c = parseConnection(row());
		assert.ok(c);
		assert.equal(c.clientName, 'web-1');
		assert.equal(c.localPort, 20005);
		assert.equal(c.status, 'allowed');
		assert.equal(c.state, 'active');
		assert.equal(c.sourceFamiliar, true);
		assert.equal(c.bytesToUser, 20);
		assert.equal(c.org, '');
	});
	it('tolerates unknown and missing fields', () => {
		const c = parseConnection({ status: 'weird', source_familiar: null, ended_at: '2026-11-28T10:01:00Z', attempts: 0, tunnel_id: 3 });
		assert.ok(c);
		assert.equal(c.status, '');
		assert.equal(c.state, 'closed');
		assert.equal(c.sourceFamiliar, null);
		assert.equal(c.attempts, 1);
		assert.equal(c.tunnelId, '3');
		assert.equal(parseConnection('x'), null);
	});
	it('names the system tenant Operators', () => {
		assert.equal(parseConnection(row({ org: '_system', org_name: '' }))?.orgName, 'Operators');
		assert.equal(orgDisplayName('acme', 'Acme'), 'Acme');
		assert.equal(orgDisplayName('acme', ''), 'acme');
	});
});

describe('parseConnectionPage', () => {
	it('uses meta.count', () => {
		const p = parseConnectionPage({ data: [row(), row({ id: 'k2' })], meta: { count: 123 } });
		assert.equal(p.rows.length, 2);
		assert.equal(p.count, 123);
	});
	it('falls back to the page length', () => {
		assert.equal(parseConnectionPage({ data: [row()] }).count, 1);
		assert.deepEqual(parseConnectionPage(null), { rows: [], count: 0 });
	});
});

describe('summaries', () => {
	it('parses the organization summary', () => {
		const s = parseActivitySummary({ data: { allowed: 4, denied: 2, denied_attempts: 9, failed: 1, active: 1, unfamiliar_sources: null, by_node: [{ node_id: 'n1', allowed: 4 }] } });
		assert.equal(s.deniedAttempts, 9);
		assert.equal(s.unfamiliarSources, null);
		assert.equal(s.byNode[0]?.nodeId, 'n1');
		assert.equal(parseActivitySummary({ data: { unfamiliar_sources: 0 } }).unfamiliarSources, 0);
	});
	it('parses the operator summary', () => {
		const s = parseOperatorSummary({ data: { days: 30, totals: { allowed: 1 }, organizations: [{ org: 'a', org_name: 'A', open_tunnels: 2 }, { org: '' }], nodes: [], cross_org_signals: 3, open_tunnels: 2 } }, 7);
		assert.equal(s.days, 30);
		assert.equal(s.organizations.length, 1);
		assert.equal(s.organizations[0]?.openTunnels, 2);
		assert.equal(s.crossOrgSignals, 3);
		assert.equal(parseOperatorSummary({}, 7).days, 7);
	});
	it('parses cross-org sources and open tunnels', () => {
		const x = parseCrossOrg({ data: [{ org: 'a', source_ip: '198.51.100.1', connections: 3, tunnel_ids: ['1'], other_orgs: [{ org: '_system' }, { org: 'b', org_name: 'B' }] }] });
		assert.deepEqual(x[0]?.otherOrgs.map(o => o.orgName), ['Operators', 'B']);
		const t = parseOpenTunnels({ data: [{ org: 'a', client_id: 'c', tunnel_id: '2', local_port: 20005 }] });
		assert.equal(t[0]?.localPort, 20005);
		assert.deepEqual(parseOpenTunnels({ data: null }), []);
	});
});

describe('display', () => {
	it('formats sources', () => {
		assert.equal(formatSource('203.0.113.7', 51234), '203.0.113.7:51234');
		assert.equal(formatSource('2001:db8::1', 443), '[2001:db8::1]:443');
		assert.equal(formatSource('203.0.113.7', 0), '203.0.113.7');
		assert.equal(formatSource('', 0), '—');
	});
	it('formats durations', () => {
		assert.equal(formatConnectionDuration(-5), '0 s');
		assert.equal(formatConnectionDuration(45_000), '45 s');
		assert.equal(formatConnectionDuration(192_000), '3 min 12 s');
		assert.equal(formatConnectionDuration(120_000), '2 min');
		assert.equal(formatConnectionDuration(3_900_000), '1 h 5 min');
		assert.equal(formatConnectionDuration((2 * 24 + 3) * 3_600_000), '2 d 3 h');
	});
	it('measures connections', () => {
		const now = new Date('2026-11-28T10:05:00Z');
		const base = { startedAt: '2026-11-28T10:00:00Z', endedAt: null, state: 'active' as const, status: 'allowed' as const };
		assert.deepEqual(connectionDuration(base, now), { label: '5 min', live: true });
		assert.deepEqual(connectionDuration({ ...base, state: 'closed', endedAt: '2026-11-28T10:00:30Z' }, now), { label: '30 s', live: false });
		assert.deepEqual(connectionDuration({ ...base, state: 'lost' }, now), { label: '—', live: false });
		assert.deepEqual(connectionDuration({ ...base, status: 'denied' }, now), { label: '—', live: false });
	});
	it('labels tunnels, protocols and nodes', () => {
		assert.equal(tunnelLabel({ localPort: 20005, remote: '127.0.0.1:22' }), ':20005 → 127.0.0.1:22');
		assert.equal(tunnelLabel({ localPort: null, remote: '' }), '—');
		assert.equal(protocolLabel('tcp', 'ssh'), 'TCP · SSH');
		assert.equal(protocolLabel('proxy', 'rdp'), 'Proxy · RDP');
		assert.equal(protocolLabel('udp', ''), 'UDP');
		assert.equal(nodeLabel(''), 'This server');
	});
	it('spots tunnels open to any address', () => {
		assert.equal(isOpenToAny(''), true);
		assert.equal(isOpenToAny(null), true);
		assert.equal(isOpenToAny('10.0.0.0/8, 0.0.0.0/0'), true);
		assert.equal(isOpenToAny('203.0.113.7'), false);
	});
});

describe('organization filters', () => {
	it('round-trips the URL query', () => {
		const f = parseActivityQuery({ status: 'failed,denied,bogus', state: 'lost', client_id: 'c1', tunnel_id: '1', range: '24h', page: '3' });
		assert.deepEqual(f.status, ['denied', 'failed']);
		assert.equal(f.state, 'lost');
		assert.equal(f.range, '24h');
		assert.equal(f.page, 2);
		assert.deepEqual(activityQuery(f), { status: 'denied,failed', state: 'lost', client_id: 'c1', tunnel_id: '1', range: '24h', page: '3' });
		assert.deepEqual(activityQuery(parseActivityQuery({ range: 'nope', page: '-1', state: 'x' })), {});
		assert.equal(hasActivityFilters(emptyFilters()), false);
		assert.equal(hasActivityFilters({ ...emptyFilters(), tunnelId: '1' }), true);
		assert.deepEqual(parseStatusList(['allowed']), ['allowed']);
	});
	it('builds the API parameters', () => {
		const now = new Date('2026-11-28T12:00:00Z');
		const p = activityParams({ ...emptyFilters(), status: ['denied'], clientId: 'c1', range: '1h', page: 2 }, 50, now);
		assert.equal(p['filter[status]'], 'denied');
		assert.equal(p['filter[client_id]'], 'c1');
		assert.equal(p['filter[since]'], '2026-11-28T11:00:00.000Z');
		assert.equal(p['page[offset]'], '100');
		assert.equal(p['page[limit]'], '50');
	});
	it('links to a tunnel', () => {
		assert.equal(activityLink('c 1', '2'), '/tunnel-activity?client_id=c+1&tunnel_id=2');
		assert.equal(activityLink(''), '/tunnel-activity');
	});
});

describe('operator filters', () => {
	it('parses periods and queries', () => {
		assert.equal(operatorPeriod('30'), 30);
		assert.equal(operatorPeriod('90'), 7);
		const f = parseOperatorActivityQuery({ org: 'a', node: 'n1', status: 'allowed', source_ip: '1.2.3.4' });
		assert.deepEqual(operatorActivityParams(f, 50, 100), { org: 'a', node: 'n1', status: 'allowed', source_ip: '1.2.3.4', limit: '50', offset: '100' });
		assert.equal(operatorActivityLink({ node: 'n1' }), '/operator/tunnels?node=n1#connections');
		assert.equal(operatorActivityLink({}), '/operator/tunnels#connections');
	});
});

describe('who connected, and whether encrypted', () => {
	const connect = (over: Record<string, unknown> = {}) => parseConnection(row({
		protocol: 'connect', scheme: 'ssh', local_port: 0, tunnel_id: '', username: 'jason', encryption: 'device', ...over,
	}))!;
	it('reads the person and the encryption', () => {
		const c = connect();
		assert.equal(c.username, 'jason');
		assert.equal(c.encryption, 'device');
		assert.equal(connect({ encryption: 'server' }).encryption, 'server');
		assert.equal(connect({ encryption: 'quantum' }).encryption, '');
	});
	it('labels each encryption', () => {
		assert.equal(encryptionLabel('device'), 'Encrypted to the device');
		assert.equal(encryptionLabel('server'), 'Readable on the server');
		assert.equal(encryptionLabel(''), '');
	});
	it('shows the person instead of a port', () => {
		assert.equal(tunnelLabel(connect()), 'jason → 127.0.0.1:22');
		assert.equal(protocolLabel('connect', 'ssh'), 'procy · SSH');
		assert.equal(protocolLabel('connect', ''), 'procy');
	});
	it('renders an old server\'s row as before', () => {
		const c = parseConnection(row())!;
		assert.equal(c.username, '');
		assert.equal(c.encryption, '');
		assert.equal(tunnelLabel(c), ':20005 → 127.0.0.1:22');
		assert.equal(protocolLabel(c.protocol, c.scheme), 'TCP · SSH');
	});
	it('a public port keeps its port even with a name', () => {
		assert.equal(tunnelLabel({ localPort: 20005, remote: '127.0.0.1:22', username: 'jason' }), ':20005 → 127.0.0.1:22');
	});
	it('filters by person', () => {
		const f = parseActivityQuery({ username: ' jason ' });
		assert.equal(f.username, 'jason');
		assert.deepEqual(activityQuery(f), { username: 'jason' });
		assert.equal(hasActivityFilters(f), true);
		assert.equal(hasActivityFilters(emptyFilters()), false);
		assert.equal(activityParams(f, 50, new Date('2026-12-19T00:00:00Z'))['filter[username]'], 'jason');
		assert.equal(activityParams(emptyFilters(), 50)['filter[username]'], undefined);
	});
	it('filters the operator list by person', () => {
		const f = parseOperatorActivityQuery({ username: 'jason' });
		assert.equal(f.username, 'jason');
		assert.equal(operatorActivityParams(f, 50, 0).username, 'jason');
		assert.equal(operatorActivityParams({}, 50, 0).username, undefined);
		assert.equal(operatorActivityLink({ username: 'jason' }), '/operator/tunnels?username=jason#connections');
	});
});

describe('public-port use (operator)', () => {
	it('reads the contract, last used first', () => {
		const rows = parsePortUse({ data: [
			{ org: 'acme', org_name: 'Acme', port: 20123, protocol: 'tcp', tunnels_opened: 12, connections: 340, first_opened_at: '2026-12-01T00:00:00Z', last_opened_at: '2026-12-18T00:00:00Z', last_connection_at: '2026-12-18T10:00:00Z', last_client_id: 'c1', last_scheme: 'ssh', opened_by: 'api' },
			{ org: 'beta', org_name: '', port: 20200, protocol: 'udp', tunnels_opened: 1, connections: 0, last_opened_at: '2026-12-19T00:00:00Z', opened_by: 'whatever' },
			{ org: 'acme', port: 'x' },
			'junk',
		], meta: { count: 2 } });
		assert.equal(rows.length, 2);
		assert.equal(rows[0]!.org, 'beta');
		assert.equal(rows[0]!.orgName, 'beta');
		assert.equal(rows[0]!.openedBy, 'unknown');
		assert.equal(rows[0]!.lastUsedAt, '2026-12-19T00:00:00Z');
		assert.equal(rows[1]!.port, 20123);
		assert.equal(rows[1]!.tunnelsOpened, 12);
		assert.equal(rows[1]!.connections, 340);
		assert.equal(rows[1]!.lastUsedAt, '2026-12-18T10:00:00Z');
		assert.equal(rows[1]!.openedBy, 'api');
		assert.deepEqual(parsePortUse(null), []);
	});
});

describe('reasons', () => {
	it('names the public ports reasons', () => {
		assert.equal(reasonLabel('public_ports'), 'Closed: public ports were turned down');
		assert.equal(reasonLabel('acl_changed'), 'Ended: no longer in the tunnel’s IP list');
		assert.equal(reasonLabel('idle timeout'), 'idle timeout');
	});
});

describe('connections through a tunnel between devices', () => {
	const door = (over: Record<string, unknown> = {}) => parseConnection(row({
		protocol: 'door', scheme: '', client_name: 'warehouse-gateway', tunnel_id: 'd1', local_port: 0, remote: '127.0.0.1:11112 via erp-gateway',
		source_ip: '192.0.2.31', encryption: 'device', source_familiar: false, ...over,
	}))!;
	it('say what they are, the target, and from where to where they are encrypted', () => {
		assert.equal(protocolLabel('door', ''), 'Between devices');
		assert.deepEqual(doorOf(door()), { target: '127.0.0.1:11112', exit: 'erp-gateway', encrypted: 'Encrypted from warehouse-gateway to erp-gateway' });
		assert.equal(doorOf(door({ remote: '127.0.0.1:104 via site via north' }))?.exit, 'site via north');
		assert.equal(doorOf(parseConnection(row())!), null);
	});
	it('say nothing about encryption for a refused one', () => {
		assert.equal(doorOf(door({ status: 'denied' }))?.encrypted, '');
		assert.equal(doorOf(door({ remote: '', status: 'allowed' }))?.encrypted, '');
	});
	it('put the reasons in words', () => {
		assert.equal(reasonLabel('source not allowed (on the entry client)', 'door'), 'Not in the tunnel’s allowed sources');
		assert.equal(reasonLabel('the door changed', 'door'), 'The tunnel was changed while this connection was being set up');
		assert.match(reasonLabel('unreachable', 'door'), /couldn’t reach the target/);
		assert.match(reasonLabel('exit_unknown', 'door'), /^The entry device asked for an exit device that this tunnel doesn’t have/);
		assert.equal(reasonLabel('unreachable'), 'unreachable');
		assert.equal(reasonLabel('something new', 'door'), 'something new');
	});
	it('name the group of sources that aren’t listed one by one', () => {
		assert.equal(connectionSource(door({ source_ip: '0.0.0.0', source_port: 0, status: 'denied' })), 'Several addresses');
		assert.equal(connectionSource(door()), '192.0.2.31:51234');
	});
	it('aren’t marked as unfamiliar: machines on a network never sign in', () => {
		assert.equal(door().sourceFamiliar, null);
		assert.equal(parseConnection(row({ source_familiar: false }))?.sourceFamiliar, false);
	});
});

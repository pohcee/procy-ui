import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import type { $Fetch } from 'ofetch';
import {
	checkPortForm, checkText, checkWebForm, emptyWebForm, formOfPort, formOfWeb, forwardedText, hasWebTunnel, inputOfPort, inputOfWeb, networkText, originOf, parseCheck,
	parseDirectDevice, parseDirectDevices, parseOrgDirect, parsePath, publicKeyOf, riskyPort, targetOfPort, webTunnelStatus, webTurned, type DirectDevice, type WebTunnel,
} from '../utils/direct.ts';
import { blockedAt, hasPublicAddress, testDirect, testText } from '../utils/directTest.ts';

const { default: DirectModule } = await import('../repository/modules/direct.ts');

const raw = (over: Record<string, unknown> = {}) => ({
	client_id: 'c1', client_name: 'files-1', connected: true, supported: true,
	tunnel: { name: 'Files', target: '127.0.0.1:8090', enabled: true, program_group: 'files' },
	forwarded: null,
	check: { result: 'ready', reason: '', detail: '', program: true, stun: true, same_port: true, port_reached: null, checked_at: '2026-12-31T10:00:00Z' },
	state: { browsers: 2, program_file: '/var/lib/procy-direct/program.json' },
	updated_at: '2026-12-31T09:00:00Z', updated_by: 'admin', ...over,
});
const device = (over: Record<string, unknown> = {}): DirectDevice => parseDirectDevice(raw(over))!;
const web = (over: Record<string, unknown> = {}): WebTunnel => device(over) as WebTunnel;

describe('a device of the answer', () => {
	it('reads the contract', () => {
		const d = web();
		assert.equal(hasWebTunnel(d), true);
		assert.deepEqual(d.tunnel, { name: 'Files', target: '127.0.0.1:8090', enabled: true, programGroup: 'files', path: 'direct', application: '' });
		assert.equal(d.browsers, 2);
		assert.equal(d.programFile, '/var/lib/procy-direct/program.json');
		assert.equal(d.check.result, 'ready');
	});
	it('has no open pages while it is offline', () => {
		assert.equal(device({ connected: false }).browsers, 0);
	});
	it('takes one without anything set up, and skips what isn’t a device', () => {
		const d = parseDirectDevice({ client_id: 'c2', tunnel: null, forwarded: null, check: { result: 'new-one', checked_at: '0001-01-01T00:00:00Z' } })!;
		assert.equal(hasWebTunnel(d), false);
		assert.equal(d.clientName, 'c2');
		assert.equal(d.check.result, 'unknown');
		assert.equal(d.check.checkedAt, '');
		assert.deepEqual(parseDirectDevices({ data: [null, {}, raw()] })?.map(x => x.clientId), ['c1']);
		assert.equal(parseDirectDevices('<html>'), null);
	});
	it('takes an unknown path for the one through the server', () => {
		assert.equal(parsePath('direct_first'), 'direct_first');
		assert.equal(parsePath('other'), 'relay');
		assert.equal(parsePath(undefined), 'relay');
	});
});

describe('what the check says', () => {
	const check = (over: Record<string, unknown>) => ({ check: { ...raw().check, ...over } });
	it('has a text for every reason', () => {
		for (const reason of ['offline', 'not_set_up', 'update_needed', 'refused_by_device', 'no_keys', 'program', 'device', 'device_udp', 'port_not_reached', 'network', 'not_checked', 'no_answer']) {
			assert.ok(checkText(device(check({ result: 'unknown', reason }))).label, reason);
		}
		assert.equal(checkText(device()).tone, 'ok');
	});
	it('says when the tunnel is turned off, whatever the check was', () => {
		assert.equal(webTunnelStatus(web({ tunnel: { name: 'Files', target: '127.0.0.1:8090', enabled: false } })).label, 'Turned off');
	});
	it('leaves out of the network what only web pages need', () => {
		assert.equal(networkText(device(check({ result: 'unavailable', reason: 'no_keys' }))).label, 'Ready');
		assert.equal(networkText(device(check({ result: 'unavailable', reason: 'program', program: false }))).label, 'Ready');
		assert.equal(networkText(device(check({ result: 'depends', reason: 'network', same_port: false }))).tone, 'warn');
		assert.equal(networkText(device({ connected: false })).label, 'files-1 is offline');
		assert.equal(networkText(device(check({ result: 'unknown', reason: 'not_checked', stun: null, same_port: null }))).label, 'Not checked yet');
	});
	it('counts a forwarded port that is reached', () => {
		assert.equal(networkText(device(check({ stun: false, port_reached: true }))).tone, 'ok');
		assert.equal(networkText(device(check({ stun: true, same_port: true, port_reached: false }))).label, 'The forwarded port isn’t reached');
	});
});

describe('the form of a tunnel from web pages', () => {
	it('takes a port, or a loopback address with one', () => {
		assert.equal(targetOfPort('8090'), '127.0.0.1:8090');
		assert.equal(targetOfPort('localhost:8090'), '127.0.0.1:8090');
		assert.equal(targetOfPort('127.0.0.2:8090'), '127.0.0.2:8090');
		assert.equal(targetOfPort('[::1]:8090'), '[::1]:8090');
		for (const wrong of ['', '0', '70000', '192.0.2.1:80', '127.0.0.300:80', 'abc']) assert.equal(targetOfPort(wrong), '', wrong);
	});
	it('warns about ports that usually belong to something else', () => {
		assert.equal(riskyPort('22'), 'SSH');
		assert.equal(riskyPort('127.0.0.1:3389'), 'RDP');
		assert.equal(riskyPort('8090'), '');
	});
	it('says what is missing', () => {
		assert.deepEqual(Object.keys(checkWebForm(emptyWebForm())), ['clientId', 'name', 'port']);
		assert.deepEqual(checkWebForm(formOfWeb(web())), {});
	});
	it('sends the tunnel back as it was', () => {
		const same = { tunnel: { name: 'Files', target: '127.0.0.1:8090', enabled: true, program_group: 'files', path: 'direct' } };
		assert.deepEqual(inputOfWeb(formOfWeb(web())), same);
		assert.deepEqual(webTurned(web(), false), { tunnel: { ...same.tunnel, enabled: false } });
	});
});

describe('a forwarded port', () => {
	it('is read, shown and sent', () => {
		const d = device({ forwarded: { udp_port: 7650, outside_port: 443, outside_addresses: ['203.0.113.10'] } });
		assert.equal(forwardedText(d.forwarded!), 'UDP port 443 outside to port 7650 of the device (203.0.113.10)');
		assert.deepEqual(inputOfPort(formOfPort(d.forwarded)), { forwarded: { udp_port: 7650, outside_port: 443, outside_addresses: ['203.0.113.10'] } });
		assert.deepEqual(inputOfPort({ udpPort: '7650', outsidePort: '7650', addresses: '' }), { forwarded: { udp_port: 7650 } });
	});
	it('says what is wrong', () => {
		assert.deepEqual(Object.keys(checkPortForm({ udpPort: 'x', outsidePort: '99999', addresses: 'router' })), ['udpPort', 'outsidePort', 'addresses']);
		assert.deepEqual(checkPortForm({ udpPort: '7650', outsidePort: '', addresses: '203.0.113.10\n2001:db8::1' }), {});
	});
});

describe('the organization’s setting', () => {
	it('reads the contract', () => {
		const s = parseOrgDirect({ data: { keys: [{ id: 'k1', key: 'abc' }, {}], origins: ['https://app.example.com'], procy_path: 'direct_first', path: '/api/v1/direct', stun_servers: ['stun.example.com:3478'] } });
		assert.deepEqual(s?.keys, [{ id: 'k1', key: 'abc' }]);
		assert.equal(s?.procyPath, 'direct_first');
		assert.equal(parseOrgDirect('<html>'), null);
	});
	it('takes a public key as a PEM block, base64 or base64url', () => {
		const { publicKey, privateKey } = generateKeyPairSync('ed25519');
		const x = publicKey.export({ format: 'jwk' }).x!;
		assert.equal(publicKeyOf(publicKey.export({ format: 'pem', type: 'spki' }) as string), x);
		assert.equal(publicKeyOf(x), x);
		assert.equal(publicKeyOf(Buffer.from(x, 'base64url').toString('base64')), x);
		assert.equal(publicKeyOf(privateKey.export({ format: 'pem', type: 'pkcs8' }) as string), '');
		assert.equal(publicKeyOf('hello'), '');
	});
	it('takes the address of a page for its origin', () => {
		assert.equal(originOf('App.example.com/page?x=1'), 'https://app.example.com');
		assert.equal(originOf('http://localhost:3000'), 'http://localhost:3000');
		for (const wrong of ['', '*', 'https://*.example.com', 'nothost', 'https://user@example.com']) assert.equal(originOf(wrong), '', wrong);
	});
});

describe('the test from this browser', () => {
	const line = (ip: string, type: string) => `a=candidate:1 1 udp 1 ${ip} 5000 typ ${type}\r\n`;
	it('sees at which end UDP is blocked', () => {
		assert.equal(hasPublicAddress(line('192.168.1.5', 'host') + line('abc.local', 'host')), false);
		assert.equal(hasPublicAddress(line('192.168.1.5', 'host') + line('203.0.113.1', 'srflx')), true);
		assert.equal(hasPublicAddress(line('203.0.113.9', 'host')), true);
		assert.equal(blockedAt(false, true), 'browser_udp');
		assert.equal(blockedAt(true, false), 'device_udp');
		assert.equal(blockedAt(false, false), 'both_udp');
		assert.equal(blockedAt(true, true), 'no_path');
	});
	it('says so', () => {
		assert.match(testText({ ok: true, code: '', detail: '', ms: 1234 }, 'files-1'), /files-1 connected directly after 1\.2 s/);
		assert.match(testText({ ok: false, code: 'no_direct_connection', detail: 'device_udp', ms: 1 }, 'files-1'), /network of files-1 blocks UDP/);
		assert.match(testText({ ok: false, code: 'something', detail: '', ms: 1 }, 'files-1'), /Try again/);
	});
	it('says when the browser has no WebRTC', async () => {
		assert.equal((await testDirect([], async () => ({ answers: [], code: '' }))).code, 'unsupported');
	});
});

describe('the calls', () => {
	it('go where the server has them', async () => {
		const calls: [string, string, unknown][] = [];
		const fetcher = (async (url: string, o: { method: string; body?: unknown }) => {
			calls.push([o.method, url, o.body]);
			return url === '/api/v1/direct-tunnels' ? { data: [raw()] } : url.endsWith('/check') ? { data: raw().check } : url.endsWith('/test') ? { data: { answers: ['sdp'], code: '' } } : { data: raw() };
		}) as unknown as $Fetch;
		const api = new DirectModule(fetcher);
		assert.equal((await api.list()).length, 1);
		await api.set('c/1', { tunnel: null });
		assert.equal((await api.check('c1')).result, parseCheck(raw().check).result);
		assert.deepEqual(await api.test('c1', 'offer'), { answers: ['sdp'], code: '' });
		assert.deepEqual(calls.map(c => `${c[0]} ${c[1]}`), [
			'GET /api/v1/direct-tunnels', 'PUT /api/v1/clients/c%2F1/direct', 'POST /api/v1/clients/c1/direct/check', 'POST /api/v1/clients/c1/direct/test',
		]);
		assert.deepEqual(calls[1]![2], { tunnel: null });
		assert.deepEqual(calls[3]![2], { offers: ['offer'] });
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
	aclIncludes, chooseUsername, PROCY_DOCS_URL, procyCommand, createTunnelOpener, deviceCredential, IDLE_MINUTES, normalizeIp, OwnAppError, problemText, reusableTunnel,
	sessionMethod, sshCommandLine, tunnelAccessText, usableUsername, type TunnelApi,
} from '../utils/ownApp.ts';
import type { Credential, Tunnel, TunnelPayload } from '../types.ts';

const IP = '203.0.113.7';

const tunnel = (over: Partial<Tunnel> = {}): Tunnel => ({
	id: '1', client_id: 'd1', protocol: 'tcp', rhost: '127.0.0.1', rport: '22', lport: '20417', scheme: 'ssh', acl: IP,
	http_proxy: false, tunnel_url: '', auto_close: 0, idle_timeout_minutes: 5, ...over,
} as Tunnel);

const credential = (over: Partial<Credential> = {}): Credential => ({
	id: 1, client_id: 'd1', type: 'ssh', username: 'ubuntu', domain: '', default: true, settings: {}, ...over,
} as Credential);

const apiError = (status: number, code: string, title = '') =>
	Object.assign(new Error('x'), { response: { status }, data: { errors: [{ code, title, detail: '' }] } });

/** A server with one device; counts what it was asked. */
const server = (over: Partial<TunnelApi> = {}, tunnels: Tunnel[] = []) => {
	const created: { id: string; payload: TunnelPayload }[] = [];
	const api: TunnelApi = {
		ip: async () => IP,
		tunnels: async () => tunnels,
		credentials: async () => [],
		sshUsername: async () => '',
		createTunnel: async (id, payload) => {
			created.push({ id, payload });
			return tunnel({ id: String(created.length), rport: payload.remote, scheme: payload.scheme, acl: payload.acl });
		},
		...over,
	};
	return { api, created };
};

describe('who a tunnel lets in', () => {
	it('knows single addresses, lists and ranges', () => {
		assert.equal(aclIncludes('203.0.113.7', IP), true);
		assert.equal(aclIncludes('198.51.100.1, 203.0.113.7', IP), true);
		assert.equal(aclIncludes('203.0.113.0/24', IP), true);
		assert.equal(aclIncludes('203.0.113.0/30', IP), false);
		assert.equal(aclIncludes('203.0.113.70', IP), false);
		assert.equal(aclIncludes('128.0.0.0/1', IP), true);
		assert.equal(aclIncludes('nonsense/24', IP), false);
		assert.equal(aclIncludes('203.0.113.7/99', IP), false);
	});
	it('does not count “everyone” as a list with the address', () => {
		for (const acl of ['', undefined, null, '0.0.0.0/0']) assert.equal(aclIncludes(acl, IP), false);
	});
	it('reads an IPv4 address written as IPv6', () => {
		assert.equal(normalizeIp('::ffff:203.0.113.7'), IP);
		assert.equal(normalizeIp(' 203.0.113.7 '), IP);
		assert.equal(normalizeIp('2001:db8::1'), '2001:db8::1');
	});
	it('says so in words', () => {
		assert.match(tunnelAccessText(tunnel(), IP), /Only your current address, 203\.0\.113\.7,.*5 minutes/);
		assert.match(tunnelAccessText(tunnel({ acl: '203.0.113.0/24', idle_timeout_minutes: 0 }), IP), /203\.0\.113\.0\/24/);
		assert.doesNotMatch(tunnelAccessText(tunnel({ idle_timeout_minutes: 0 }), IP), /closes/);
		assert.match(tunnelAccessText(tunnel({ idle_timeout_minutes: 1 }), IP), /1 minute /);
	});
});

describe('reusableTunnel', () => {
	const find = (t: Tunnel[]) => reusableTunnel(t, { port: 22, ip: IP })?.id;
	it('takes one to the same port of the device that lets this address in', () => {
		assert.equal(find([tunnel()]), '1');
		assert.equal(find([tunnel({ rhost: '0.0.0.0' })]), '1');
		assert.equal(find([tunnel({ acl: '203.0.113.0/24' }), tunnel({ id: '2' })]), '2');
	});
	it('never takes one for other addresses, for everyone, or to something else', () => {
		assert.equal(find([tunnel({ acl: '198.51.100.1' })]), undefined);
		assert.equal(find([tunnel({ acl: '' })]), undefined);
		assert.equal(find([tunnel({ rport: '2222' })]), undefined);
		assert.equal(find([tunnel({ rhost: '192.168.1.5' })]), undefined);
		assert.equal(find([tunnel({ protocol: 'udp' })]), undefined);
		assert.equal(find([tunnel({ http_proxy: true })]), undefined);
	});
	it('leaves one alone that closes at a fixed time, unless the server has no room for another', () => {
		const closing = [tunnel({ auto_close: 60e9 })];
		assert.equal(find(closing), undefined);
		assert.equal(reusableTunnel(closing, { port: 22, ip: IP, anyLifetime: true })?.id, '1');
	});
});

describe('usernames', () => {
	it('refuses what an SSH client could take for an option', () => {
		assert.equal(usableUsername(' jo '), 'jo');
		assert.equal(usableUsername('-oProxyCommand=x'), '');
		assert.equal(usableUsername('jo\nalternate shell:s:x'), '');
		assert.equal(usableUsername(undefined), '');
	});
	it('quotes unusual ones in the command, so that pasting it runs nothing else', () => {
		assert.equal(sshCommandLine('host', '20417', 'jo'), 'ssh -p 20417 jo@host');
		assert.equal(sshCommandLine('host', '20417', ''), 'ssh -p 20417 host');
		assert.equal(sshCommandLine('host', '20417', 'CORP\\jo'), 'ssh -p 20417 \'CORP\\jo\'@host');
		assert.equal(sshCommandLine('host', '20417', 'a;reboot'), 'ssh -p 20417 \'a;reboot\'@host');
		assert.equal(sshCommandLine('host', '20417', 'a\'$(x)'), 'ssh -p 20417 \'a\'\\\'\'$(x)\'@host');
	});
	it('prefers the one typed here until the saved one changes', () => {
		assert.equal(chooseUsername('ubuntu', undefined, 'root'), 'ubuntu');
		assert.equal(chooseUsername('', undefined, 'root'), 'root');
		assert.equal(chooseUsername('ubuntu', { saved: 'ubuntu', used: 'jo' }, 'root'), 'jo');
		assert.equal(chooseUsername('admin', { saved: 'ubuntu', used: 'jo' }, 'root'), 'admin');
		assert.equal(chooseUsername('', { saved: '', used: 'jo' }), 'jo');
	});
});

describe('deviceCredential', () => {
	it('skips those for machines behind the device', () => {
		const behind = credential({ type: 'rdp', settings: { host: '192.168.1.5' } });
		assert.equal(deviceCredential([behind, credential()], 'rdp'), undefined);
		assert.equal(deviceCredential([behind, credential({ id: 7, type: 'rdp', settings: { host: '127.0.0.1' } })], 'rdp')?.id, 7);
	});
});

describe('opening the tunnel', () => {
	const device = { id: 'd1', name: 'web-01' };
	it('is for this address only and closes itself', async () => {
		const { api, created } = server();
		const ready = await createTunnelOpener(api)(device, 'ssh');
		assert.deepEqual(created, [{ id: 'd1', payload: {
			'remote': '22', 'scheme': 'ssh', 'acl': IP, 'protocol': 'tcp', 'idle-timeout-minutes': IDLE_MINUTES,
		} }]);
		assert.equal(ready.ip, IP);
		assert.equal(ready.username, '');
	});
	it('uses the port and username of the credential for the device itself', async () => {
		const { api, created } = server({ credentials: async () => [
			credential({ username: 'other', settings: { host: '192.168.1.5', port: 2200 } }),
			credential({ type: 'rdp', username: 'jo', domain: 'CORP', settings: { host: 'localhost', port: 3390 } }),
			credential({ username: 'deploy', settings: { port: 2222 } }),
		] });
		const open = createTunnelOpener(api);
		assert.equal((await open(device, 'ssh')).username, 'deploy');
		assert.equal((await open(device, 'rdp')).username, 'CORP\\jo');
		assert.deepEqual(created.map(c => c.payload.remote), ['2222', '3390']);
		assert.deepEqual(created.map(c => c.payload.scheme), ['ssh', 'rdp']);
	});
	it('works without credentials: the older username entry, the usual ports', async () => {
		const { api, created } = server({ credentials: async () => {
			throw apiError(409, '');
		}, sshUsername: async () => 'legacy' });
		assert.equal((await createTunnelOpener(api)(device, 'ssh')).username, 'legacy');
		assert.equal((await createTunnelOpener(api)(device, 'rdp')).username, '');
		assert.deepEqual(created.map(c => c.payload.remote), ['22', '3389']);
	});
	it('reuses one that lets this address in, and opens its own next to any other', async () => {
		const mine = server({}, [tunnel({ id: '9' })]);
		assert.equal((await createTunnelOpener(mine.api)(device, 'ssh')).tunnel.id, '9');
		assert.equal(mine.created.length, 0);
		const others = server({}, [tunnel({ id: '9', acl: '198.51.100.1' })]);
		await createTunnelOpener(others.api)(device, 'ssh');
		assert.equal(others.created.length, 1);
	});
	it('makes one tunnel of a double click, and another one later', async () => {
		const { api, created } = server();
		const open = createTunnelOpener(api);
		const [a, b] = await Promise.all([open(device, 'ssh'), open(device, 'ssh')]);
		assert.equal(a, b);
		assert.equal(created.length, 1);
		await Promise.all([open({ id: 'd2', name: '' }, 'ssh'), open(device, 'rdp')]);
		assert.equal(created.length, 3);
	});
	it('takes the tunnel another tab opened in the meantime', async () => {
		const list: Tunnel[] = [];
		const { api } = server({ tunnels: async () => [...list], createTunnel: async () => {
			list.push(tunnel({ id: '5', auto_close: 60e9 }));
			throw apiError(400, 'ERR_CODE_TUNNEL_TO_PORT_EXIST');
		} });
		assert.equal((await createTunnelOpener(api)(device, 'ssh')).tunnel.id, '5');
	});
	it('refuses a device without an ID and an address tunnels can’t let in', async () => {
		const { api, created } = server();
		await assert.rejects(createTunnelOpener(api)({ id: '' }, 'ssh'));
		await assert.rejects(createTunnelOpener({ ...api, ip: async () => '2001:db8::1' })(device, 'ssh'), (e: OwnAppError) => e.code === 'ipv6');
		await assert.rejects(createTunnelOpener({ ...api, ip: async () => '' })(device, 'ssh'), (e: OwnAppError) => e.code === 'no_ip');
		assert.equal(created.length, 0);
	});
	it('can be tried again after a failure', async () => {
		let fail = true;
		const { api } = server({ createTunnel: async () => {
			if (fail) throw apiError(500, '', 'no ports available');
			return tunnel();
		} });
		const open = createTunnelOpener(api);
		await assert.rejects(open(device, 'ssh'));
		fail = false;
		assert.equal((await open(device, 'ssh')).tunnel.id, '1');
	});
});

describe('problems in plain words', () => {
	const text = (err: unknown, kind: 'ssh' | 'rdp' = 'ssh') => {
		const p = problemText(err, { kind, deviceName: 'web-01' });
		return `${p.title} ${p.text}`;
	};
	it('explains what the server refuses', () => {
		assert.match(text(apiError(404, '', 'client with id d1 not found')), /web-01 is offline/);
		assert.match(text(apiError(500, '', 'client is not connected')), /offline/);
		assert.match(text(apiError(500, '', 'no ports available')), /no free port/);
		assert.match(text(apiError(403, '', 'forbidden')), /permission/);
		assert.match(text(apiError(403, 'ERR_CODE_TRANSFER_LIMIT')), /transfer/i);
		assert.match(text(apiError(400, 'ERR_CODE_REMOTE_PORT_NOT_OPEN')), /SSH server/);
		assert.match(text(apiError(400, 'ERR_CODE_REMOTE_PORT_NOT_OPEN'), 'rdp'), /Remote Desktop/);
		assert.match(text(apiError(400, '', 'Tunnel destination is not allowed by client configuration.')), /tunnel_allowed/);
		assert.match(text(apiError(404, '', 'failed to start tunnel for client with id d1 due to client being paused (reason = x)')), /paused/);
		assert.match(text(new OwnAppError('ipv6')), /IPv6/);
		assert.match(text(new OwnAppError('unavailable')), /doesn’t offer/);
		assert.match(text(new TypeError('Failed to fetch')), /reach the server/);
		assert.match(text(apiError(418, '', 'something new')), /something new/i);
	});
});

describe('sessionMethod', () => {
	it('follows the preference where there is a choice', () => {
		assert.equal(sessionMethod('browser', { browser: true, app: true }), 'browser');
		assert.equal(sessionMethod('app', { browser: true, app: true }), 'app');
		assert.equal(sessionMethod('app', { browser: true, app: false }), 'browser');
		assert.equal(sessionMethod('browser', { browser: false, app: true }), 'app');
		assert.equal(sessionMethod('browser', { browser: false, app: false }), null);
		assert.equal(sessionMethod('garbage', { browser: true, app: true }), 'browser');
	});
});

describe('the procy command', () => {
	it('names the device as it is when that is safe', () => {
		assert.equal(procyCommand('ssh', 'web-01'), 'procy ssh web-01');
		assert.equal(procyCommand('rdp', 'PACS.gateway_2'), 'procy rdp PACS.gateway_2');
	});
	it('quotes a name the same way for Bash and PowerShell', () => {
		assert.equal(procyCommand('ssh', 'my pc'), 'procy ssh \'my pc\'');
		assert.equal(procyCommand('ssh', 'a;reboot'), 'procy ssh \'a;reboot\'');
		assert.equal(procyCommand('ssh', '$(x)`y`'), 'procy ssh \'$(x)`y`\'');
		assert.equal(procyCommand('ssh', '@all'), 'procy ssh \'@all\'');
		assert.equal(procyCommand('ssh', 'it\'s mine'), 'procy ssh "it\'s mine"');
		assert.equal(procyCommand('ssh', 'say “hi”'), 'procy ssh \'say “hi”\'');
	});
	it('ends the options before a name that starts with -', () => {
		assert.equal(procyCommand('ssh', '-x'), 'procy ssh -- \'-x\'');
		assert.equal(procyCommand('rdp', '--help'), 'procy rdp -- \'--help\'');
	});
	it('uses the id for a name no quoting keeps the same in both shells', () => {
		assert.equal(procyCommand('ssh', 'it\'s $HOME', { id: 'b2c1-77' }), 'procy ssh b2c1-77');
		assert.equal(procyCommand('ssh', 'it’s “hi”', { id: 'b2c1-77' }), 'procy ssh b2c1-77');
		assert.equal(procyCommand('ssh', 'a\nb', { id: 'b2c1-77' }), 'procy ssh b2c1-77');
		assert.equal(procyCommand('ssh', '', { id: 'b2c1-77' }), 'procy ssh b2c1-77');
		assert.equal(procyCommand('ssh', 'it\'s $HOME'), null);
	});
	it('adds a remote desktop port only when it isn\'t the usual one', () => {
		assert.equal(procyCommand('rdp', 'pc', { port: 3389 }), 'procy rdp pc');
		assert.equal(procyCommand('rdp', 'pc', { port: 3390 }), 'procy rdp pc 3390');
		assert.equal(procyCommand('ssh', 'pc', { port: 2222 }), 'procy ssh pc');
	});
	it('links to the page that explains it', () => {
		assert.match(PROCY_DOCS_URL, /^https:\/\/procy\.sh\/docs\/remote-access\/connecting-with-procy\/$/);
	});
});

describe('the own app dialog', () => {
	const file = readFileSync(fileURLToPath(new URL('../components/device/OwnAppDialog.vue', import.meta.url)), 'utf-8');
	const source = file.slice(file.indexOf('<template>'));
	it('shows the procy command first and the tunnel under "Without procy"', () => {
		const procy = source.indexOf(':command="procy"');
		const without = source.indexOf('Without procy');
		const tunnel = source.indexOf('Opening a tunnel');
		assert.ok(procy > 0, 'the procy command is shown');
		assert.ok(without > procy, '"Without procy" comes after it');
		assert.ok(tunnel > without, 'the tunnel is under "Without procy"');
		assert.ok(source.includes('PROCY_DOCS_URL'), 'it links to "Install procy"');
	});
});

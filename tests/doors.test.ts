import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	checkDoorForm, configPath, DOORS_CLAIM, doorErrorOf, doorPath, doorStatus, emptyDoorForm, firewallCommand, formOfDoor,
	inputOfDoor, inputOfForm, isLoopback, joinAddress, keyCommand, linesReady, needsConfigChange, needsDoorsEnabled, networkOf, osKind, parseDoor, parseDoors, parseIp,
	restartCommand, sourceProblem, splitAddress, splitSources, suggestedAddresses, type Door, type DoorForm,
} from '../utils/doors.ts';

const raw = (over: Record<string, unknown> = {}) => ({
	id: 'd1', name: 'Warehouse to ERP',
	entry_client_id: 'c1', listen: '192.0.2.20:11112', sources: ['192.0.2.31/32', '192.0.2.32/32'],
	exit_client_id: 'c2', target: '127.0.0.1:11112', enabled: true,
	status: 'listening', status_detail: '',
	entry_name: 'warehouse-gateway', exit_name: 'erp-gateway',
	entry_fingerprint: 'SHA256:entry', exit_fingerprint: 'SHA256:exit',
	entry_config: '[[doors.entry]]\n  listen = \'192.0.2.20:11112\'\n', exit_config: '[[doors.exit]]\n  target = \'127.0.0.1:11112\'\n',
	open_connections: 2, today: { connections: 148, denied: 3, failed: 0, bytes: 6_200_000_000 },
	...over,
});
const door = (over: Record<string, unknown> = {}): Door => parseDoor(raw(over))!;
const form = (over: Partial<DoorForm> = {}): DoorForm => ({
	name: 'Warehouse to ERP', entryId: 'c1', listenHost: '192.0.2.20', listenPort: '11112', sources: '192.0.2.31', exitId: 'c2',
	targetHost: '127.0.0.1', targetPort: '11112', enabled: true, ...over,
});
const apiError = (code: string, title: string, status = 400) => ({ response: { status }, data: { errors: [{ code, title }] } });

describe('the doors of an answer', () => {
	it('reads the contract', () => {
		const d = door();
		assert.equal(d.name, 'Warehouse to ERP');
		assert.equal(d.entryName, 'warehouse-gateway');
		assert.equal(d.status, 'listening');
		assert.deepEqual(d.today, { connections: 148, denied: 3, failed: 0, bytes: 6_200_000_000 });
	});
	it('names a device by its ID when the name is missing, and knows no status it hasn’t heard of', () => {
		const d = door({ entry_name: '', status: 'new_status', today: null, sources: null });
		assert.equal(d.entryName, 'c1');
		assert.equal(d.status, '');
		assert.equal(d.today.bytes, 0);
		assert.deepEqual(d.sources, []);
	});
	it('is no list of doors when the answer is something else, such as a web page', () => {
		assert.equal(parseDoors('<!DOCTYPE html>'), null);
		assert.equal(parseDoors({ data: null }), null);
		assert.deepEqual(parseDoors({ data: [] }), []);
		assert.equal(parseDoors({ data: [raw(), { name: 'no ID' }] })?.length, 1);
	});
});

describe('status', () => {
	it('names the device, and says what to do', () => {
		assert.equal(doorStatus(door()).label, 'Listening');
		assert.equal(doorStatus(door({ status: 'disabled' })).label, 'Turned off');
		assert.equal(doorStatus(door({ status: 'entry_offline' })).label, 'warehouse-gateway is offline');
		assert.equal(doorStatus(door({ status: 'exit_offline' })).label, 'erp-gateway is offline');
		assert.equal(doorStatus(door({ status: 'exit_needs_update' })).label, 'erp-gateway needs an update');
		assert.equal(doorStatus(door({ status: 'entry_no_key' })).label, 'warehouse-gateway can’t read its key');
		assert.equal(doorStatus(door({ status: 'address_in_use' })).label, 'Address in use');
		for (const status of ['disabled', 'entry_offline', 'exit_offline', 'entry_needs_update', 'exit_needs_update', 'entry_no_key', 'exit_no_key', 'entry_not_configured', 'exit_not_configured', 'address_in_use', 'error', 'unheard_of']) {
			assert.notEqual(doorStatus(door({ status })).todo, '', status);
		}
	});
	it('doesn’t ask for a client update while the server is being updated', () => {
		const s = doorStatus(door({ status: 'exit_needs_update', status_detail: 'the server node of the exit device erp-gateway is still being updated' }));
		assert.equal(s.label, 'Procy is being updated');
		assert.doesNotMatch(s.todo, /client/);
	});
	it('shows the server’s detail with every status, also when the door listens', () => {
		const s = doorStatus(door({ status_detail: 'the entry device\'s own config allows fewer sources than the door' }));
		assert.equal(s.label, 'Listening');
		assert.equal(s.tone, 'ok');
		assert.equal(s.detail, 'The entry device\'s own config allows fewer sources than the door.');
		assert.equal(doorStatus(door({ status: 'entry_offline', status_detail: 'the entry device warehouse-gateway isn\'t connected' })).detail, 'The entry device warehouse-gateway isn\'t connected.');
		assert.equal(doorStatus(door()).detail, '');
	});
	it('tells missing from different in a config', () => {
		const at = (status: string, status_detail: string) => doorStatus(door({ status, status_detail }));
		assert.equal(at('exit_not_configured', 'target 127.0.0.1:11112 isn\'t in a [[doors.exit]] of the exit device erp-gateway').label, 'Missing in erp-gateway’s config');
		assert.equal(at('entry_not_configured', '[doors] isn\'t enabled in the rport.conf of the entry device warehouse-gateway').label, 'Missing in warehouse-gateway’s config');
		const off = at('entry_not_configured', '[doors] isn\'t enabled in the rport.conf of the entry device warehouse-gateway: it has enabled = false, which turns its tunnels to other devices off');
		assert.equal(off.label, 'Turned off in warehouse-gateway’s config');
		assert.match(off.todo ?? '', /^Remove enabled = false from \[doors\] in warehouse-gateway’s config/);
		assert.equal(at('entry_not_configured', 'target: the entry device\'s config has a:1 for listen b:2, the door has c:3').label, 'Different in warehouse-gateway’s config');
		const key = at('entry_not_configured', 'exit_key: the entry device\'s config has SHA256:a, but the key of the exit device erp-gateway is SHA256:b');
		assert.equal(key.label, 'Different in warehouse-gateway’s config');
		assert.match(key.todo, /Print the key on erp-gateway itself/);
		assert.match(key.detail, /^Exit_key|^exit_key/);
		assert.match(at('exit_not_configured', 'entry_keys for target t on the exit device erp-gateway lack the key of the entry device warehouse-gateway, SHA256:a').todo, /Print the key on warehouse-gateway itself/);
	});
	it('waits for the first answer without calling it an error', () => {
		const s = doorStatus(door({ status: 'error', status_detail: 'the entry device warehouse-gateway hasn\'t answered for this door yet' }));
		assert.equal(s.label, 'Waiting for warehouse-gateway');
		assert.equal(s.tone, 'neutral');
		assert.equal(doorStatus(door({ status: 'error', status_detail: 'can\'t listen on 192.0.2.20:515: permission denied' })).tone, 'danger');
	});
});

describe('addresses', () => {
	it('splits and joins host and port, IPv6 in brackets', () => {
		assert.deepEqual(splitAddress('192.0.2.20:11112'), { host: '192.0.2.20', port: '11112' });
		assert.deepEqual(splitAddress('[2001:db8::1]:515'), { host: '2001:db8::1', port: '515' });
		assert.deepEqual(splitAddress('printer.example:515'), { host: 'printer.example', port: '515' });
		assert.equal(splitAddress('2001:db8::1'), null);
		assert.equal(splitAddress('192.0.2.20'), null);
		assert.equal(joinAddress('2001:db8::1', '515'), '[2001:db8::1]:515');
		assert.equal(joinAddress('[::1]', '515'), '[::1]:515');
		assert.equal(joinAddress(' 192.0.2.20 ', ' 515 '), '192.0.2.20:515');
	});
	it('reads IP addresses strictly', () => {
		assert.equal(parseIp('192.0.2.20')?.version, 4);
		assert.equal(parseIp('2001:DB8::1')?.text, '2001:db8::1');
		for (const bad of ['', '192.0.2', '192.0.2.256', '192.0.2.01', 'fe80::1%eth0', 'printer.example', '1234', '::1/128', '1::2::3']) assert.equal(parseIp(bad), null, bad);
	});
	it('knows what stays on a device', () => {
		for (const host of ['127.0.0.1', '127.8.0.1', '::1', '[::1]', 'localhost', 'LOCALHOST']) assert.equal(isLoopback(host), true, host);
		for (const host of ['192.0.2.1', '0.0.0.0', '::', 'localhost.example']) assert.equal(isLoopback(host), false, host);
	});
	it('fills in the network of the entry’s address', () => {
		assert.equal(networkOf('192.0.2.20'), '192.0.2.0/24');
		assert.equal(networkOf('127.0.0.1'), '127.0.0.0/8');
		assert.equal(networkOf('::1'), '::1');
		assert.equal(networkOf('2001:db8:1:2::5'), '2001:db8:1:2::/64');
		assert.equal(networkOf('0.0.0.0', ['127.0.0.1', '192.0.2.20']), '192.0.2.0/24');
		assert.equal(networkOf('0.0.0.0'), '');
		assert.equal(networkOf('gateway'), '');
	});
	it('offers the addresses a device can listen on', () => {
		assert.deepEqual(suggestedAddresses(['127.0.0.1', '192.0.2.20', '169.254.1.1', '192.0.2.20', 'x']), ['192.0.2.20']);
		assert.deepEqual(suggestedAddresses(undefined), []);
	});
});

describe('allowed sources', () => {
	it('takes one per line, or with commas', () => {
		assert.deepEqual(splitSources('192.0.2.31, 192.0.2.32\n\n 192.0.2.0/28 '), ['192.0.2.31', '192.0.2.32', '192.0.2.0/28']);
	});
	it('refuses everyone, ranges that are too wide, and names', () => {
		for (const s of ['0.0.0.0/0', '::/0', '192.0.2.1/0']) assert.match(sourceProblem(s), /every address/, s);
		for (const s of ['0.0.0.0/1', '10.0.0.0/7', '2001:db8::/31', '::ffff:10.0.0.0/103']) assert.match(sourceProblem(s), /too wide/, s);
		for (const s of ['gateway', '192.0.2.0/33', '192.0.2.0/', '2001:db8::/129', '192.0.2.0/24/1']) assert.match(sourceProblem(s), /isn’t an address or a range/, s);
		for (const s of ['192.0.2.31', '10.0.0.0/8', '2001:db8::/32', '::1', '::ffff:192.0.2.1/128']) assert.equal(sourceProblem(s), '', s);
	});
});

describe('the form', () => {
	it('accepts a door as in the spec', () => {
		assert.deepEqual(checkDoorForm(form()), {});
		assert.deepEqual(inputOfForm(form({ name: ' Warehouse to ERP ', listenHost: '::1', sources: '::1' })), {
			name: 'Warehouse to ERP', entry_client_id: 'c1', listen: '[::1]:11112', sources: ['::1'], exit_client_id: 'c2', target: '127.0.0.1:11112', enabled: true,
		});
	});
	it('asks for everything that is missing', () => {
		assert.deepEqual(Object.keys(checkDoorForm(emptyDoorForm())).sort(), ['entryId', 'exitId', 'listenHost', 'listenPort', 'name', 'sources', 'targetHost', 'targetPort']);
	});
	it('refuses the same device twice', () => {
		assert.match(checkDoorForm(form({ exitId: 'c1' })).exitId!, /another device/);
	});
	it('listens on an IP address only, and leads to one host', () => {
		assert.match(checkDoorForm(form({ listenHost: 'gateway' })).listenHost!, /IP address/);
		assert.equal(checkDoorForm(form({ targetHost: 'printer.example' })).targetHost, undefined);
		for (const targetHost of ['192.0.2.0/24', 'a b', '-x', '192.0.2.999', 'a..b', 'http://printer']) assert.ok(checkDoorForm(form({ targetHost })).targetHost, targetHost);
	});
	it('checks ports', () => {
		for (const listenPort of ['', '0', '65536', '1.5', 'x']) assert.ok(checkDoorForm(form({ listenPort })).listenPort, listenPort);
		assert.equal(checkDoorForm(form({ listenPort: '515' })).listenPort, undefined);
	});
	it('refuses everyone as a source', () => {
		assert.match(checkDoorForm(form({ sources: '192.0.2.31\n0.0.0.0/0' })).sources!, /every address/);
	});
	it('a door on the device itself needs the device itself as a source', () => {
		assert.match(checkDoorForm(form({ listenHost: '127.0.0.1' })).sources!, /127\.0\.0\.0\/8/);
		assert.equal(checkDoorForm(form({ listenHost: '127.0.0.1', sources: '127.0.0.0/8' })).sources, undefined);
	});
	it('reads a door back for editing', () => {
		assert.deepEqual(formOfDoor(door()), form({ sources: '192.0.2.31\n192.0.2.32' }));
		assert.deepEqual(inputOfDoor(door(), false), { ...inputOfForm(formOfDoor(door())), sources: ['192.0.2.31/32', '192.0.2.32/32'], enabled: false });
	});
	it('knows which edits need the configs changed too', () => {
		assert.equal(needsConfigChange(door(), door({ name: 'Other', enabled: false })), false);
		for (const over of [{ listen: '192.0.2.20:515' }, { target: 'printer.example:515' }, { sources: ['192.0.2.0/24'] }, { exit_client_id: 'c3' }]) {
			assert.equal(needsConfigChange(door(), door(over)), true);
		}
	});
});

describe('the words', () => {
	it('call it a tunnel in everything that this website writes itself', () => {
		const refusals = [
			apiError('listen_taken', '', 409), apiError('too_many', '', 422), apiError('invalid_door', ''),
			{ response: { status: 403 } }, { response: { status: 404 } },
		].map(e => doorErrorOf(e).text);
		const statuses = ['disabled', 'entry_offline', 'exit_offline', 'entry_needs_update', 'exit_needs_update', 'entry_no_key', 'exit_no_key', 'entry_not_configured', 'exit_not_configured', 'address_in_use', 'error', 'unheard_of']
			.map(status => doorStatus(door({ status }))).flatMap(s => [s.label, s.todo]);
		const form = Object.values(checkDoorForm(emptyDoorForm()));
		for (const text of [...refusals, ...statuses, ...form]) assert.doesNotMatch(text, /\bdoors?\b/i);
	});
	it('reads a server that says tunnel as well as one that says door', () => {
		for (const word of ['door', 'tunnel']) {
			const detail = `target: the entry device's config has a:1 for listen b:2, the ${word} has c:3`;
			assert.equal(doorStatus(door({ status: 'entry_not_configured', status_detail: detail })).label, 'Different in warehouse-gateway’s config');
		}
	});
});

describe('the server’s refusals', () => {
	it('go to the field they are about', () => {
		assert.deepEqual(doorErrorOf(apiError('invalid_door', 'sources: the source "x" isn\'t an address or a CIDR')), { field: 'sources', text: 'The source "x" isn\'t an address or a CIDR' });
		assert.equal(doorErrorOf(apiError('invalid_door', 'exit_client_id: no device c9 in this organization')).field, 'exitId');
	});
	it('say what to do', () => {
		const taken = doorErrorOf(apiError('listen_taken', 'the entry client already has a door on this address', 409));
		assert.equal(taken.field, 'listenPort');
		assert.match(taken.text, /already has a tunnel on this address.*another port/);
		assert.match(doorErrorOf(apiError('too_many', 'x', 422)).text, /Delete one you don’t need/);
		assert.match(doorErrorOf({ response: { status: 403 } }).text, /administrators/i);
		assert.match(doorErrorOf({ response: { status: 404 } }).text, /no longer exists/);
		assert.match(doorErrorOf(new Error('fetch failed')).text, /fetch failed.*Try again/);
	});
});

describe('what each device needs', () => {
	it('names the file on each system', () => {
		assert.equal(configPath('linux'), '/etc/rport/rport.conf');
		assert.equal(configPath('windows'), 'C:\\Program Files\\rport\\rport.conf');
		assert.equal(osKind({ os_kernel: 'Windows' }), 'windows');
		assert.equal(osKind({ os_kernel: 'linux' }), 'linux');
		assert.equal(osKind({ os_kernel: 'darwin' }), 'other');
		assert.equal(osKind(undefined), null);
	});
	it('asks for enabled = true only where the client needs it', () => {
		for (const version of ['0.33.0', '0.33.4', 'v0.33.1', '0.33.0-rc.2', '0.9.14', '', undefined, null, 'SNAPSHOT']) assert.equal(needsDoorsEnabled(version), true, String(version));
		for (const version of ['0.34.0', '0.34.0-rc.1', 'v0.34.0-rc.2', '0.34.0-alpha.1+abc', '0.34.1', '0.35.0', '0.100.0', '1.0.0', '1.0']) assert.equal(needsDoorsEnabled(version), false, version);
	});
	it('offers lines for pasting only when they have the other device’s key', () => {
		assert.equal(linesReady(door(), 'entry'), true);
		assert.equal(linesReady(door(), 'exit'), true);
		assert.equal(linesReady(door({ exit_fingerprint: '' }), 'entry'), false);
		assert.equal(linesReady(door({ exit_fingerprint: '' }), 'exit'), true);
		assert.equal(linesReady(door({ exit_config: '# [[doors.exit]]\n#   target = \'127.0.0.1:11112\'\n\n' }), 'exit'), false);
		assert.equal(linesReady(door({ entry_config: '[[doors.entry]]\n  exit_key = \'SHA256:…\'\n' }), 'entry'), false);
		assert.equal(linesReady(door({ entry_config: '' }), 'entry'), false);
		assert.equal(linesReady(door({ entry_config: '[[doors.entry]]\n  # door a … b\n  exit_key = \'SHA256:abc\'\n' }), 'entry'), true);
	});
	it('gives PowerShell for Windows, and never SSH', () => {
		assert.equal(keyCommand('windows'), '& \'C:\\Program Files\\rport\\rport.exe\' --print-device-key -c \'C:\\Program Files\\rport\\rport.conf\'');
		assert.match(keyCommand('linux'), /rport --print-device-key/);
		assert.equal(restartCommand('windows'), 'Restart-Service rport');
		assert.equal(restartCommand('linux'), 'sudo systemctl restart rport');
		assert.equal(restartCommand('other'), '');
		assert.equal(firewallCommand(door()), 'New-NetFirewallRule -DisplayName \'Procy tunnel 11112\' -Direction Inbound -Protocol TCP -LocalPort 11112 -RemoteAddress 192.0.2.31,192.0.2.32 -Action Allow');
		assert.equal(firewallCommand(door({ listen: '127.0.0.1:11112' })), '');
		for (const text of [keyCommand('windows'), restartCommand('windows'), firewallCommand(door())]) assert.doesNotMatch(text, /ssh/i);
	});
});

describe('the path', () => {
	it('says what isn’t encrypted at both ends', () => {
		const p = doorPath(door({ target: '192.0.2.200:515' }));
		assert.equal(p.before, 'Not encrypted by Procy');
		assert.equal(p.after, 'Not encrypted by Procy');
	});
	it('says when an end stays on its device', () => {
		assert.equal(doorPath(door()).after, 'Stays on erp-gateway');
		assert.equal(doorPath(door({ listen: '127.0.0.1:515' })).before, 'Stays on warehouse-gateway');
		assert.equal(doorPath(door({ target: '[::1]:515' })).after, 'Stays on erp-gateway');
	});
	it('claims exactly one thing', () => {
		assert.equal(DOORS_CLAIM, 'Procy servers relay this traffic encrypted and don\'t see its contents.');
	});
});

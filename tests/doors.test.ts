import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	checkDoorForm, configPath, DELETION_UNSEEN_NOTE, deviceDeletionEffects, deviceLinesReady, deviceStatus, DOOR_MAX_DEVICES, DOORS_CLAIM, DOORS_FAILOVER_DOCS_URL, DOORS_FAILOVER_NOTE, DOORS_SHARED_ADDRESS_NOTE,
	devicesInForm, devicesNeedingLines, doorErrorOf, doorPath, doorStatus, doorWay, emptyDoorForm, firewallCommand, formOfDoor, inputOfDoor, inputOfForm, isGroup, isLoopback, joinAddress,
	keyCommand, linesReady, listNames, missingKeysFor, moveDevice, needsConfigChange, needsDoorsEnabled, needsLines, networkOf, osKind, parseDoor, parseDoors, parseIp,
	removeDevice, restartCommand, setDevicesInForm, sourceProblem, splitAddress, splitSources, suggestedAddresses, withOthers, type Door, type DoorForm,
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
	targetHost: '127.0.0.1', targetPort: '11112', enabled: true, moreEntryIds: [], moreExitIds: [], path: 'relay', ...over,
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

describe('the devices in the list', () => {
	it('names the first device and counts the others', () => {
		assert.equal(withOthers('app-gw-1', ['c1']), 'app-gw-1');
		assert.equal(withOthers('app-gw-1', []), 'app-gw-1');
		assert.equal(withOthers('app-gw-1', ['c1', 'c3', 'c4']), 'app-gw-1 +2');
		const d = door({ exit_name: 'db-gateway', exit_client_ids: ['c2', 'c5'] });
		assert.equal(withOthers(d.exitName, d.exitIds), 'db-gateway +1');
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
		assert.deepEqual(inputOfForm(form({ name: ' Warehouse to ERP ', listenHost: '::1', sources: '::1' }), true), {
			name: 'Warehouse to ERP', entry_client_id: 'c1', entry_client_ids: ['c1'], listen: '[::1]:11112', sources: ['::1'], exit_client_id: 'c2', exit_client_ids: ['c2'],
			target: '127.0.0.1:11112', enabled: true,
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
		assert.deepEqual(inputOfDoor(door(), false, true), { ...inputOfForm(formOfDoor(door()), true), sources: ['192.0.2.31/32', '192.0.2.32/32'], enabled: false });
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

// ---- Several entry or exit devices (failover, #41) ----

const device = (client_id: string, role: 'entry' | 'exit', over: Record<string, unknown> = {}) => ({
	client_id, role, name: `${client_id}-gw`, fingerprint: `SHA256:${client_id}`, status: role === 'entry' ? 'listening' : 'ready', detail: '',
	config: role === 'entry' ? '[[doors.entry]]\n  exit_key = \'SHA256:x1\'\n' : '[[doors.exit]]\n  entry_keys = [\'SHA256:e1\']\n', open: 0, ...over,
});
const group = (over: Record<string, unknown> = {}, devices: unknown[] = [device('e1', 'entry', { open: 2 }), device('e2', 'entry'), device('x1', 'exit'), device('x2', 'exit')]): Door => door({
	entry_client_id: 'e1', entry_client_ids: ['e1', 'e2'], exit_client_id: 'x1', exit_client_ids: ['x1', 'x2'],
	entry_name: 'e1-gw', exit_name: 'x1-gw', devices, ...over,
});

describe('a tunnel with several devices', () => {
	it('reads the lists and the state of each device', () => {
		const d = group();
		assert.deepEqual(d.entryIds, ['e1', 'e2']);
		assert.deepEqual(d.exitIds, ['x1', 'x2']);
		assert.equal(isGroup(d), true);
		assert.deepEqual(d.devices.map(x => `${x.role}:${x.clientId}:${x.status}`), ['entry:e1:listening', 'entry:e2:listening', 'exit:x1:ready', 'exit:x2:ready']);
		assert.equal(d.devices[0]!.open, 2);
		assert.equal(d.devices[0]!.name, 'e1-gw');
	});
	it('makes one entry and one exit out of an answer without the lists, as an older server sends', () => {
		const d = door();
		assert.deepEqual(d.entryIds, ['c1']);
		assert.deepEqual(d.exitIds, ['c2']);
		assert.equal(isGroup(d), false);
		assert.deepEqual(d.devices.map(x => [x.role, x.clientId, x.name, x.config === (x.role === 'entry' ? d.entryConfig : d.exitConfig)]), [
			['entry', 'c1', 'warehouse-gateway', true], ['exit', 'c2', 'erp-gateway', true],
		]);
	});
	it('keeps the order of the lists, names a device by its ID, and skips what isn’t a device', () => {
		const d = group({}, [device('e1', 'entry', { name: '' }), { client_id: 'z', role: 'middle' }, { role: 'exit' }, device('x1', 'exit', { status: 'new' })]);
		assert.deepEqual(d.devices.map(x => x.clientId), ['e1', 'x1']);
		assert.equal(d.devices[0]!.name, 'e1');
		assert.equal(d.devices[1]!.status, '');
	});
	it('takes the first of the list when the single field is missing', () => {
		const d = door({ entry_client_id: '', entry_client_ids: ['e1', 'e2'] });
		assert.equal(d.entryId, 'e1');
	});
	it('is degraded, a warning and not an error, when some devices don’t work', () => {
		const s = doorStatus(group({ status: 'degraded', status_detail: 'it works through 1 of 2 entry and 2 of 2 exit devices; the entry device e2-gw isn\'t connected' }));
		assert.equal(s.label, 'Degraded');
		assert.equal(s.tone, 'warn');
		assert.match(s.detail, /^It works through 1 of 2 entry/);
		assert.notEqual(s.todo, '');
	});
	it('names the device that has the problem, also when it isn’t the first', () => {
		const d = group({ status: 'entry_offline', status_detail: 'the entry device e2-gw isn\'t connected' });
		assert.equal(doorStatus(d).label, 'e2-gw is offline');
		assert.equal(doorStatus(group({ status: 'exit_offline', status_detail: 'the exit device x2-gw isn\'t connected' })).label, 'x2-gw is offline');
	});
	it('says what each device needs', () => {
		const d = group();
		assert.equal(deviceStatus(d, d.devices[0]!).label, 'Listening');
		const ready = deviceStatus(d, d.devices[2]!);
		assert.equal(ready.label, 'Ready');
		assert.equal(ready.tone, 'ok');
		assert.equal(ready.todo, '');
		const offline = deviceStatus(d, { ...d.devices[3]!, status: 'exit_offline', statusDetail: 'the exit device x2-gw isn\'t connected' });
		assert.equal(offline.label, 'x2-gw is offline');
		assert.match(offline.todo, /x2-gw/);
		const key = deviceStatus(d, { ...d.devices[1]!, status: 'entry_not_configured', statusDetail: 'exit_keys: the config of the entry device e2-gw lacks the key of the exit device x2-gw, SHA256:x2' });
		assert.equal(key.label, 'Different in e2-gw’s config');
		assert.match(key.todo, /Print the key on x2-gw itself/);
		assert.match(deviceStatus(d, { ...d.devices[2]!, status: 'exit_not_configured', statusDetail: 'entry_keys for target t on the exit device x1-gw lack the key of the entry device e2-gw, SHA256:e2' }).todo, /Print the key on e2-gw itself/);
	});
	it('asks to update an entry device that uses only the first exit device', () => {
		const d = group();
		const s = deviceStatus(d, { ...d.devices[1]!, status: 'entry_needs_update', statusDetail: 'the entry device e2-gw uses only the first exit device: its rport can\'t switch to another one yet; update it' });
		assert.equal(s.label, 'e2-gw uses only the first exit device');
		assert.equal(s.tone, 'warn');
		assert.match(s.todo, /^Update the Procy client on e2-gw/);
	});
	it('never says door in what it writes', () => {
		const d = group();
		const texts = [...['listening', 'ready', 'entry_offline', 'exit_offline', 'entry_needs_update', 'exit_needs_update', 'entry_no_key', 'exit_no_key', 'entry_not_configured', 'exit_not_configured', 'address_in_use', 'error', 'x']
			.flatMap(status => d.devices.map(x => deviceStatus(d, { ...x, status: status as never }))), doorStatus(group({ status: 'degraded' }))]
			.flatMap(s => [s.label, s.todo]);
		for (const text of [...texts, DOORS_FAILOVER_NOTE, DOORS_SHARED_ADDRESS_NOTE]) assert.doesNotMatch(text, /\bdoors?\b/i);
	});
	it('says plainly what failover does, and no more', () => {
		assert.equal(DOORS_FAILOVER_NOTE, 'New connections continue through the devices that work; connections open through a device that fails end, and the application connects again.');
		assert.match(DOORS_SHARED_ADDRESS_NOTE, /move the shared address to a working entry device/);
		assert.match(DOORS_SHARED_ADDRESS_NOTE, /keepalived/);
		assert.match(DOORS_FAILOVER_DOCS_URL, /\/docs\/remote-access\/tunnels-between-devices\/#failover-several-entry-or-exit-devices$/);
	});
	it('offers lines for pasting only when the device has the keys of all the others', () => {
		const d = group();
		assert.equal(deviceLinesReady(d, d.devices[0]!), true);
		const noKey = group({}, [device('e1', 'entry'), device('e2', 'entry'), device('x1', 'exit'), device('x2', 'exit', { fingerprint: '' })]);
		assert.equal(deviceLinesReady(noKey, noKey.devices[0]!), false);
		assert.equal(deviceLinesReady(noKey, noKey.devices[3]!), true);
		assert.deepEqual(missingKeysFor(noKey, noKey.devices[0]!), ['x2-gw']);
		assert.deepEqual(missingKeysFor(noKey, noKey.devices[3]!), []);
		assert.equal(linesReady(noKey, 'entry'), false);
	});
	it('lists names in words', () => {
		assert.equal(listNames(['a']), 'a');
		assert.equal(listNames(['a', 'b']), 'a and b');
		assert.equal(listNames(['a', 'b', 'c']), 'a, b and c');
	});
	it('reads a group back for editing, and sends the whole lists', () => {
		const f = formOfDoor(group());
		assert.equal(f.entryId, 'e1');
		assert.deepEqual(f.moreEntryIds, ['e2']);
		assert.deepEqual(f.moreExitIds, ['x2']);
		const input = inputOfForm(f, true);
		assert.equal(input.entry_client_id, 'e1');
		assert.deepEqual(input.entry_client_ids, ['e1', 'e2']);
		assert.deepEqual(input.exit_client_ids, ['x1', 'x2']);
		const toggled = inputOfDoor(group(), false, true);
		assert.deepEqual([toggled.entry_client_ids, toggled.exit_client_ids, toggled.enabled], [['e1', 'e2'], ['x1', 'x2'], false]);
	});
	it('sends a server without several devices (no door_members) the form it knows: the first of each, no lists', () => {
		const input = inputOfForm(form(), false);
		assert.deepEqual(input, {
			name: 'Warehouse to ERP', entry_client_id: 'c1', listen: '192.0.2.20:11112', sources: ['192.0.2.31'], exit_client_id: 'c2',
			target: '127.0.0.1:11112', enabled: true,
		});
		assert.equal('entry_client_ids' in input, false);
		assert.equal('exit_client_ids' in inputOfDoor(door(), false, false), false);
		assert.equal(inputOfDoor(door(), false, false).enabled, false);
	});
	it('refuses several devices of a role for a server without them', () => {
		const f = formOfDoor(group());
		assert.match(checkDoorForm(f, false).moreEntryIds!, /one entry device/);
		assert.match(checkDoorForm(f, false).moreExitIds!, /one exit device/);
		assert.equal(checkDoorForm(f, true).moreEntryIds, undefined);
	});
	it('knows that another exit device needs the configs changed', () => {
		assert.equal(needsConfigChange(group(), group({ exit_client_ids: ['x1', 'x2', 'x3'] })), true);
		assert.equal(needsConfigChange(group(), group({ exit_client_ids: ['x1'] })), true);
		assert.equal(needsConfigChange(group(), group({ entry_client_ids: ['e1', 'e2'] })), false);
	});
	it('reports the server’s refusals of a list at its first device', () => {
		assert.deepEqual(doorErrorOf(apiError('invalid_door', 'exit_client_ids: the device x2 is listed twice')), { field: 'exitId', text: 'The device x2 is listed twice' });
		assert.equal(doorErrorOf(apiError('invalid_door', 'entry_client_ids: no device e9 in this organization')).field, 'entryId');
	});
});

describe('the form with several devices', () => {
	it('accepts entries and exits in order', () => {
		assert.deepEqual(checkDoorForm(form({ moreEntryIds: ['c3'], moreExitIds: ['c4', 'c5'] })), {});
	});
	it('asks for a device in each row', () => {
		assert.match(checkDoorForm(form({ moreExitIds: [''] })).moreExitIds!, /each row/);
		assert.match(checkDoorForm(form({ moreEntryIds: ['c3', ''] })).moreEntryIds!, /each row/);
	});
	it('refuses a device twice in a list', () => {
		assert.match(checkDoorForm(form({ moreExitIds: ['c2'] })).moreExitIds!, /only once/);
		assert.match(checkDoorForm(form({ moreEntryIds: ['c3', 'c3'] })).moreEntryIds!, /only once/);
	});
	it('refuses a device in both roles', () => {
		assert.match(checkDoorForm(form({ moreEntryIds: ['c3'], exitId: 'c3' })).exitId!, /another device/);
		assert.match(checkDoorForm(form({ moreEntryIds: ['c3'], moreExitIds: ['c3'] })).moreExitIds!, /both an entry and an exit device/);
		assert.match(checkDoorForm(form({ moreExitIds: ['c1'] })).moreExitIds!, /both an entry and an exit device/);
	});
	it('takes at most 8 of each', () => {
		assert.equal(DOOR_MAX_DEVICES, 8);
		const ids = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}`);
		assert.equal(checkDoorForm(form({ moreExitIds: ids('x', 7) })).moreExitIds, undefined);
		assert.match(checkDoorForm(form({ moreExitIds: ids('x', 8) })).moreExitIds!, /at most 8 exit devices/);
		assert.match(checkDoorForm(form({ moreEntryIds: ids('e', 8) })).moreEntryIds!, /at most 8 entry devices/);
	});
	it('needs at least one of each', () => {
		const errors = checkDoorForm(form({ entryId: '', exitId: '' }));
		assert.ok(errors.entryId);
		assert.ok(errors.exitId);
	});
	it('adds, moves and removes devices, the first one included', () => {
		const f = form({ moreExitIds: ['c4'] });
		assert.deepEqual(devicesInForm(f, 'exit'), ['c2', 'c4']);
		setDevicesInForm(f, 'exit', [...devicesInForm(f, 'exit'), '']);
		assert.deepEqual(f.moreExitIds, ['c4', '']);
		setDevicesInForm(f, 'exit', moveDevice(devicesInForm(f, 'exit'), 1, -1));
		assert.equal(f.exitId, 'c4');
		assert.deepEqual(f.moreExitIds, ['c2', '']);
		assert.deepEqual(moveDevice(['a', 'b'], 0, -1), ['a', 'b']);
		assert.deepEqual(moveDevice(['a', 'b'], 1, 1), ['a', 'b']);
		setDevicesInForm(f, 'exit', removeDevice(devicesInForm(f, 'exit'), 0));
		assert.equal(f.exitId, 'c2');
		assert.deepEqual(f.moreExitIds, ['']);
		setDevicesInForm(f, 'exit', removeDevice(devicesInForm(f, 'exit'), 1));
		assert.deepEqual([f.exitId, f.moreExitIds], ['c2', []]);
		assert.deepEqual(removeDevice(['a'], 0), [''], 'the last row stays, empty');
	});
	it('sends the lists for one device too', () => {
		const input = inputOfForm(form(), true);
		assert.deepEqual([input.entry_client_ids, input.exit_client_ids], [['c1'], ['c2']]);
	});
});

describe('the path of a group', () => {
	it('says that an end stays on each device', () => {
		assert.equal(doorPath(group({ listen: '127.0.0.1:104' })).before, 'Stays on each entry device');
		assert.equal(doorPath(group()).after, 'Stays on each exit device');
	});
});

describe('deleting devices', () => {
	const tunnel = (id: string, entries: string[], exits: string[]): Door => parseDoor({
		id, name: `Tunnel ${id}`, entry_client_ids: entries, exit_client_ids: exits, listen: '192.0.2.20:8080', target: '127.0.0.1:8080',
		devices: [
			...entries.map(c => ({ client_id: c, role: 'entry', name: `host-${c}` })),
			...exits.map(c => ({ client_id: c, role: 'exit', name: `host-${c}` })),
		],
	})!;

	it('says that tunnels the user can\'t see aren\'t listed', () => {
		assert.equal(DELETION_UNSEEN_NOTE, 'Tunnels between devices you can’t see aren’t listed.');
	});
	it('deletes a tunnel whose only entry device is deleted', () => {
		const t = tunnel('t1', ['a'], ['b']);
		const r = deviceDeletionEffects([t], ['a']);
		assert.deepEqual(r.deleted.map(d => d.id), ['t1']);
		assert.deepEqual(r.reduced, []);
		assert.deepEqual(deviceDeletionEffects([t], ['b']).deleted.map(d => d.id), ['t1'], 'or its only exit device');
	});
	it('removes the first entry device of two, and the second moves up', () => {
		const r = deviceDeletionEffects([tunnel('t1', ['a', 'c'], ['b'])], ['a']);
		assert.deepEqual(r.deleted, []);
		assert.equal(r.reduced.length, 1);
		assert.deepEqual(r.reduced[0]!.removed, ['host-a']);
		assert.deepEqual(r.reduced[0]!.movedUp, [{ role: 'entry', name: 'host-c' }]);
	});
	it('removes the second entry device of two, and nothing moves up', () => {
		const r = deviceDeletionEffects([tunnel('t1', ['a', 'c'], ['b'])], ['c']);
		assert.deepEqual(r.deleted, []);
		assert.deepEqual(r.reduced[0]!.removed, ['host-c']);
		assert.deepEqual(r.reduced[0]!.movedUp, []);
	});
	it('deletes a tunnel when all its entry devices are deleted together', () => {
		const r = deviceDeletionEffects([tunnel('t1', ['a', 'c'], ['b', 'd'])], ['a', 'c', 'd']);
		assert.deepEqual(r.deleted.map(d => d.id), ['t1']);
		assert.deepEqual(r.reduced, []);
	});
	it('moves up the next device that stays, in each role', () => {
		const r = deviceDeletionEffects([tunnel('t1', ['a', 'c', 'e'], ['b', 'd'])], ['a', 'c', 'b']);
		assert.deepEqual(r.reduced[0]!.removed, ['host-a', 'host-c', 'host-b']);
		assert.deepEqual(r.reduced[0]!.movedUp, [{ role: 'entry', name: 'host-e' }, { role: 'exit', name: 'host-d' }]);
	});
	it('leaves alone the tunnels of other devices', () => {
		assert.deepEqual(deviceDeletionEffects([tunnel('t1', ['a'], ['b'])], ['x']), { deleted: [], reduced: [] });
		assert.deepEqual(deviceDeletionEffects([], ['a']), { deleted: [], reduced: [] });
	});
});

describe('tunnels that Procy sets up on the devices', () => {
	const devices = (entry: string, exit: string) => [
		{ client_id: 'c1', role: 'entry', name: 'warehouse-gateway', status: 'listening', config: '', from_server: entry },
		{ client_id: 'c2', role: 'exit', name: 'erp-gateway', status: 'ready', config: '', from_server: exit },
	];
	it('needs lines only on devices where Procy doesn’t set it up, and on all with an older server', () => {
		assert.deepEqual(door({ devices: devices('on', 'needs_update') }).devices.map(needsLines), [false, true]);
		assert.deepEqual(door({ devices: devices('off', 'on') }).devices.map(needsLines), [true, false]);
		assert.deepEqual(door().devices.map(needsLines), [true, true]);
		assert.equal(door({ devices: devices('something', 'on') }).devices[0]!.fromServer, '');
	});
	it('says what a device needs that has no lines', () => {
		const missing = { status: 'exit_not_configured', status_detail: 'the tunnel isn\'t in the rport.conf of the exit device erp-gateway: add the [[doors.exit]] lines' };
		assert.match(doorStatus(door({ ...missing, devices: devices('on', 'needs_update') })).todo, /^Update the Procy client on erp-gateway to 0\.46\.0 or newer/);
		assert.match(doorStatus(door({ ...missing, devices: devices('on', 'off') })).todo, /from_server = true under \[doors\]/);
		assert.match(doorStatus(door(missing)).todo, /^Add the lines shown here/);
	});
	it('says when the exit device doesn’t allow the target', () => {
		const s = doorStatus(door({ status: 'exit_not_configured', status_detail: 'tunnel_allowed in the rport.conf of the exit device erp-gateway doesn\'t allow 127.0.0.1:11112', devices: devices('on', 'on') }));
		assert.equal(s.label, 'erp-gateway doesn’t allow the target');
		assert.match(s.todo, /^Add the target to tunnel_allowed/);
	});
	it('mentions the config for a port in use only where the entry device has lines', () => {
		assert.doesNotMatch(doorStatus(door({ status: 'address_in_use', devices: devices('on', 'on') })).todo, /config/);
		assert.match(doorStatus(door({ status: 'address_in_use', devices: devices('off', 'on') })).todo, /config/);
	});
	it('names the chosen devices that need lines, before the tunnel exists', () => {
		const list = [{ id: 'c1', name: 'old', version: '0.45.0' }, { id: 'c2', name: 'new', version: '0.46.0-rc1' }, { id: 'c3', name: 'offline' }];
		assert.deepEqual(devicesNeedingLines(['c1', 'c2', 'c3', ''], list, null), ['old']);
		assert.deepEqual(devicesNeedingLines(['c1', 'c2'], list, door({ devices: devices('on', 'off') })), ['erp-gateway']);
	});
});

describe('how a tunnel goes', () => {
	it('is read, and only sent to a server that knows it', () => {
		assert.equal(door().path, 'relay');
		const direct = door({ path: 'direct', open_direct: 2 });
		assert.equal(direct.path, 'direct');
		assert.equal(direct.openDirect, 2);
		assert.equal(formOfDoor(direct).path, 'direct');
		assert.equal(inputOfForm(form({ path: 'direct' }), true, true).path, 'direct');
		assert.equal('path' in inputOfForm(form({ path: 'direct' }), true), false);
	});
	it('is said with what its connections do now', () => {
		assert.equal(doorWay(door()), '');
		assert.equal(doorWay(door({ path: 'direct', enabled: false })), '');
		assert.equal(doorWay(door({ path: 'direct_first', open_connections: 0 })), 'Directly when possible');
		assert.equal(doorWay(door({ path: 'direct_first', open_direct: 2 })), 'Direct');
		assert.equal(doorWay(door({ path: 'direct_first', open_direct: 1 })), '1 of 2 direct');
		assert.equal(doorWay(door({ path: 'direct_first' })), 'Through the Procy server for now');
	});
});

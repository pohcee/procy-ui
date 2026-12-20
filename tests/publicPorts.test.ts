import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	choiceNote, deviceConnections, effectiveNote, ERR_PORTS_CONFIRM, ERR_PORTS_NODES_UPDATING, ERR_PORTS_OFF, impactGroups,
	impactIsEmpty, impactOfConflict, listProblem, lowers, MODE_TEXT, parseImpact, parsePublicPorts, portsErrorMessage,
	portsOffCommand, refusesPeople, refusesServer, refusesServerText, storedTunnelNote, tooWideEntry, wayInCommand,
} from '../utils/publicPorts.ts';
import { procyForwardCommand } from '../utils/ownApp.ts';

const apiError = (code: string, title = '', extra: Record<string, unknown> = {}) =>
	({ data: { errors: [{ code, title }], ...extra } });

const IMPACT = {
	mode: 'list',
	tunnels: [{ client_id: 'c1', client_name: 'pacs-gateway', tunnel_id: '3', port: 20123, protocol: 'tcp', acl: '', owner: 'jason', why: 'no_list', open_connections: 2 }],
	stored: [{ client_id: 'c1', client_name: 'pacs-gateway', id: 's1', name: 'PACS', acl: '', why: 'no_list' }],
	devices: [{ client_id: 'c2', client_name: 'web-01', port: 20200, protocol: 'udp', why: 'no_list', last_opened_at: '2026-12-19T10:00:00Z' }],
	openers: [{ username: 'backup-bot', client_id: 'c1', client_name: 'pacs-gateway', port: 20123, protocol: 'tcp', opened_by: 'api', why: 'too_wide', times: 41, last_opened_at: '2026-12-19T10:00:00Z' }],
	etag: 'abc',
};

describe('the public ports setting', () => {
	it('reads the answer, with or without data', () => {
		const body = { mode: 'open', effective: 'list', max: 'list', choices: ['off', 'list'], updated_at: 't', updated_by: 'jason' };
		const want = { mode: 'open', effective: 'list', max: 'list', choices: ['off', 'list'], updatedAt: 't', updatedBy: 'jason' };
		assert.deepEqual(parsePublicPorts({ data: body }), want);
		assert.deepEqual(parsePublicPorts(body), want);
	});

	it('fills in what an answer leaves out, and refuses one it doesn’t understand', () => {
		assert.deepEqual(parsePublicPorts({ data: { mode: 'open', max: 'list' } })?.effective, 'list');
		assert.deepEqual(parsePublicPorts({ data: { mode: 'off' } })?.choices, ['off', 'list', 'open']);
		assert.equal(parsePublicPorts({ data: { mode: 'closed' } }), null);
		assert.equal(parsePublicPorts(null), null);
	});

	it('has one line for each mode', () => {
		assert.equal(MODE_TEXT.off.line, 'No public ports. People connect with procy or the website.');
		assert.equal(MODE_TEXT.list.line, 'Every tunnel needs a list of addresses, none wider than /8.');
		assert.equal(MODE_TEXT.open.line, 'As before: a tunnel may be open to any address.');
	});

	it('disables the choices above the server’s cap, and says why', () => {
		const s = { max: 'list' as const, choices: ['off' as const, 'list' as const] };
		assert.equal(choiceNote(s, 'list'), '');
		assert.equal(choiceNote(s, 'open'), 'Your server allows at most “With an IP list”.');
	});

	it('says why the mode that applies is lower than the one chosen', () => {
		assert.equal(effectiveNote({ mode: 'open', effective: 'open', max: 'open' }), '');
		assert.match(effectiveNote({ mode: 'open', effective: 'off', max: 'off' }), /allows at most “Off”/);
	});

	it('confirms only when lowering', () => {
		assert.equal(lowers('open', 'list'), true);
		assert.equal(lowers('list', 'off'), true);
		assert.equal(lowers('off', 'open'), false);
		assert.equal(lowers('list', 'list'), false);
	});
});

describe('what lowering it does', () => {
	it('lists the four groups', () => {
		const groups = impactGroups(parseImpact({ data: IMPACT }));
		assert.deepEqual(groups.map(g => g.id), ['tunnels', 'stored', 'devices', 'openers']);
		assert.equal(groups[0]!.rows[0]!.main, 'pacs-gateway, port 20123');
		assert.equal(groups[0]!.rows[0]!.detail, 'opened by jason · 2 open connections will end · No IP list');
		assert.equal(groups[1]!.rows[0]!.main, 'pacs-gateway: PACS');
		assert.equal(groups[2]!.rows[0]!.main, 'web-01, port 20200/udp');
		assert.equal(groups[3]!.rows[0]!.main, 'backup-bot: pacs-gateway, port 20123');
		assert.equal(groups[3]!.rows[0]!.detail, '41 times · with api · IP list too wide');
	});

	it('leaves out empty groups', () => {
		const groups = impactGroups(parseImpact({ ...IMPACT, tunnels: [], devices: [] }));
		assert.deepEqual(groups.map(g => g.id), ['stored', 'openers']);
		const none = parseImpact({ mode: 'off', etag: '' });
		assert.equal(impactIsEmpty(none), true);
		assert.deepEqual(impactGroups(none), []);
	});

	it('finds the new impact in a 409', () => {
		const top = impactOfConflict(apiError(ERR_PORTS_CONFIRM, 'changed', { meta: { impact: IMPACT } }));
		assert.equal(top?.etag, 'abc');
		const inError = impactOfConflict({ data: { errors: [{ code: ERR_PORTS_CONFIRM, meta: { impact: { ...IMPACT, etag: 'def' } } }] } });
		assert.equal(inError?.etag, 'def');
		assert.equal(impactOfConflict(apiError(ERR_PORTS_NODES_UPDATING)), null);
	});

	it('shows the server’s refusals as their messages', () => {
		assert.equal(portsErrorMessage(apiError(ERR_PORTS_NODES_UPDATING, 'Try again when the update is finished.')), 'Try again when the update is finished.');
		assert.match(portsErrorMessage(apiError(ERR_PORTS_NODES_UPDATING)) ?? '', /update is finished/);
		assert.match(portsErrorMessage(apiError(ERR_PORTS_OFF)) ?? '', /^Public ports are off in this organization/);
		assert.equal(portsErrorMessage(apiError('ERR_CODE_OTHER', 'x')), null);
	});
});

describe('the IP list rule', () => {
	it('allows /8 and /32, refuses wider', () => {
		assert.equal(tooWideEntry('10.0.0.0/8'), '');
		assert.equal(tooWideEntry('10.0.0.0/7'), '10.0.0.0/7');
		assert.equal(tooWideEntry('2001:db8::/32'), '');
		assert.equal(tooWideEntry('2001:db8::/31'), '2001:db8::/31');
		assert.equal(tooWideEntry('203.0.113.7, 198.51.100.0/24, 0.0.0.0/1'), '0.0.0.0/1');
		assert.equal(tooWideEntry('203.0.113.7'), '');
	});

	it('in mode list, a tunnel needs a list no wider than allowed', () => {
		assert.equal(listProblem('list', '10.0.0.0/7'), '10.0.0.0/7 is wider than this organization allows (at most /8 for IPv4, /32 for IPv6).');
		assert.equal(listProblem('list', '2001:db8::/31'), '2001:db8::/31 is wider than this organization allows (at most /8 for IPv4, /32 for IPv6).');
		assert.match(listProblem('list', ' '), /only with an IP list/);
		assert.equal(listProblem('list', '198.51.100.0/24'), '');
		assert.equal(listProblem('open', '0.0.0.0/1'), '');
		assert.equal(listProblem(null, ''), '');
	});

	it('marks saved tunnels that can’t start', () => {
		assert.equal(storedTunnelNote('off', '198.51.100.0/24'), 'Can’t start while public ports are off');
		assert.equal(storedTunnelNote('list', ''), 'Can’t start without an IP list');
		assert.equal(storedTunnelNote('list', '10.0.0.0/7'), 'Can’t start: its IP list is too wide');
		assert.equal(storedTunnelNote('list', '10.0.0.0/8'), '');
		assert.equal(storedTunnelNote('open', ''), '');
	});
});

describe('the way in without a public port', () => {
	const linux = { id: 'c1', name: 'web-01', windows: false };
	const windows = { id: 'c2', name: 'win-dc1', windows: true };

	it('names procy ssh, procy rdp or procy forward', () => {
		assert.equal(portsOffCommand(linux, 'ssh', 22), 'procy ssh web-01');
		assert.equal(portsOffCommand(linux, 'rdp', 3389), 'procy rdp web-01');
		assert.equal(portsOffCommand(linux, 'http', 8080), 'procy forward web-01 8080');
		assert.equal(portsOffCommand(linux, 'ssh', 2222), 'procy forward web-01 2222');
	});

	it('never SSH for Windows', () => {
		assert.equal(portsOffCommand(windows, 'rdp', 3389), 'procy rdp win-dc1');
		assert.equal(portsOffCommand(windows, 'ssh', 22), 'procy forward win-dc1 22');
		assert.equal(wayInCommand(windows), 'procy rdp win-dc1');
		assert.equal(wayInCommand(linux), 'procy ssh web-01');
		assert.doesNotMatch(refusesServerText(windows), /ssh/i);
	});

	it('writes procy forward for both shells', () => {
		assert.equal(procyForwardCommand('my app', 80), 'procy forward \'my app\' 80');
		assert.equal(procyForwardCommand('', 80, { id: 'c1' }), 'procy forward c1 80');
		assert.equal(procyForwardCommand('web', 0), null);
	});
});

describe('what a device refuses', () => {
	it('is nothing for a device that reported nothing', () => {
		assert.equal(deviceConnections({}), null);
		assert.equal(deviceConnections({ connections: { accept_from_server: true, accept_people: true, reported: false } }), null);
		assert.equal(refusesServer({ connections: { accept_from_server: false, reported: false } }), false);
	});

	it('reads both settings', () => {
		const c = { connections: { accept_from_server: false, accept_people: true, reported: true } };
		assert.deepEqual(deviceConnections(c), { acceptFromServer: false, acceptPeople: true });
		assert.equal(refusesServer(c), true);
		assert.equal(refusesPeople(c), false);
	});

	it('says what the website can’t do, and the way in', () => {
		assert.equal(
			refusesServerText({ id: 'c1', name: 'web-01', windows: false }),
			'web-01 doesn\'t accept connections made by the Procy server, so the website can\'t open a terminal, desktop or files there. From your computer: procy ssh web-01.',
		);
		assert.match(refusesServerText({ id: 'c2', name: 'win-dc1', windows: true }), /From your computer: procy rdp win-dc1\.$/);
	});
});

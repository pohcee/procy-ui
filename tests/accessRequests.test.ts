import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	askedFor, policyErrorMessage, ERR_ACCESS_NODES_UPDATING,
	approvalRunning, clampMinutes, decidableCount, defaultRequestMinutes, durationProblem, formatCountdown, formatAccessDuration,
	isAccessRequestPath, joinMinutes, msLeft, parseDevices, parsePolicies, parseRequest, partitionRequests, policyBody,
	reasonProblem, requestBody, requestPath, requestTab, serviceLabel, serviceProblem, splitMinutes, stateLabel, doorWarning, leadsIntoGated, DOOR_INTO_GATED,
	parseHeld, heldNote, connectionStateOnly, CONNECTION_STATE_ONLY, SHARED_CREDENTIALS, heldByCredential,
	type AccessRequest,
} from '../utils/accessRequests.ts';
import { signInPathFor } from '../utils/cliLogin.ts';
import { safeNext } from '../utils/signup.ts';
import { endMessage } from '../utils/sessionMessages.ts';

const request = (over: Partial<AccessRequest> = {}): AccessRequest => ({
	...parseRequest({ id: 'r1', client_id: 'c1', state: 'pending', minutes: 60, created_at: '2026-12-23T10:00:00Z' })!,
	...over,
});

describe('durations', () => {
	it('keep within 5 minutes and the longest the device allows', () => {
		assert.equal(clampMinutes(1, 240), 5);
		assert.equal(clampMinutes(300, 240), 240);
		assert.equal(clampMinutes(90.4, 240), 90);
		assert.equal(clampMinutes(Number.NaN, 240, 60), 60);
		assert.equal(clampMinutes(0, 30, 60), 30);
	});
	it('start a request at an hour, or less when the device allows less', () => {
		assert.equal(defaultRequestMinutes(240), 60);
		assert.equal(defaultRequestMinutes(30), 30);
	});
	it('split into hours and minutes and back', () => {
		assert.deepEqual(splitMinutes(150), { hours: 2, minutes: 30 });
		assert.equal(joinMinutes('2', '30'), 150);
		assert.equal(joinMinutes('', 'x'), 0);
		assert.equal(joinMinutes(-1, 5), 5);
	});
	it('read plainly', () => {
		assert.equal(formatAccessDuration(45), '45 min');
		assert.equal(formatAccessDuration(120), '2 h');
		assert.equal(formatAccessDuration(90), '1 h 30 min');
		assert.equal(formatAccessDuration(1440), '1 day');
		assert.equal(formatAccessDuration(10080), '7 days');
		assert.equal(formatAccessDuration(1500), '1 day 1 h');
		assert.equal(formatAccessDuration(0), '0 min');
	});
	it('say what is wrong', () => {
		assert.equal(durationProblem(60, 240), '');
		assert.match(durationProblem(4, 240), /At least 5/);
		assert.match(durationProblem(300, 240), /At most 4 h/);
		assert.match(durationProblem(Number.NaN, 240), /At least/);
	});
});

describe('the request form', () => {
	it('needs a reason of at most 500 characters', () => {
		assert.match(reasonProblem('  '), /why/);
		assert.match(reasonProblem('x'.repeat(501)), /500/);
		assert.equal(reasonProblem(' fix the backup '), '');
	});
	it('needs an address and a port for one service', () => {
		assert.equal(serviceProblem('127.0.0.1', '5432'), '');
		assert.match(serviceProblem('', 22), /address/);
		assert.match(serviceProblem('a b', 22), /spaces/);
		assert.match(serviceProblem('127.0.0.1', 0), /port/);
		assert.match(serviceProblem('127.0.0.1', '70000'), /port/);
		assert.match(serviceProblem('127.0.0.1', '1.5'), /port/);
	});
	it('sends the whole device as no service, and a service with a number port', () => {
		assert.deepEqual(requestBody({ clientId: 'c', wholeDevice: true, host: 'x', port: '1', reason: ' r ', minutes: 30 }), { client_id: 'c', service: null, reason: 'r', minutes: 30 });
		assert.deepEqual(requestBody({ clientId: 'c', wholeDevice: false, host: ' 10.0.0.2 ', port: '5432', reason: 'r', minutes: 30 }).service, { host: '10.0.0.2', port: 5432 });
	});
	it('keeps a policy within 5 minutes and a week', () => {
		assert.deepEqual(policyBody(' ops ', 99999), { approver_group: 'ops', max_minutes: 10080 });
		assert.deepEqual(policyBody('', 1), { approver_group: '', max_minutes: 5 });
		assert.equal(policyBody('', Number.NaN).max_minutes, 240);
	});
});

describe('the countdown', () => {
	const now = Date.parse('2026-12-23T10:00:00Z');
	it('counts what is left, never below 0', () => {
		assert.equal(msLeft('2026-12-23T10:01:00Z', now), 60_000);
		assert.equal(msLeft('2026-12-23T09:00:00Z', now), 0);
		assert.equal(msLeft(null, now), 0);
		assert.equal(msLeft('not a time', now), 0);
	});
	it('reads as minutes and seconds, with hours when there are', () => {
		assert.equal(formatCountdown(65_000), '1:05');
		assert.equal(formatCountdown(3_723_000), '1:02:03');
		assert.equal(formatCountdown(0), '0:00');
		assert.equal(formatCountdown(500), '0:01', 'a part of a second left still shows');
	});
	it('knows when an approval runs', () => {
		assert.equal(approvalRunning({ approved_until: '2026-12-23T10:00:01Z' }, now), true);
		assert.equal(approvalRunning({ approved_until: '2026-12-23T10:00:00Z' }, now), false);
		assert.equal(approvalRunning({ approved_until: null }, now), false);
		assert.equal(approvalRunning(null, now), false);
	});
});

describe('states', () => {
	it('have plain labels', () => {
		assert.equal(stateLabel(request()).label, 'Waiting for approval');
		assert.equal(stateLabel(request({ state: 'approved', active: true })).label, 'Approved, running');
		assert.equal(stateLabel(request({ state: 'approved', end_reason: 'revoked' })).label, 'Ended by an approver');
		assert.equal(stateLabel(request({ state: 'approved', end_reason: 'ended' })).label, 'Ended early');
		assert.equal(stateLabel(parseRequest({ id: 'r', state: 'approved', end_reason: 'removed' })!).label, 'Ended: the user or the device was removed');
		assert.equal(stateLabel(request({ state: 'approved', end_reason: 'expired' })).label, 'Ended');
		assert.equal(stateLabel(request({ state: 'denied' })).tone, 'danger');
		assert.equal(stateLabel(request({ state: 'expired' })).label, 'No answer in time');
	});
	it('sort into pending, running and past, newest first', () => {
		const list = [
			request({ id: 'a', created_at: '2026-12-23T09:00:00Z' }),
			request({ id: 'b', state: 'approved', active: true }),
			request({ id: 'c', state: 'approved', active: false }),
			request({ id: 'd', created_at: '2026-12-23T11:00:00Z' }),
			request({ id: 'e', state: 'cancelled' }),
		];
		const g = partitionRequests(list);
		assert.deepEqual(g.pending.map(r => r.id), ['d', 'a']);
		assert.deepEqual(g.active.map(r => r.id), ['b']);
		assert.deepEqual(g.past.map(r => r.id).sort(), ['c', 'e']);
		assert.equal(requestTab(request({ state: 'approved', active: true })), 'active');
	});
	it('count only pending requests this user may decide', () => {
		assert.equal(decidableCount([
			request({ can_decide: true }),
			request({ can_decide: false }),
			request({ state: 'approved', can_decide: true }),
		]), 1);
	});
});

describe('answers of the server', () => {
	it('are read with care', () => {
		const r = parseRequest({ data: { id: 7, state: 'weird', service: { host: '127.0.0.1', port: 22 }, can_decide: 'yes', end_reason: 'x' } })!;
		assert.equal(r.id, '7');
		assert.equal(r.state, 'pending');
		assert.equal(r.can_decide, false, 'only true counts');
		assert.equal(r.end_reason, '');
		assert.deepEqual(r.service, { host: '127.0.0.1', port: 22 });
		assert.equal(parseRequest({ data: null }), null);
	});
	it('tell an agent\'s request by what the server says, not by the requester\'s name', () => {
		assert.equal(parseRequest({ id: 'r', requested_by: 'agent:legacy', from_agent: false })!.from_agent, false, 'a person with an old agent: login');
		assert.equal(parseRequest({ id: 'r', requested_by: 'agent:ops/1', from_agent: true })!.from_agent, true);
		assert.equal(parseRequest({ id: 'r', requested_by: 'agent:ops/1' })!.from_agent, false, 'an older server has no agents');
	});
	it('count a web page instead of a list as no feature', () => {
		assert.equal(parsePolicies('<!DOCTYPE html>'), null);
		assert.deepEqual(parsePolicies({ data: [{ group_id: 'g', max_minutes: 60 }, { nope: 1 }] }), [{ group_id: 'g', approver_group: '', max_minutes: 60, recorded_terminal_only: false, recorded_kind: '', updated_at: '', updated_by: '' }]);
		const [d] = parseDevices({ data: [{ client_id: 'c', approved_until: '', scope: 'service', service: { host: 'h', port: 1 } }] })!;
		assert.equal(d!.approved_until, null);
		assert.equal(d!.scope, 'service');
		assert.equal(d!.max_minutes, 240);
	});
	it('warn of tunnels between devices into devices that need approval', () => {
		assert.equal(doorWarning([]), '');
		assert.match(doorWarning([{ id: 'd1', name: 'RDP', exit_client_id: 'c1' }]), /RDP/);
		assert.match(doorWarning([{ id: 'd1', name: 'RDP', exit_client_id: 'c1' }]), /without an approved request/);
	});
	it('tell which tunnels between devices lead into a device that needs approval', () => {
		const devices = parseDevices({ data: [{ client_id: 'c1' }] })!;
		assert.equal(leadsIntoGated('c1', devices), true);
		assert.equal(leadsIntoGated('c2', devices), false);
		assert.equal(leadsIntoGated('', devices), false);
		// failover: any exit device, the first or a further one
		assert.equal(leadsIntoGated(['c2', 'c1'], devices), true);
		assert.equal(leadsIntoGated(['c1', 'c2'], devices), true);
		assert.equal(leadsIntoGated(['c2', 'c3'], devices), false);
		assert.equal(leadsIntoGated([], devices), false);
		assert.match(DOOR_INTO_GATED, /without an approved request/);
	});
	it('label services', () => {
		assert.equal(serviceLabel(null), 'Whole device');
		assert.equal(serviceLabel({ host: '127.0.0.1', port: 5432 }), '127.0.0.1:5432');
		assert.equal(serviceLabel({ host: '::1', port: 22 }), '[::1]:22');
	});
});

describe('the page the emails link to', () => {
	it('comes back after signing in', () => {
		assert.equal(requestPath('a/b'), '/access-requests/a%2Fb');
		assert.equal(isAccessRequestPath('/access-requests/abc'), true);
		assert.equal(isAccessRequestPath('/Access-Requests/abc/?x=1'), true);
		assert.equal(isAccessRequestPath('/access-requests'), false);
		const path = signInPathFor('/access-requests/abc');
		const next = new URLSearchParams(path.split('?')[1]).get('next');
		assert.equal(next, '/access-requests/abc');
		assert.equal(safeNext(next), '/access-requests/abc');
	});
});

describe('a refused session', () => {
	it('points to the request form', () => {
		const m = endMessage({ kind: 'error', code: 'access_request_required', message: 'x' }, 'web-1')!;
		assert.equal(m.requestAccess, true);
		assert.equal(m.retry, '');
		assert.match(m.title, /approved access request/);
		const ended = endMessage({ kind: 'ended', reason: 'access_ended', code: null }, 'web-1')!;
		assert.equal(ended.requestAccess, true);
	});
});

describe('devices held in a group', () => {
	it('are read with care', () => {
		assert.deepEqual(parseHeld({ data: [{ group_id: 'site', client_id: 'c1', client_name: 'Printer', since: 's', left_at: 'l' },
			{ group_id: 'site', client_id: 'c2', client_name: '', since: 's', left_at: 'l', via_auth: true, client_auth_id: 'box' }, { group_id: 'x' }, 'nope'] }), [
			{ group_id: 'site', client_id: 'c1', client_name: 'Printer', since: 's', left_at: 'l', via_auth: false, client_auth_id: '' },
			{ group_id: 'site', client_id: 'c2', client_name: '', since: 's', left_at: 'l', via_auth: true, client_auth_id: 'box' },
		]);
		assert.equal(parseHeld('<!DOCTYPE html>'), null, 'an older server');
	});
	it('say why they still need approval', () => {
		assert.match(heldNote('site'), /no longer matches the client group site/);
		assert.match(heldNote('site'), /still needs approval/);
		assert.match(heldNote('site', true), /credential of a device held in the client group site/, 'a new client ID');
		assert.match(heldNote('site', true), /still needs approval/);
	});
	it('ask for a credential per device', () => {
		assert.match(SHARED_CREDENTIALS, /own credential/);
		assert.match(SHARED_CREDENTIALS, /A device added later with the credential of a device in this group is held until an administrator releases it\./);
		assert.match(SHARED_CREDENTIALS, /A credential that other devices already used when the device joined holds nobody\./);
	});
	it('are released together by credential', () => {
		const held = (client_id: string, client_auth_id: string, via_auth = true, group_id = 'site') =>
			({ group_id, client_id, client_name: '', since: 's', left_at: 'l', via_auth, client_auth_id });
		const groups = heldByCredential([held('a', 'box'), held('b', 'box'), held('c', 'other'), held('d', 'box', false),
			held('e', 'box', true, 'lab'), held('f', 'box', true, 'lab')]);
		assert.deepEqual(groups.map(g => [g.group_id, g.client_auth_id, g.items.map(h => h.client_id)]),
			[['lab', 'box', ['e', 'f']], ['site', 'box', ['a', 'b']]], 'two or more through one credential, by group');
		assert.deepEqual(heldByCredential([held('a', 'box')]), [], 'one alone: its own Release');
	});
});

describe('a group whose only rule is the connection state', () => {
	it('is told apart', () => {
		assert.equal(connectionStateOnly({ connection_state: ['connected'] }), true);
		assert.equal(connectionStateOnly({ connection_state: ['connected'], client_id: [], tag: null, name: null }), true);
		assert.equal(connectionStateOnly({ connection_state: ['connected'], tag: { or: ['plant'] } }), false);
		assert.equal(connectionStateOnly({ connection_state: ['connected'], tag: ['plant'] }), false);
		assert.equal(connectionStateOnly({ connection_state: ['connected'], hostname: ['h*'] }), false);
		assert.equal(connectionStateOnly({ connection_state: [] }), false);
		assert.equal(connectionStateOnly(null), false);
		assert.equal(connectionStateOnly(undefined), false);
	});
	it('warns that the setting covers every device', () => {
		assert.match(CONNECTION_STATE_ONLY, /every device/);
	});
});

describe('the time asked for and the time approved', () => {
	it('shows both when an approver gave less', () => {
		const r = parseRequest({ id: 'r', state: 'approved', minutes: 5, asked_minutes: 10 })!;
		assert.equal(r.asked_minutes, 10);
		assert.equal(askedFor(r), 'for 10 min, approved for 5 min');
	});
	it('shows one when they are the same, or while it waits', () => {
		assert.equal(askedFor(parseRequest({ id: 'r', state: 'approved', minutes: 60, asked_minutes: 60 })!), 'for 1 h');
		assert.equal(askedFor(parseRequest({ id: 'r', state: 'pending', minutes: 90, asked_minutes: 90 })!), 'for 1 h 30 min');
	});
	it('takes minutes from a server that doesn\'t keep the asked time', () => {
		const r = parseRequest({ id: 'r', state: 'approved', minutes: 5 })!;
		assert.equal(r.asked_minutes, 5);
		assert.equal(askedFor(r), 'for 5 min');
	});
});

describe('the setting refused while servers are being updated', () => {
	const err = (code: string, title = '') => ({ data: { errors: [{ code, title }] } });
	it('shows the server\'s words, for the new code and the one of the first release candidate', () => {
		assert.equal(ERR_ACCESS_NODES_UPDATING, 'ERR_CODE_NODES_UPDATING');
		assert.equal(policyErrorMessage(err('ERR_CODE_NODES_UPDATING', 'Try again when all are updated.')), 'Try again when all are updated.');
		assert.equal(policyErrorMessage(err('ERR_CODE_PUBLIC_PORTS_NODES_UPDATING', 'Later.')), 'Later.');
		assert.match(policyErrorMessage(err('ERR_CODE_NODES_UPDATING')), /being updated/);
	});
	it('shows the message of any other error', () => {
		assert.equal(policyErrorMessage(err('OTHER', 'No such user group.')), 'No such user group.');
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	GROUPS_ALLOW_NOTHING, approvableKinds, approveBody, askableKinds, deviceScopeLabel, groupNarrowed, kindAllows, kindLimits, kindName, kindUnavailable,
	narrowedByGroup, parseDevices, parseKind, parseKindChoices, parsePolicies, parseRequest, policyBody, requestBody, scopeAllows, scopeLabel,
	NARROWED_BY_GROUP, RECORDED_DESKTOP_APPROVAL, RECORDED_TERMINAL_ALLOWS, RECORDED_TERMINAL_LIMITS,
} from '../utils/accessRequests.ts';
import { parseUnrecorded, unrecordedText } from '../utils/recordings.ts';

describe('approvals of a recorded remote desktop', () => {
	it('read the new kinds, and a kind this page doesn’t know as a recorded terminal', () => {
		assert.equal(parseKind('recorded_desktop'), 'recorded_desktop');
		assert.equal(parseKind('recorded_session'), 'recorded_session');
		assert.equal(parseKind('recorded_hologram'), 'recorded_terminal');
		assert.equal(parseRequest({ id: 'r', kind: 'recorded_desktop' })!.kind, 'recorded_desktop');
	});
	it('name each kind plainly', () => {
		assert.equal(kindName('recorded_terminal'), 'Recorded terminal only');
		assert.equal(kindName('recorded_desktop'), 'Recorded remote desktop only');
		assert.equal(kindName('recorded_session'), 'Recorded terminal and desktop only');
		assert.equal(scopeLabel({ kind: 'recorded_desktop', service: null }), 'Recorded remote desktop only');
		assert.equal(scopeLabel({ kind: 'recorded_desktop', service: { host: '127.0.0.1', port: 3389 } }), 'Recorded remote desktop only (127.0.0.1:3389)');
		assert.equal(deviceScopeLabel({ scope: 'recorded_session', service: null }), 'Recorded terminal and desktop only');
		assert.equal(kindAllows('recorded_terminal'), RECORDED_TERMINAL_ALLOWS);
		assert.match(kindAllows('recorded_desktop'), /^Only the remote desktop on this website, always recorded\. Copy and paste are off\. No terminal/);
		assert.match(kindAllows('recorded_session'), /Copy and paste with the desktop are off\./);
		assert.match(RECORDED_DESKTOP_APPROVAL, /Copy and paste are off, since they aren’t recorded\./);
		assert.match(kindAllows('recorded_desktop'), /VNC/);
		assert.match(kindAllows('recorded_session'), /both always recorded/);
		assert.equal(kindLimits('recorded_terminal'), RECORDED_TERMINAL_LIMITS);
		assert.match(kindLimits('recorded_desktop'), /no more\.$/);
		assert.equal(narrowedByGroup('recorded_terminal'), NARROWED_BY_GROUP);
		assert.match(narrowedByGroup('recorded_desktop'), /a recorded remote desktop only/);
		for (const text of [kindAllows('recorded_desktop'), kindAllows('recorded_session'), kindLimits('recorded_desktop'), GROUPS_ALLOW_NOTHING]) {
			assert.doesNotMatch(text, /\u2014/, 'no em dash');
		}
	});
	it('let through only the way they are for', () => {
		assert.equal(scopeAllows('device'), true);
		assert.equal(scopeAllows('service', 'terminal'), true);
		assert.equal(scopeAllows('recorded_terminal', 'terminal'), true);
		assert.equal(scopeAllows('recorded_terminal', 'desktop'), false);
		assert.equal(scopeAllows('recorded_terminal'), false);
		assert.equal(scopeAllows('recorded_desktop', 'desktop'), true);
		assert.equal(scopeAllows('recorded_desktop', 'terminal'), false);
		assert.equal(scopeAllows('recorded_desktop'), false, 'tunnels and the rest');
		assert.equal(scopeAllows('recorded_session', 'terminal'), true);
		assert.equal(scopeAllows('recorded_session', 'desktop'), true);
		assert.equal(scopeAllows('recorded_session'), false);
	});
	it('offer what the device’s groups allow, and approvers only narrower', () => {
		assert.deepEqual(askableKinds(''), ['device', 'recorded_terminal', 'recorded_desktop', 'recorded_session']);
		assert.deepEqual(askableKinds('recorded_desktop'), ['recorded_desktop']);
		assert.deepEqual(askableKinds('recorded_session'), ['recorded_session', 'recorded_terminal', 'recorded_desktop']);
		assert.deepEqual(askableKinds('none'), []);
		assert.deepEqual(approvableKinds('device'), ['device', 'recorded_terminal', 'recorded_desktop', 'recorded_session']);
		assert.deepEqual(approvableKinds('recorded_session'), ['recorded_session', 'recorded_terminal', 'recorded_desktop']);
		assert.deepEqual(approvableKinds('recorded_desktop'), ['recorded_desktop']);
	});
	it('send a kind only where asked, and a group’s kind only with recorded sessions on', () => {
		const base = { clientId: 'c', wholeDevice: true, host: '', port: '', reason: 'r', minutes: 30 };
		assert.equal(requestBody({ ...base, kind: 'recorded_desktop' }).kind, 'recorded_desktop');
		assert.equal('kind' in requestBody({ ...base, kind: 'device' }), false);
		assert.deepEqual(approveBody({ kind: 'recorded_desktop' }), { kind: 'recorded_desktop' });
		assert.deepEqual(policyBody('', 60, true, 'recorded_desktop'), { approver_group: '', max_minutes: 60, recorded_terminal_only: true, recorded_kind: 'recorded_desktop' });
		assert.equal('recorded_kind' in policyBody('', 60, false, 'recorded_desktop'), false);
		assert.equal('recorded_kind' in policyBody('', 60, true), false, 'a server of the last release');
	});
	it('read a group’s kind and a device’s', () => {
		const [a, b, c] = parsePolicies([
			{ group_id: 'a', recorded_terminal_only: true, recorded_kind: 'recorded_desktop' },
			{ group_id: 'b', recorded_terminal_only: true },
			{ group_id: 'c', recorded_terminal_only: false, recorded_kind: 'recorded_desktop' },
		])!;
		assert.equal(a!.recorded_kind, 'recorded_desktop');
		assert.equal(b!.recorded_kind, 'recorded_terminal', 'an older server: terminals');
		assert.equal(c!.recorded_kind, '');
		const [d, e, f] = parseDevices([
			{ client_id: 'd', recorded_terminal_only: true, recorded_kind: 'none' },
			{ client_id: 'e', recorded_terminal_only: true, scope: 'recorded_desktop', recorded_kind: 'recorded_desktop' },
			{ client_id: 'f', recorded_terminal_only: true },
		])!;
		assert.equal(d!.recorded_kind, 'none');
		assert.equal(e!.scope, 'recorded_desktop');
		assert.equal(f!.recorded_kind, 'recorded_terminal');
	});
	it('say the group narrowed an approval only when the group allows just that', () => {
		const [both, desktop, older, open] = parseDevices([
			{ client_id: 'a', recorded_terminal_only: true, recorded_kind: 'recorded_session', scope: 'recorded_desktop' },
			{ client_id: 'b', recorded_terminal_only: true, recorded_kind: 'recorded_desktop', scope: 'recorded_desktop' },
			{ client_id: 'c', recorded_terminal_only: true, scope: 'recorded_terminal' },
			{ client_id: 'd', scope: 'device' },
		])!;
		assert.equal(groupNarrowed(both!), '', 'the approver chose the desktop, not the group');
		assert.match(groupNarrowed(desktop!), /a recorded remote desktop only/);
		assert.equal(groupNarrowed(older!), NARROWED_BY_GROUP, 'as older servers had it');
		assert.equal(groupNarrowed(open!), '');
	});
	it('read which kinds can be chosen now, with the reason', () => {
		const choices = parseKindChoices({ data: [
			{ kind: 'device', available: true },
			{ kind: 'recorded_desktop', available: false, message: 'No place for desktop recordings.' },
			{ kind: 'something', available: true },
		] })!;
		assert.equal(choices.length, 2);
		assert.equal(kindUnavailable(choices, 'device'), '');
		assert.equal(kindUnavailable(choices, 'recorded_desktop'), 'No place for desktop recordings.');
		assert.equal(kindUnavailable(choices, 'recorded_session'), '', 'not said: the server decides');
		assert.equal(parseKindChoices({ errors: [] }), null);
	});
});

describe('remote desktops that aren’t recorded', () => {
	it('are counted with the terminals', () => {
		const u = parseUnrecorded({ data: { count: 3, terminals: 1, desktops: 2, this_server_only: false, sessions: [
			{ session_id: 's1', kind: 'ssh' }, { session_id: 's2', kind: 'rdp' }, { session_id: 's3', kind: 'rdp' },
		] } });
		assert.equal(u.desktops, 2);
		assert.equal(u.terminals, 1);
		assert.equal(u.sessions[1]!.kind, 'rdp');
		assert.equal(unrecordedText(u), '1 terminal session and 2 remote desktops that aren’t recorded are open.');
		assert.equal(unrecordedText({ count: 2, terminals: 0, desktops: 2, thisServerOnly: false }), '2 remote desktops that aren’t recorded are open.');
		assert.equal(unrecordedText({ count: 2, thisServerOnly: false }), '2 terminal sessions that aren’t recorded are open.', 'an older server');
	});
});

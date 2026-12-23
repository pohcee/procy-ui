import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	approveBody, deviceScopeLabel, parseDevices, parseKind, parsePolicies, parseRequest, policyBody, requestBody, scopeLabel,
	RECORDED_TERMINAL_ALLOWS, RECORDED_TERMINAL_LIMITS,
} from '../utils/accessRequests.ts';
import { approvalRecordingsPath, emptyRecordingFilters, hasRecordingFilters, parseRecordingQuery, recordingParams, recordingQuery } from '../utils/recordings.ts';
import { endMessage } from '../utils/sessionMessages.ts';

describe('approvals of a recorded terminal', () => {
	it('read the kind with care: missing is the device, unknown the narrowest', () => {
		assert.equal(parseKind(undefined), 'device');
		assert.equal(parseKind('device'), 'device');
		assert.equal(parseKind('recorded_terminal'), 'recorded_terminal');
		assert.equal(parseKind('everything'), 'recorded_terminal');
		assert.equal(parseRequest({ id: 'r' })!.kind, 'device');
		assert.equal(parseRequest({ id: 'r', kind: 'recorded_terminal' })!.kind, 'recorded_terminal');
	});
	it('send a kind only when asked, so that an older server never sees one', () => {
		const base = { clientId: 'c', wholeDevice: true, host: '', port: '', reason: 'r', minutes: 30 };
		assert.equal('kind' in requestBody(base), false);
		assert.equal(requestBody({ ...base, recordedTerminal: true }).kind, 'recorded_terminal');
		assert.deepEqual(approveBody({}), {});
		assert.deepEqual(approveBody({ minutes: 20, comment: 'ok', recordedTerminal: true }), { minutes: 20, comment: 'ok', kind: 'recorded_terminal' });
		assert.deepEqual(approveBody({ detailsHash: 'h1' }), { details_hash: 'h1' }, 'an AI agent\u2019s request');
		assert.equal('recorded_terminal_only' in policyBody('', 60), false);
		assert.equal(policyBody('', 60, false).recorded_terminal_only, false);
		assert.equal(policyBody('', 60, true).recorded_terminal_only, true);
	});
	it('say plainly what they allow, and what a recording doesn’t show', () => {
		assert.equal(scopeLabel({ kind: 'recorded_terminal', service: null }), 'Recorded terminal only');
		assert.equal(scopeLabel({ kind: 'recorded_terminal', service: { host: '127.0.0.1', port: 22 } }), 'Recorded terminal only (127.0.0.1:22)');
		assert.equal(scopeLabel({ kind: 'device', service: null }), 'Whole device');
		assert.equal(deviceScopeLabel({ scope: 'recorded_terminal', service: null }), 'Recorded terminal only');
		assert.equal(deviceScopeLabel({ scope: 'service', service: { host: 'h', port: 1 } }), 'Only h:1');
		assert.match(RECORDED_TERMINAL_ALLOWS, /always recorded/);
		assert.match(RECORDED_TERMINAL_ALLOWS, /can sign the terminal in, but can’t be seen or saved/);
		assert.doesNotMatch(RECORDED_TERMINAL_ALLOWS, /or saved passwords/);
		assert.match(RECORDED_TERMINAL_LIMITS, /no more/);
	});
	it('are read from the policies and the devices', () => {
		assert.equal(parsePolicies([{ group_id: 'g', recorded_terminal_only: true }])![0]!.recorded_terminal_only, true);
		assert.equal(parsePolicies([{ group_id: 'g' }])![0]!.recorded_terminal_only, false);
		const [d] = parseDevices([{ client_id: 'c', scope: 'recorded_terminal', recorded_terminal_only: true }])!;
		assert.equal(d!.scope, 'recorded_terminal');
		assert.equal(d!.recorded_terminal_only, true);
	});
	it('link to their recordings', () => {
		assert.equal(approvalRecordingsPath('a b'), '/recordings?approval=a+b');
		const f = parseRecordingQuery({ approval: 'req-1' });
		assert.equal(f.accessRequestId, 'req-1');
		assert.equal(hasRecordingFilters(f), true);
		assert.deepEqual(recordingQuery(f), { approval: 'req-1' });
		assert.equal(recordingParams(f, 50).access_request_id, 'req-1');
		assert.equal('access_request_id' in recordingParams(emptyRecordingFilters(), 50), false);
	});
	it('explain a refusal in the server’s words', () => {
		const m = endMessage({ kind: 'error', code: 'access_request_required', message: 'Your approval is for a recorded terminal only: no.' }, 'web-1')!;
		assert.equal(m.title, 'Your approval is for a recorded terminal only');
		assert.equal(m.text, 'Your approval is for a recorded terminal only: no.');
		assert.equal(m.requestAccess, true);
	});
});

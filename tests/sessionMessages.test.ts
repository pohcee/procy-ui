import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { authReasonText, endMessage, promptParts, sessionTitle, signInText } from '../utils/sessionMessages.ts';
import type { EndReason, ErrorCode } from '../utils/remoteSessionProtocol.ts';

const failed = (code: string, message = '') => endMessage({ kind: 'error', code: code as ErrorCode, message }, 'web-01')!;

describe('promptParts', () => {
	it('keeps the server’s explanation apart from the question', () => {
		assert.deepEqual(promptParts('Verification code: '), { before: '', label: 'Verification code' });
		assert.deepEqual(promptParts('You must change your password.\nChanging password for jane.\nCurrent password: '),
			{ before: 'You must change your password.\nChanging password for jane.', label: 'Current password' });
		assert.deepEqual(promptParts(' \n'), { before: '', label: 'Answer' });
	});
});

describe('signInText', () => {
	const auth = { kind: 'auth' as const, username: '', canSave: false, reason: 'none_saved' as const, said: '', notice: '', keyId: null };
	it('says why a sign-in is asked for', () => {
		assert.match(signInText(auth, 'web-01'), /no saved sign-in/);
		assert.match(signInText({ ...auth, keyId: 3 }, 'web-01'), /Which username/);
	});
	it('says what happened to the user’s keys, once', () => {
		const notice = 'Your key wasn’t accepted for jane.';
		assert.equal(signInText({ ...auth, reason: 'refused', notice }, 'web-01'), notice);
		assert.match(signInText({ ...auth, reason: 'vault_locked', notice }, 'web-01'), /^Your key wasn’t.*vault/);
	});
});

describe('endMessage', () => {
	it('shows the server’s reason where one code has many', () => {
		for (const code of ['bad_request', 'target_unreachable', 'sign_in_failed', 'host_key_rejected', 'refused']) {
			assert.equal(failed(code, 'Because of this.').text, 'Because of this.', code);
			assert.ok(failed(code).text, code);
		}
	});
	it('doesn’t say that nothing answered when the server did', () => {
		const m = failed('target_unreachable', 'The SSH server at 127.0.0.1:22 only offers outdated encryption (key exchange). Update it to connect.');
		assert.match(m.text, /outdated encryption/);
		assert.doesNotMatch(m.title, /answer/);
	});
	it('explains the others itself', () => {
		assert.match(failed('device_offline', 'The device is not connected.').text, /Try again when it is back online/);
	});
	it('shows the words of a newer server', () => {
		assert.equal(failed('something_new', 'New.').text, 'New.');
	});
	it('doesn’t guess why the server ended a session', () => {
		assert.doesNotMatch(endMessage({ kind: 'ended', reason: 'expired', code: null }, 'web-01')!.text, /away too long/);
	});
	it('says what happens when the server couldn’t be told', () => {
		assert.match(endMessage({ kind: 'ended', reason: 'disconnected_away', code: null }, 'web-01')!.text, /5 minutes/);
	});
});

describe('a remote desktop', () => {
	const desktop = (code: string, message = '') => endMessage({ kind: 'error', code: code as ErrorCode, message }, 'win-01', 'rdp')!;
	const ended = (reason: EndReason) => endMessage({ kind: 'ended', reason, code: null }, 'win-01', 'rdp')!;

	it('has words of its own', () => {
		for (const code of ['target_unreachable', 'server_busy', 'desktop_unavailable', 'nla_required', 'too_many_sessions', 'bad_request', 'refused', 'connection_lost', 'internal', 'device_offline', 'sign_in_failed', 'server_updating']) {
			const { title, text } = desktop(code);
			assert.ok(title && text, code);
			assert.doesNotMatch(title + text, /terminal|SSH/i, code);
		}
	});
	it('passes on what the server found at the address', () => {
		assert.equal(desktop('target_unreachable', 'It only offers the old encryption.').text, 'It only offers the old encryption.');
		assert.equal(desktop('nla_required', 'No NLA there.').other, true);
	});
	it('ends in ways a terminal doesn’t', () => {
		assert.equal(ended('exited').title, 'Signed out');
		assert.match(ended('desktop_taken').text, /one at a time/);
		assert.match(ended('connection_lost').text, /win-01/);
		assert.equal(ended('disconnected').title, 'Disconnected');
	});
	it('explains a refused sign-in without one-time codes', () => {
		assert.match(authReasonText('refused', 'win-01', true), /DOMAIN\\name/);
		assert.doesNotMatch(authReasonText('refused', 'win-01', true), /code/);
	});
	it('has a title of its own', () => {
		assert.equal(sessionTitle('win-01', '', { kind: 'ready' }, 'rdp'), 'win-01 · Desktop');
		assert.equal(sessionTitle('win-01', '', { kind: 'ready' }), 'win-01 · Terminal');
	});
});

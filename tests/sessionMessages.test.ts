import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { endMessage, promptParts, signInText } from '../utils/sessionMessages.ts';
import type { ErrorCode } from '../utils/remoteSessionProtocol.ts';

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

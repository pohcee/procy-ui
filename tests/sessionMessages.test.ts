import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { endMessage } from '../utils/sessionMessages.ts';
import type { ErrorCode } from '../utils/remoteSessionProtocol.ts';

const failed = (code: string, message = '') => endMessage({ kind: 'error', code: code as ErrorCode, message }, 'web-01')!;

describe('endMessage', () => {
	it('shows the server’s reason where one code has many', () => {
		for (const code of ['bad_request', 'sign_in_failed', 'host_key_rejected', 'refused']) {
			assert.equal(failed(code, 'Because of this.').text, 'Because of this.', code);
			assert.ok(failed(code).text, code);
		}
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

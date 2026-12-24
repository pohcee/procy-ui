import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { installPasswordStep, newPasswordErrorMessage, newPasswordOf } from '../utils/installPassword.ts';

describe('installPasswordStep', () => {
	it('pairs right away with a known password (a new credential, or a standalone server)', () => {
		assert.equal(installPasswordStep('a-known-password'), 'pair');
	});
	it('offers a new password when the server keeps only a hash', () => {
		assert.equal(installPasswordStep(''), 'offer-new-password');
		assert.equal(installPasswordStep(undefined), 'offer-new-password');
		assert.equal(installPasswordStep(null), 'offer-new-password');
	});
});

describe('newPasswordOf', () => {
	it('reads the password of the response', () => {
		assert.equal(newPasswordOf({ data: { id: 'dev-1', password: 'n3w-pass_word' } }), 'n3w-pass_word');
	});
	it('refuses a response without one', () => {
		for (const r of [null, {}, { data: {} }, { data: { password: '' } }, { data: { password: 42 } }]) {
			assert.throws(() => newPasswordOf(r), /did not return a new password/);
		}
	});
});

describe('newPasswordErrorMessage', () => {
	const apiErr = (code: string, title = 'x', status = 405) => ({ status, data: { errors: [{ code, title }] } });
	it('explains a credential that is gone', () => {
		assert.equal(newPasswordErrorMessage(apiErr('ERR_CODE_CLIENT_AUTH_NOT_FOUND', 'not found', 404)), 'This device credential no longer exists.');
		assert.equal(newPasswordErrorMessage({ statusCode: 404 }), 'This device credential no longer exists.');
	});
	it('explains a server that cannot change passwords', () => {
		for (const code of ['ERR_CODE_CLIENT_AUTH_PASSWORD_NOT_SUPPORTED', 'ERR_CODE_CLIENT_AUTH_RO', 'ERR_CODE_CLIENT_AUTH_SINGLE']) {
			assert.equal(newPasswordErrorMessage(apiErr(code)), 'This server does not allow changing client passwords.');
		}
	});
	it('passes other errors through', () => {
		assert.equal(newPasswordErrorMessage(apiErr('', 'Forbidden', 403)), 'Could not generate a new password: Forbidden');
		assert.equal(newPasswordErrorMessage(new Error('offline')), 'Could not generate a new password: offline');
	});
});

import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorMessage, apiErrorTitle } from '../utils/apiError.ts';
import { setLanguage } from '../utils/i18n.ts';

afterEach(() => setLanguage('en'));

const refusal = (title: string, code = '', detail = '') => ({ data: { errors: [{ code, title, detail }] } });

const de = {
	'Not authorized: the username or password is wrong, or you were signed out. Sign in again.': 'Nicht autorisiert',
	'Port {port} is already in use.': 'Port {port} wird bereits verwendet.',
	'The port is already in use.': 'Der Port wird bereits verwendet.',
	'The device isn’t connected.': 'Das Gerät ist nicht verbunden.',
	'You don’t have the permission for this ({permission}).': 'Keine Berechtigung ({permission}).',
	'unknown error': 'unbekannter Fehler',
};

describe('apiErrorMessage', () => {
	it('shows the server’s own text in English', () => {
		for (const title of ['unauthorized', 'Port 8080 already in use.', 'client is not connected', 'user does not have "commands" permission', 'something else']) {
			assert.equal(apiErrorMessage(refusal(title, 'ERR_CODE_LOCAL_PORT_IN_USE')), title);
			assert.equal(apiErrorMessage(refusal(title)), title);
		}
		assert.equal(apiErrorMessage(refusal('', '', 'only a detail')), 'only a detail');
		assert.equal(apiErrorMessage(new Error('offline')), 'offline');
		assert.equal(apiErrorMessage(null), 'unknown error');
	});

	it('translates a known code first, with the port of the message', () => {
		setLanguage('de', de);
		assert.equal(apiErrorMessage(refusal('Port 8080 already in use.', 'ERR_CODE_LOCAL_PORT_IN_USE')), 'Port 8080 wird bereits verwendet.');
		assert.equal(apiErrorMessage(refusal('Port in use.', 'ERR_CODE_LOCAL_PORT_IN_USE')), 'Der Port wird bereits verwendet.');
	});

	it('translates a known title, matched exactly', () => {
		setLanguage('de', de);
		assert.equal(apiErrorMessage(refusal('unauthorized')), 'Nicht autorisiert');
		assert.equal(apiErrorMessage(refusal('client is not connected')), 'Das Gerät ist nicht verbunden.');
		assert.equal(apiErrorMessage(refusal('The device is not connected.')), 'Das Gerät ist nicht verbunden.');
		assert.equal(apiErrorMessage(refusal('user does not have "commands" permission')), 'Keine Berechtigung ("commands").');
		// Not exactly a known title: as the server says it.
		assert.equal(apiErrorMessage(refusal('Unauthorized!')), 'Unauthorized!');
		assert.equal(apiErrorMessage(refusal('toString')), 'toString');
		assert.equal(apiErrorMessage(refusal('', '', 'unauthorized')), 'Nicht autorisiert');
		assert.equal(apiErrorMessage(null), 'unbekannter Fehler');
	});

	it('shows the 409 file_exists of restoring a deleted file, translated', () => {
		const exists = refusal('A file with this name exists now: rename or delete it first.', 'file_exists');
		assert.equal(apiErrorMessage(exists), 'A file with this name exists now: rename or delete it first.');
		setLanguage('de', { 'A file with this name exists now: rename or delete it first.': 'Es gibt jetzt eine Datei mit diesem Namen.' });
		assert.equal(apiErrorMessage(exists), 'Es gibt jetzt eine Datei mit diesem Namen.');
	});

	it('keeps the English of a known text that has no translation yet', () => {
		setLanguage('fr', {});
		assert.equal(apiErrorMessage(refusal('client is not connected')), 'The device isn’t connected.');
	});
});

describe('apiErrorTitle', () => {
	it('is always the server’s English, for callers that match it by its words', () => {
		setLanguage('de', de);
		assert.equal(apiErrorTitle(refusal('unauthorized')), 'unauthorized');
		assert.equal(apiErrorTitle(refusal('Port 8080 already in use.', 'ERR_CODE_LOCAL_PORT_IN_USE')), 'Port 8080 already in use.');
		assert.equal(apiErrorTitle(refusal('', '', 'a detail')), 'a detail');
		assert.equal(apiErrorTitle(null), '');
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DESKTOP_KEYBOARDS, isDesktopKeyboard, keyboardForLanguages, keyboardLabel } from '../utils/desktopKeyboards.ts';

describe('the keyboard layout of a desktop', () => {
	it('starts from the browser’s languages', () => {
		assert.equal(keyboardForLanguages(['en-US', 'en']), 'en-us-qwerty');
		assert.equal(keyboardForLanguages(['en-GB']), 'en-gb-qwerty');
		assert.equal(keyboardForLanguages(['de-AT', 'de']), 'de-de-qwertz');
		assert.equal(keyboardForLanguages(['fr-CH']), 'fr-ch-qwertz');
		assert.equal(keyboardForLanguages(['es-MX']), 'es-latam-qwerty');
		assert.equal(keyboardForLanguages(['es']), 'es-es-qwerty');
		assert.equal(keyboardForLanguages(['eo', 'sv-SE']), 'sv-se-qwerty');
		assert.equal(keyboardForLanguages(['eo']), 'en-us-qwerty');
		assert.equal(keyboardForLanguages([]), 'en-us-qwerty');
	});
	it('is always one that exists', () => {
		for (const language of ['en', 'en-ie', 'nl', 'nl-be', 'de-li', 'fi', 'nb', 'nn', 'pt', 'pt-br', 'cs', 'da', 'hu', 'it', 'ja', 'pl', 'ro', 'tr', 'fr-be', 'fr-ca']) {
			assert.ok(isDesktopKeyboard(keyboardForLanguages([language])), language);
		}
		assert.equal(new Set(DESKTOP_KEYBOARDS.map(k => k.value)).size, 23);
		assert.equal(isDesktopKeyboard('klingon'), false);
		assert.equal(keyboardLabel('da-dk-qwerty'), 'Danish');
	});
});

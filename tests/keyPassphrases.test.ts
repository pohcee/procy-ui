import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { keyPassphrases } from '../utils/keyPassphrases.ts';

describe('keyPassphrases', () => {
	it('keeps passphrases per key until they are forgotten or the user signs out', () => {
		keyPassphrases.remember(1, 'a');
		keyPassphrases.remember(2, 'b');
		assert.equal(keyPassphrases.get(1), 'a');
		keyPassphrases.forget(1);
		assert.equal(keyPassphrases.get(1), undefined);
		assert.equal(keyPassphrases.get(2), 'b');
		keyPassphrases.clear();
		assert.equal(keyPassphrases.get(2), undefined);
	});
});

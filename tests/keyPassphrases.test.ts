import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { keyPassphrases } from '../utils/keyPassphrases.ts';

describe('keyPassphrases', () => {
	it('keeps passphrases per key until they are forgotten or the user signs out', () => {
		keyPassphrases.remember(1, 'a');
		keyPassphrases.worked(1);
		keyPassphrases.remember(2, 'b');
		keyPassphrases.worked(2);
		assert.equal(keyPassphrases.get(1), 'a');
		keyPassphrases.forget(1);
		assert.equal(keyPassphrases.get(1), undefined);
		assert.equal(keyPassphrases.get(2), 'b');
		keyPassphrases.clear();
		assert.equal(keyPassphrases.get(2), undefined);
	});

	it('keeps only those that opened their key', () => {
		keyPassphrases.remember(1, 'wrong');
		assert.equal(keyPassphrases.get(1), undefined);
		keyPassphrases.worked(null); // the device credential signed in
		keyPassphrases.worked(1);
		assert.equal(keyPassphrases.get(1), undefined);
		keyPassphrases.remember(1, 'wrong');
		keyPassphrases.worked(2);
		assert.equal(keyPassphrases.get(1), undefined);
		keyPassphrases.remember(1, 'right');
		keyPassphrases.worked(1);
		assert.equal(keyPassphrases.get(1), 'right');
		keyPassphrases.worked(1); // again, without asking
		assert.equal(keyPassphrases.get(1), 'right');
		keyPassphrases.clear();
	});
});

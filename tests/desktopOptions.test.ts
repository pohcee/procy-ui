import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { keyboardOptions, sizeOptions } from '../utils/desktopOptions.ts';

describe('choices of the remote desktop', () => {
	it('include the size in use', () => {
		assert.deepEqual(sizeOptions('window')[0], { value: 'window', label: 'Fit the window' });
		assert.ok(sizeOptions('1400x900').some(o => o.label === '1400 × 900'));
		assert.equal(sizeOptions('1280x720').filter(o => o.value === '1280x720').length, 1);
		assert.deepEqual(sizeOptions('1280x800').map(o => o.value).slice(1, 5), ['1024x768', '1280x720', '1280x800', '1280x960']);
	});
	it('say which keyboard the browser’s language gives', () => {
		assert.deepEqual(keyboardOptions(['de-DE'])[0], { value: '', label: 'Browser language: German' });
	});
});

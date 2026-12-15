import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clipboardBytes, clipboardText, fromBase64, toBase64 } from '../utils/desktopClient.ts';

describe('the clipboard', () => {
	it('is UTF-8, with an emoji in two halves as guacd wants it', () => {
		const { bytes, cut } = clipboardBytes('Grüße\n€');
		assert.equal(cut, false);
		assert.equal(toBase64(bytes), Buffer.from('Grüße\n€').toString('base64'));
		assert.deepEqual([...clipboardBytes('😀').bytes], [0xED, 0xA0, 0xBD, 0xED, 0xB8, 0x80]);
	});
	it('comes back the same', () => {
		for (const text of ['Grüße 😀 €', '', 'a\tb', '日本語']) assert.equal(clipboardText(fromBase64(toBase64(clipboardBytes(text).bytes))), text);
		assert.equal(clipboardText(Buffer.from('😀')), '😀');
		assert.equal(clipboardText(Uint8Array.of(0xFF, 0x41)).length > 0, true);
	});
	it('is cut between characters when it is too long', () => {
		const { bytes, cut } = clipboardBytes('ab😀', 5);
		assert.equal(cut, true);
		assert.equal(clipboardText(bytes), 'ab');
		assert.equal(clipboardBytes('a'.repeat(10), 10).cut, false);
		assert.equal(clipboardText(clipboardBytes('aé', 2).bytes), 'a');
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { commandAsCtrl, functionKey, isMeta, KEY, keysymOf, normalLines, textChange } from '../utils/desktopKeys.ts';

describe('keys of a desktop', () => {
	it('are X11 keysyms', () => {
		assert.equal(keysymOf('a'), 0x61);
		assert.equal(keysymOf('ß'), 0xDF);
		assert.equal(keysymOf('€'), 0x010020AC);
		assert.equal(keysymOf('😀'), 0x0101F600);
		assert.equal(keysymOf('\n'), KEY.Return);
		assert.equal(functionKey(12), 0xFFC9);
	});
	it('are Ctrl instead of Command on a Mac, for copy, paste and the like', () => {
		assert.equal(commandAsCtrl(true, true, keysymOf('c')), true);
		assert.equal(commandAsCtrl(true, false, keysymOf('c')), false);
		assert.equal(commandAsCtrl(false, true, keysymOf('c')), false);
		assert.equal(commandAsCtrl(true, true, keysymOf('l')), false);
		assert.ok(isMeta(KEY.Windows) && !isMeta(KEY.Ctrl));
	});
});

describe('a phone’s keyboard', () => {
	it('is read by what changed in the text', () => {
		assert.deepEqual(textChange('ab', 'abc'), { erase: 0, insert: 'c' });
		assert.deepEqual(textChange('abc', 'ab'), { erase: 1, insert: '' });
		// Autocorrection replaces the word.
		assert.deepEqual(textChange('teh', 'the '), { erase: 2, insert: 'he ' });
		assert.deepEqual(textChange('x', 'x'), { erase: 0, insert: '' });
		assert.deepEqual(textChange('a😀', 'a'), { erase: 1, insert: '' });
	});
	it('gives text with plain line ends', () => {
		assert.equal(normalLines('a\r\nb\rc\n'), 'a\nb\nc\n');
	});
});

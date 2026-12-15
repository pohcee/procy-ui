import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	applySticky, controlChar, inputDelta, isTerminalReply, keySequence, needsPasteWarning, pasteLines, preparePaste,
} from '../utils/terminalKeys.ts';

describe('keySequence', () => {
	it('sends what a terminal sends', () => {
		assert.equal(keySequence('Escape'), '\x1b');
		assert.equal(keySequence('Tab'), '\t');
		assert.equal(keySequence('Tab', { shift: true }), '\x1b[Z');
		assert.equal(keySequence('ArrowUp'), '\x1b[A');
		assert.equal(keySequence('ArrowUp', {}, true), '\x1bOA');
		assert.equal(keySequence('ArrowLeft', { ctrl: true }, true), '\x1b[1;5D');
		assert.equal(keySequence('Home', { alt: true }), '\x1b[1;3H');
		assert.equal(keySequence('PageUp'), '\x1b[5~');
		assert.equal(keySequence('Delete', { ctrl: true }), '\x1b[3;5~');
		assert.equal(keySequence('F1'), '\x1bOP');
		assert.equal(keySequence('F5'), '\x1b[15~');
		assert.equal(keySequence('F12'), '\x1b[24~');
	});
});

describe('sticky modifiers', () => {
	it('turn a typed letter into a control character', () => {
		assert.equal(controlChar('c'), '\x03');
		assert.equal(controlChar('C'), '\x03');
		assert.equal(controlChar('['), '\x1b');
		assert.equal(controlChar(' '), '\0');
		assert.equal(controlChar('ä'), 'ä');
		assert.deepEqual(applySticky('c', { ctrl: true }), { data: '\x03', used: true });
		assert.deepEqual(applySticky('b', { alt: true }), { data: '\x1bb', used: true });
		assert.deepEqual(applySticky('c', { ctrl: true, alt: true }), { data: '\x1b\x03', used: true });
	});
	it('apply to the first letter of a word that arrives at once', () => {
		assert.deepEqual(applySticky('cd', { ctrl: true }), { data: '\x03d', used: true });
	});
	it('apply to arrow keys', () => {
		assert.deepEqual(applySticky('\x1bOC', { ctrl: true }), { data: '\x1b[1;5C', used: true });
	});
	it('wait for the next key when the data was not typed', () => {
		for (const reply of ['\x1b[?1;2c', '\x1b[12;4R', '\x1b[I', '\x1b[<0;3;4M']) {
			assert.deepEqual(applySticky(reply, { ctrl: true }), { data: reply, used: false });
		}
		assert.deepEqual(applySticky('c', {}), { data: 'c', used: false });
	});
});

describe('isTerminalReply', () => {
	it('knows the answers xterm gives on its own', () => {
		for (const r of ['\x1b[?1;2c', '\x1b[>0;276;0c', '\x1b[12;4R', '\x1b[0n', '\x1b[?2026;2$y', '\x1b]10;rgb:ff/ff/ff\x07', '\x1bP1$r0m\x1b\\', '\x1b[I', '\x1b[O']) {
			assert.equal(isTerminalReply(r), true, JSON.stringify(r));
		}
	});
	it('lets typed keys through', () => {
		for (const k of ['a', '\x1b', '\x1b[A', '\x1bOA', '\x1b[5~', '\x1b[1;5C', '\x1bb', '\x03', '\x1b[Z']) {
			assert.equal(isTerminalReply(k), false, JSON.stringify(k));
		}
	});
});

describe('paste', () => {
	it('sends line breaks as Enter and marks the paste when the program asks for it', () => {
		assert.equal(preparePaste('a\r\nb\nc\t', false), 'a\rb\rc\t');
		assert.equal(preparePaste('a\nb', true), '\x1b[200~a\rb\x1b[201~');
	});
	it('can’t end the marked paste early', () => {
		assert.equal(preparePaste('x\x1b[201~rm -rf /\n', true), '\x1b[200~x[201~rm -rf /\r\x1b[201~');
		assert.equal(preparePaste('a\x9b201~b', true), '\x1b[200~a201~b\x1b[201~');
	});
	it('keeps every other character', () => {
		assert.equal(preparePaste('ä€😀', false), 'ä€😀');
	});
	it('asks first for several lines', () => {
		assert.equal(pasteLines('a\nb\r\nc\n'), 3);
		assert.equal(pasteLines('a'), 1);
		assert.equal(needsPasteWarning('ls -la'), false);
		assert.equal(needsPasteWarning('reboot\n'), true);
	});
});

describe('inputDelta (phone keyboards)', () => {
	it('finds what was typed, deleted or replaced', () => {
		assert.deepEqual(inputDelta('  l', '  ls'), { deletes: 0, text: 's' });
		assert.deepEqual(inputDelta('  ls', '  l'), { deletes: 1, text: '' });
		assert.deepEqual(inputDelta('  teh', '  the'), { deletes: 2, text: 'he' });
		assert.deepEqual(inputDelta('  ', '  '), { deletes: 0, text: '' });
	});
	it('counts characters, not code units', () => {
		assert.deepEqual(inputDelta('a😀', 'a'), { deletes: 1, text: '' });
	});
});

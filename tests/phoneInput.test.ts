import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { composesText, PhoneInput } from '../utils/phoneInput.ts';

const later = () => new Promise(resolve => setTimeout(resolve, 5));

class Field {
	value = '';
	setAttribute() {}
	setSelectionRange() {}
}

/** A phone's keyboard and xterm.js's input field, without a browser. */
function setup(languages = ['en-US']) {
	const host = new EventTarget();
	const field = new Field();
	const sent: string[] = [];
	const pasted: string[] = [];
	const hooks = { sticky: false };
	const input = new PhoneInput(
		host as unknown as HTMLElement,
		field as unknown as HTMLTextAreaElement,
		{ send: d => sent.push(d), paste: t => pasted.push(t), sticky: () => hooks.sticky },
		languages,
	);
	const fire = (type: string, props: Record<string, unknown> = {}) =>
		host.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
	let word = '';
	return {
		field, sent, pasted, hooks, fire, input,
		/** The word being written is now `text`, as Android keyboards report it. */
		compose(text: string) {
			fire('keydown', { keyCode: 229 });
			if (!word) fire('compositionstart');
			field.value = field.value.slice(0, field.value.length - word.length) + text;
			word = text;
			fire('input', { inputType: 'insertCompositionText', data: text });
		},
		commit() {
			word = '';
			fire('compositionend');
		},
		insert(text: string) {
			field.value += text;
			fire('input', { inputType: 'insertText', data: text });
		},
		/** An iPhone's key: a real key press, whose text reaches the field only some time later. */
		async press(key: string, keyCode = key.toUpperCase().charCodeAt(0)) {
			if (!fire('keydown', { key, keyCode })) return;
			// Now xterm.js sends it.
			sent.push(key);
			if (!fire('keypress', { key, keyCode })) return;
			await later();
			this.insert(key);
		},
		all: () => sent.join(''),
	};
}

describe('PhoneInput', () => {
	it('sends each letter of a composition at once, and nothing more when it ends', async () => {
		const t = setup();
		t.compose('l');
		t.compose('ls');
		assert.deepEqual(t.sent, ['l', 's']);
		t.commit();
		await later();
		assert.equal(t.all(), 'ls');
	});

	it('follows a correction of the word', () => {
		const t = setup();
		t.compose('teh');
		t.compose('the');
		assert.equal(t.all(), 'teh\x7f\x7fhe');
	});

	it('sends Backspace also with nothing typed before', () => {
		const t = setup();
		t.field.value = t.field.value.slice(0, -1);
		t.fire('input', { inputType: 'deleteContentBackward' });
		t.field.value = t.field.value.slice(0, -1);
		t.fire('input', { inputType: 'deleteContentBackward' });
		assert.equal(t.all(), '\x7f\x7f');
	});

	it('typing right after a tap is not doubled (xterm.js empties the field when it loses the focus)', async () => {
		const t = setup();
		t.field.value = '';
		t.fire('focusin');
		t.compose('l');
		await later();
		t.compose('ls');
		assert.equal(t.all(), 'ls');
	});

	it('a field emptied without notice sends no deletions', () => {
		const t = setup();
		t.field.value = '';
		t.compose('l');
		assert.equal(t.all(), 'l');
	});

	it('sends space, capitals and symbols of an iPhone once, though the field changes late', async () => {
		const t = setup();
		for (const key of ['l', 's', ' ', '-', 'A', ' ', '€']) await t.press(key);
		await later();
		assert.equal(t.all(), 'ls -A €');
	});

	it('leaves shortcuts, named keys and accents after a dead key to xterm.js', () => {
		const t = setup();
		assert.ok(t.fire('keydown', { key: 'c', keyCode: 67, ctrlKey: true }));
		assert.ok(t.fire('keydown', { key: 'Enter', keyCode: 13 }));
		assert.ok(t.fire('keydown', { key: 'Dead', keyCode: 222 }));
		assert.ok(t.fire('keydown', { key: 'Shift', keyCode: 16 }));
		assert.ok(t.fire('keydown', { key: 'E', keyCode: 69 }));
		assert.equal(t.all(), '');
		assert.ok(!t.fire('keydown', { key: 'E', keyCode: 69 }));
		assert.equal(t.all(), 'E');
	});

	it('leaves a character to xterm.js when a key press brought it', async () => {
		const t = setup();
		t.fire('keydown', { keyCode: 32 });
		t.fire('keypress');
		t.insert(' ');
		await later();
		assert.equal(t.all(), '');
		t.insert('a');
		assert.equal(t.all(), 'a');
	});

	it('sends a swallowed key press only once even when the next letter comes from the phone’s keyboard', () => {
		const t = setup();
		t.fire('keydown', { keyCode: 76 });
		t.fire('keypress');
		t.insert('L');
		t.compose('s');
		assert.equal(t.all(), 's');
	});

	it('a key press without a change of the field swallows nothing later', async () => {
		const t = setup();
		t.fire('keydown', { keyCode: 76 });
		t.fire('keypress');
		await later();
		t.insert('word');
		assert.equal(t.all(), 'word');
	});

	it('text of several lines is pasted, a line break is Enter', () => {
		const t = setup();
		t.insert('a\nb');
		assert.deepEqual(t.pasted, ['a\nb']);
		t.insert('\n');
		assert.deepEqual(t.sent, ['\r']);
	});

	it('with a sticky key waiting each letter stands alone', () => {
		const t = setup();
		t.hooks.sticky = true;
		t.insert('c');
		t.hooks.sticky = false;
		t.insert('d');
		assert.deepEqual(t.sent, ['c', 'd']);
	});

	it('leaves compositions to xterm.js for Chinese, Japanese and Korean', () => {
		assert.ok(composesText(['en', 'ja-JP']));
		assert.ok(!composesText(['en', 'de']));
		const t = setup(['zh-CN']);
		t.compose('ni');
		assert.equal(t.all(), '');
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extraHint, isCutOff, placeTip } from '../utils/longText.ts';

const size = (over = {}) => ({ scrollWidth: 100, clientWidth: 100, scrollHeight: 20, clientHeight: 20, ...over });
const style = (over = {}) => () => ({ textOverflow: 'clip', webkitLineClamp: 'none', ...over });

describe('isCutOff', () => {
	it('is false while the text fits, without reading the style', () => {
		assert.equal(isCutOff(size(), () => assert.fail('read the style')), false);
	});
	it('is true for one line that ends in an ellipsis', () => {
		assert.equal(isCutOff(size({ scrollWidth: 140 }), style({ textOverflow: 'ellipsis' })), true);
	});
	it('is true for clamped lines', () => {
		assert.equal(isCutOff(size({ scrollHeight: 60 }), style({ webkitLineClamp: '2' })), true);
	});
	it('leaves scrolling areas alone', () => {
		assert.equal(isCutOff(size({ scrollWidth: 900, scrollHeight: 900 }), style()), false);
	});
	it('does not take a tall glyph on a one-line text for hidden text', () => {
		assert.equal(isCutOff(size({ scrollHeight: 22 }), style({ textOverflow: 'ellipsis' })), false);
	});
});

describe('extraHint', () => {
	it('drops a title that only repeats the text', () => {
		assert.equal(extraHint('Windows  Server\n2012', 'Windows Server 2012'), '');
		assert.equal(extraHint('web-1', null), '');
	});
	it('keeps a title that says more', () => {
		assert.equal(extraHint('web-1', 'ID 42'), 'ID 42');
	});
});

describe('placeTip', () => {
	const view = { width: 1000, height: 600 };
	const tip = { width: 300, height: 40 };
	it('goes above the text, at its start', () => {
		assert.deepEqual(placeTip({ left: 200, top: 300, width: 100, height: 20 }, tip, view), { left: 200, top: 254 });
	});
	it('goes below near the top of the window', () => {
		assert.deepEqual(placeTip({ left: 200, top: 10, width: 100, height: 20 }, tip, view), { left: 200, top: 36 });
	});
	it('stays inside the window on the right, and on a phone', () => {
		assert.equal(placeTip({ left: 950, top: 300, width: 40, height: 20 }, tip, view).left, 692);
		assert.equal(placeTip({ left: 60, top: 300, width: 40, height: 20 }, { width: 400, height: 40 }, { width: 390, height: 800 }).left, 8);
	});
});

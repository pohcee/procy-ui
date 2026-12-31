import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cellLimit } from '../utils/listFit.ts';

const cols = (...widths: number[]) => widths.map(width => ({ width, keep: false }));

describe('cellLimit', () => {
	it('leaves a list alone that fits', () => assert.equal(cellLimit(cols(200, 300), 500), null));
	it('takes the room from the longest columns only', () => {
		// 100 stays, the other two share the remaining 500.
		assert.equal(cellLimit(cols(100, 400, 600), 600), 250);
		assert.equal(cellLimit(cols(100, 200, 600), 600), 300);
	});
	it('fits exactly', () => {
		const widths = [80, 312, 455, 139, 127, 310];
		const limit = cellLimit(cols(...widths), 1000)!;
		const used = widths.reduce((sum, w) => sum + Math.min(w, limit), 0);
		assert.ok(used <= 1000 && used > 990);
	});
	it('never cuts off a column to keep', () => {
		assert.equal(cellLimit([{ width: 300, keep: true }, { width: 400, keep: false }], 500), 200);
	});
	it('leaves more of the name', () => {
		// 500 for a name and one other: 300 and 200.
		assert.equal(cellLimit([{ width: 600, keep: false, name: true }, { width: 400, keep: false }], 500), 200);
		assert.equal(cellLimit([{ width: 220, keep: false, name: true }, { width: 400, keep: false }], 500), 280);
	});
	it('stops where nothing could be read any more', () => {
		assert.equal(cellLimit(cols(200, 200, 200, 200), 300, 88), 88);
		assert.equal(cellLimit([{ width: 600, keep: true }], 300, 88), 88);
	});
});

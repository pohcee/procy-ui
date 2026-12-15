import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LineScroller, LONG_PRESS_MS, selectionBetween, TouchGestures, wordAt, type Point } from '../utils/terminalTouch.ts';

const setup = () => {
	const log: string[] = [];
	const t = { time: 1000, timer: null as null | (() => void), frame: null as null | (() => void), scrolled: 0 };
	const g = new TouchGestures({
		scroll: (px) => {
			t.scrolled += px;
			log.push('scroll');
		},
		pinchStart: () => log.push('pinchStart'),
		pinch: s => log.push(`pinch ${s.toFixed(2)}`),
		pinchEnd: () => log.push('pinchEnd'),
		selectStart: p => log.push(`select ${p.x},${p.y}`),
		selectTo: p => log.push(`to ${p.x},${p.y}`),
		selectEnd: () => log.push('selectEnd'),
		now: () => t.time,
		setTimeout: (fn, ms) => {
			assert.equal(ms, LONG_PRESS_MS);
			t.timer = fn;
			return 1;
		},
		clearTimeout: () => {
			t.timer = null;
		},
		requestFrame: (fn) => {
			t.frame = fn;
			return 1;
		},
		cancelFrame: () => {
			t.frame = null;
		},
	});
	const p = (x: number, y: number): Point => ({ x, y });
	const frames = (max = 1000) => {
		let n = 0;
		while (t.frame && n < max) {
			const f = t.frame;
			t.frame = null;
			t.time += 16;
			f();
			n++;
		}
		return n;
	};
	return { g, log, t, p, frames };
};

describe('touch on the terminal', () => {
	it('leaves a tap to the browser, also with a slightly moving finger', () => {
		const { g, log, p, t } = setup();
		assert.equal(g.start([p(10, 10)]), false);
		assert.equal(g.move([p(14, 13)]), false);
		assert.equal(g.end([]), false);
		assert.deepEqual(log, []);
		assert.equal(t.timer, null);
	});

	it('drag scrolls with the finger: up is towards newer output', () => {
		const { g, t, p } = setup();
		g.start([p(10, 300)]);
		g.move([p(10, 280)]);
		t.time += 100;
		g.move([p(10, 180)]);
		assert.equal(t.scrolled, 100);
		t.time += 200;
		assert.equal(g.end([]), true);
		assert.equal(t.frame, null, 'a finger that rested does not flick');
	});

	it('a flick keeps rolling, slows down and stops', () => {
		const { g, t, p, frames } = setup();
		g.start([p(10, 300)]);
		g.move([p(10, 280)]);
		for (let y = 260; y >= 200; y -= 20) {
			t.time += 16;
			g.move([p(10, y)]);
		}
		const dragged = t.scrolled;
		g.end([]);
		const n = frames();
		assert.ok(n > 10 && n < 200, String(n));
		assert.ok(t.scrolled > dragged + 100);
	});

	it('touching a rolling screen stops it and is not a tap', () => {
		const { g, t, p, frames } = setup();
		g.start([p(10, 300)]);
		g.move([p(10, 280)]);
		t.time += 16;
		g.move([p(10, 240)]);
		g.end([]);
		frames(3);
		g.start([p(10, 100)]);
		assert.equal(t.frame, null);
		assert.equal(g.end([]), true);
	});

	it('a long press selects and drags the selection', () => {
		const { g, log, t, p } = setup();
		g.start([p(50, 60)]);
		t.timer!();
		g.move([p(90, 61)]);
		assert.equal(g.end([]), true);
		assert.deepEqual(log, ['select 50,60', 'to 90,61', 'selectEnd']);
	});

	it('two fingers pinch, and the last one lifted does not scroll', () => {
		const { g, log, t, p } = setup();
		g.start([p(100, 100)]);
		g.start([p(100, 100), p(200, 100)]);
		assert.equal(t.timer, null);
		g.move([p(50, 100), p(250, 100)]);
		g.end([p(50, 100)]);
		g.move([p(50, 10)]);
		g.end([]);
		assert.deepEqual(log, ['pinchStart', 'pinch 2.00', 'pinchEnd']);
	});
});

describe('LineScroller', () => {
	it('keeps the part of a line for the next move', () => {
		const s = new LineScroller();
		assert.equal(s.lines(10, 16), 0);
		assert.equal(s.lines(10, 16), 1);
		assert.equal(s.lines(-20, 16), -1);
		assert.equal(s.lines(100, 0), 0);
	});
});

describe('selecting', () => {
	it('spans lines in both directions', () => {
		assert.deepEqual(selectionBetween({ col: 5, row: 2 }, { col: 3, row: 3 }, 80), { col: 5, row: 2, length: 79 });
		assert.deepEqual(selectionBetween({ col: 3, row: 3 }, { col: 5, row: 2 }, 80), { col: 5, row: 2, length: 79 });
		assert.deepEqual(selectionBetween({ col: 5, row: 2 }, { col: 5, row: 2 }, 80), { col: 5, row: 2, length: 1 });
	});
	it('starts with the word under the finger, paths and addresses whole', () => {
		assert.deepEqual(wordAt('cat /var/log/app.log | less', 8), { from: 4, to: 19 });
		assert.deepEqual(wordAt('cat  x', 4), { from: 4, to: 4 });
		assert.deepEqual(wordAt('abc', 40), { from: 40, to: 40 });
	});
});

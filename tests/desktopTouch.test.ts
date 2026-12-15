import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { acceleration, DesktopGestures, HOLD_MS, Wheel, type DesktopGestureHost } from '../utils/desktopTouch.ts';

let calls: string[];
let time: number;
let timer: { fn: () => void; at: number } | null;
let mode: 'touchpad' | 'direct';
let zoomed: boolean;
let touch: DesktopGestures;

const pass = (ms: number) => {
	time += ms;
	if (timer && timer.at <= time) {
		const { fn } = timer;
		timer = null;
		fn();
	}
};
const p = (x: number, y = 100) => ({ x, y });
const tap = (x: number, y = 100) => {
	touch.start([p(x, y)]);
	pass(60);
	touch.end(0);
};

beforeEach(() => {
	calls = [];
	time = 1000;
	timer = null;
	mode = 'touchpad';
	zoomed = false;
	const host: DesktopGestureHost = {
		mode: () => mode,
		moveBy: (dx, dy) => calls.push(`by ${Math.round(dx)},${Math.round(dy)}`),
		moveTo: at => calls.push(`to ${at.x},${at.y}`),
		press: b => calls.push(`press ${b}`),
		release: b => calls.push(`release ${b}`),
		scroll: n => calls.push(`scroll ${n}`),
		pan: (dx, dy) => {
			if (zoomed) calls.push(`pan ${dx},${dy}`);
			return zoomed;
		},
		zoomStart: () => calls.push('zoom'),
		zoom: (scale, at) => calls.push(`zoom ${scale} at ${at.x}`),
		held: () => calls.push('held'),
		now: () => time,
		setTimeout: (fn, ms) => {
			timer = { fn, at: time + ms };
			return 1;
		},
		clearTimeout: () => {
			timer = null;
		},
	};
	touch = new DesktopGestures(host);
});

describe('touchpad', () => {
	it('clicks where the pointer is', () => {
		tap(50);
		assert.deepEqual(calls, ['press left', 'release left']);
	});
	it('moves the pointer by what the finger moves, after a little slack', () => {
		touch.start([p(100)]);
		touch.move([p(104)]);
		touch.move([p(112)]);
		pass(100);
		touch.move([p(122)]);
		touch.end(0);
		assert.deepEqual(calls, ['by 10,0']);
	});
	it('goes further with a fast finger', () => {
		assert.equal(acceleration(2, 50), 1);
		assert.ok(acceleration(20, 16) > 2);
		assert.equal(acceleration(500, 16), 3);
	});
	it('clicks right with two fingers or a long press', () => {
		touch.start([p(10)]);
		touch.start([p(10), p(60)]);
		pass(50);
		touch.end(1);
		touch.end(0);
		assert.deepEqual(calls, ['press right', 'release right']);
		calls = [];
		touch.start([p(10)]);
		pass(HOLD_MS);
		touch.end(0);
		assert.deepEqual(calls, ['held', 'press right', 'release right']);
	});
	it('drags after a long press', () => {
		touch.start([p(10)]);
		pass(HOLD_MS);
		touch.move([p(12)]);
		touch.move([p(30)]);
		touch.end(0);
		assert.equal(calls[0], 'held');
		assert.equal(calls[1], 'press left');
		assert.match(calls[2]!, /^by /);
		assert.deepEqual(calls.slice(3), ['release left']);
	});
});

describe('direct touch', () => {
	beforeEach(() => {
		mode = 'direct';
	});
	it('clicks under the finger, and twice on the same spot', () => {
		tap(50);
		pass(100);
		tap(58);
		pass(1000);
		tap(58);
		assert.deepEqual(calls, ['to 50,100', 'press left', 'release left', 'press left', 'release left', 'to 58,100', 'press left', 'release left']);
	});
	it('moves the picture, or scrolls when all of it is visible', () => {
		touch.start([p(100)]);
		touch.move([p(100, 120)]);
		touch.move([p(100, 150)]);
		touch.end(0);
		zoomed = true;
		touch.start([p(100)]);
		touch.move([p(100, 120)]);
		touch.move([p(110, 150)]);
		touch.end(0);
		assert.deepEqual(calls, ['scroll -30', 'pan 10,30']);
	});
	it('drags from where it was pressed', () => {
		touch.start([p(100)]);
		pass(HOLD_MS);
		touch.move([p(140)]);
		touch.cancel();
		assert.deepEqual(calls, ['to 100,100', 'held', 'press left', 'to 140,100', 'release left']);
	});
});

describe('two fingers', () => {
	it('scroll', () => {
		touch.start([p(10), p(60)]);
		touch.move([p(10, 85), p(60, 85)]);
		touch.move([p(10, 70), p(60, 70)]);
		pass(20);
		touch.end(1);
		touch.end(0);
		assert.deepEqual(calls, ['scroll 15']);
	});
	it('zoom', () => {
		touch.start([p(100), p(200)]);
		touch.move([p(80), p(220)]);
		touch.move([p(10), p(290)]);
		touch.end(1);
		touch.move([p(50)]);
		touch.end(0);
		assert.deepEqual(calls, ['zoom', 'zoom 2 at 150']);
	});
	it('never leave a button pressed', () => {
		touch.start([p(10)]);
		pass(HOLD_MS);
		touch.move([p(40)]);
		touch.start([p(40), p(90)]);
		touch.end(0);
		assert.equal(calls.filter(c => c === 'press left').length, 1);
		assert.equal(calls.filter(c => c === 'release left').length, 1);
	});
});

describe('the wheel', () => {
	it('turns by steps and keeps the rest', () => {
		const wheel = new Wheel(50);
		assert.equal(wheel.turns(30), 0);
		assert.equal(wheel.turns(30), 1);
		assert.equal(wheel.turns(-20), 0);
		assert.equal(wheel.turns(-130), -3);
	});
});

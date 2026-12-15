import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clampView, fitScale, overflows, showPoint, toDesktop, wantedSize, zoomTo } from '../utils/desktopView.ts';

const area = { width: 1000, height: 600 };

describe('the size of a desktop', () => {
	it('follows the window, with an even width', () => {
		assert.deepEqual(wantedSize({ width: 1401, height: 803.4 }, 'window'), { width: 1400, height: 803 });
	});
	it('is the chosen one', () => {
		assert.deepEqual(wantedSize(area, '1920x1080'), { width: 1920, height: 1080 });
	});
	it('is wide enough to work with on a phone, in the same shape', () => {
		assert.deepEqual(wantedSize({ width: 400, height: 700 }, 'window'), { width: 800, height: 1400 });
		assert.deepEqual(wantedSize({ width: 820, height: 360 }, 'window'), { width: 820, height: 360 });
	});
	it('is unknown for a window without one', () => {
		assert.equal(wantedSize({ width: 0, height: 0 }, 'window'), null);
	});
});

describe('the view', () => {
	it('fits the picture, without blurring it for a pixel', () => {
		assert.equal(fitScale(area, { width: 2000, height: 600 }), 0.5);
		assert.equal(fitScale(area, { width: 500, height: 300 }), 2);
		assert.equal(fitScale({ width: 1001, height: 600 }, { width: 1000, height: 600 }), 1);
		assert.equal(fitScale({ width: 1000, height: 599 }, { width: 1000, height: 600 }), 1);
		assert.equal(fitScale(area, { width: 0, height: 0 }), 1);
	});
	it('is in the middle, or has no empty border', () => {
		assert.deepEqual(clampView(area, { width: 1000, height: 400 }, { scale: 1, x: 50, y: 0 }), { scale: 1, x: 0, y: 100 });
		assert.deepEqual(clampView(area, { width: 1000, height: 600 }, { scale: 2, x: 30, y: -700 }), { scale: 2, x: 0, y: -600 });
	});
	it('zooms around the fingers, between the whole desktop and its details', () => {
		const picture = { width: 1000, height: 600 };
		const at = { x: 500, y: 300 };
		const near = zoomTo(area, picture, { scale: 1, x: 0, y: 0 }, 2, at);
		assert.deepEqual(near, { scale: 2, x: -500, y: -300 });
		assert.deepEqual(toDesktop(picture, near, at), { x: 500, y: 300 });
		assert.equal(zoomTo(area, picture, near, 0.1, at).scale, 1);
		assert.equal(zoomTo(area, picture, near, 100, at).scale, 5);
	});
	it('follows the pointer', () => {
		const picture = { width: 1000, height: 600 };
		const view = { scale: 2, x: 0, y: 0 };
		assert.deepEqual(showPoint(area, picture, view, { x: 100, y: 100 }), view);
		assert.deepEqual(showPoint(area, picture, view, { x: 600, y: 100 }), { scale: 2, x: -240, y: 0 });
		assert.deepEqual(showPoint(area, picture, view, { x: 999, y: 599 }), { scale: 2, x: -1000, y: -600 });
	});
	it('finds the pixel under a point, never outside', () => {
		const picture = { width: 1000, height: 600 };
		assert.deepEqual(toDesktop(picture, { scale: 0.5, x: 100, y: 0 }, { x: 350, y: 10 }), { x: 500, y: 20 });
		assert.deepEqual(toDesktop(picture, { scale: 1, x: 0, y: 0 }, { x: -5, y: 9999 }), { x: 0, y: 599 });
	});
	it('knows whether moving it does something', () => {
		assert.equal(overflows(area, { width: 1000, height: 600 }, { scale: 1, x: 0, y: 0 }), false);
		assert.equal(overflows(area, { width: 1000, height: 600 }, { scale: 1.2, x: 0, y: 0 }), true);
	});
});

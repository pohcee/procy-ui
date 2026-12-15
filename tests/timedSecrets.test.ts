import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTimedSecrets } from '../utils/timedSecrets.ts';

const setup = () => {
	const timers = new Map<number, { fn: () => void; ms: number }>();
	let id = 0;
	let shown: Record<number, string> = {};
	const secrets = createTimedSecrets({
		onChange: (next) => {
			shown = next;
		},
		setTimer: (fn, ms) => {
			timers.set(++id, { fn, ms });
			return id;
		},
		clearTimer: t => timers.delete(t as number),
	});
	return { secrets, timers, shown: () => shown };
};

describe('createTimedSecrets', () => {
	it('hides a secret again after 30 seconds', async () => {
		const { secrets, timers, shown } = setup();
		await secrets.reveal(1, async () => 'pw');
		assert.deepEqual(shown(), { 1: 'pw' });
		const [timer] = timers.values();
		assert.equal(timer!.ms, 30_000);
		timer!.fn();
		assert.deepEqual(shown(), {});
	});
	it('hides one without the others', async () => {
		const { secrets, timers, shown } = setup();
		await secrets.reveal(1, async () => 'a');
		await secrets.reveal(2, async () => 'b');
		secrets.hide(1);
		assert.deepEqual(shown(), { 2: 'b' });
		assert.equal(timers.size, 1);
	});
	it('drops an answer that arrives after everything was cleared', async () => {
		const { secrets, timers, shown } = setup();
		let answer: (v: string) => void = () => {};
		const pending = secrets.reveal(1, () => new Promise((resolve) => {
			answer = resolve;
		}));
		secrets.clear();
		answer('late');
		await pending;
		assert.deepEqual(shown(), {});
		assert.equal(timers.size, 0);
	});
	it('passes a failure on and shows nothing', async () => {
		const { secrets, shown } = setup();
		await assert.rejects(secrets.reveal(1, async () => {
			throw new Error('no');
		}));
		assert.deepEqual(shown(), {});
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { channelClaims, lockClaims, type ChannelLike, type LockManagerLike } from '../utils/sessionClaim.ts';

/** Web Locks for several tabs: exclusive, in order of asking. */
const fakeLocks = (): LockManagerLike => {
	const tail = new Map<string, Promise<unknown>>();
	return {
		request(name, { signal }, callback) {
			const before = tail.get(name) ?? Promise.resolve();
			const aborted = new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(new Error('aborted'))));
			const granted = Promise.race([before, aborted]);
			const mine = granted.then(() => callback());
			tail.set(name, Promise.allSettled([before, mine]));
			return mine;
		},
	};
};

const fakeChannels = () => {
	const all = new Set<ChannelLike>();
	return (): ChannelLike => {
		const channel: ChannelLike = {
			onmessage: null,
			postMessage: m => all.forEach((c) => {
				if (c !== channel) queueMicrotask(() => c.onmessage?.({ data: m }));
			}),
			close: () => all.delete(channel),
		};
		all.add(channel);
		return channel;
	};
};

const suites: [string, () => () => ReturnType<typeof lockClaims>][] = [
	['Web Locks', () => {
		const locks = fakeLocks();
		return () => lockClaims(locks, 20);
	}],
	['BroadcastChannel', () => {
		const open = fakeChannels();
		return () => channelClaims(open, 20);
	}],
];

for (const [name, make] of suites) {
	describe(`claiming a session with ${name}`, () => {
		it('only one tab gets it', async () => {
			const tab = make();
			const a = tab();
			const b = tab();
			assert.equal(await a.claim('s1'), true);
			assert.equal(await a.claim('s1'), true);
			assert.equal(await b.claim('s1'), false);
			assert.equal(await b.claim('s2'), true);
		});

		it('a reloaded tab gets it back once the old page is gone', async () => {
			const tab = make();
			const old = tab();
			await old.claim('s1');
			old.release();
			assert.equal(await tab().claim('s1'), true);
		});
	});
}

describe('a reload', () => {
	it('waits a moment for the old page to let go of its lock', async () => {
		const locks = fakeLocks();
		const old = lockClaims(locks, 100);
		await old.claim('s1');
		setTimeout(() => old.release(), 20);
		assert.equal(await lockClaims(locks, 100).claim('s1'), true);
	});
});

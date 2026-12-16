import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { openRunSocket } from '../utils/runSocket.ts';

class FakeSocket {
	onopen: (() => void) | null = null;
	onmessage: ((event: { data: string }) => void) | null = null;
	onerror: (() => void) | null = null;
	onclose: (() => void) | null = null;
	sent: string[] = [];
	closed = false;
	at = Date.now();
	send(data: string) {
		this.sent.push(data);
	}

	close() {
		this.closed = true;
	}

	/** As browsers report a connection that broke, or never came up. */
	fail() {
		this.onerror?.();
		this.onclose?.();
	}
}

const setup = (mayRetry = async () => true) => {
	const sockets: FakeSocket[] = [];
	const log: string[] = [];
	const close = openRunSocket({
		connect: () => {
			const s = new FakeSocket();
			sockets.push(s);
			return s as unknown as WebSocket;
		},
		payload: 'reboot',
		mayRetry,
		onMessage: data => log.push(data),
		onUnreachable: () => log.push('unreachable'),
		onClose: () => log.push('closed'),
	});
	return { sockets, log, close, last: () => sockets[sockets.length - 1]!, sent: () => sockets.flatMap(s => s.sent) };
};
const advance = async (ms: number) => {
	mock.timers.tick(ms);
	for (let i = 0; i < 5; i++) await new Promise(setImmediate);
};

beforeEach(() => {
	mock.timers.enable({ apis: ['setTimeout', 'Date'] });
	mock.method(Math, 'random', () => 0.5);
});
afterEach(() => {
	mock.timers.reset();
	mock.restoreAll();
});

describe('openRunSocket', () => {
	it('sends the run once and passes the answers on', () => {
		const t = setup();
		t.last().onopen!();
		t.last().onmessage!({ data: 'a' });
		t.last().onclose!();
		assert.deepEqual([t.sent(), t.log], [['reboot'], ['a', 'closed']]);
	});

	it('connects again after about 1 s and 3 s while no connection opens', async () => {
		const t = setup();
		t.last().fail();
		await advance(999);
		assert.equal(t.sockets.length, 1);
		await advance(1);
		assert.equal(t.sockets.length, 2);
		t.last().fail();
		await advance(2999);
		assert.equal(t.sockets.length, 2);
		await advance(1);
		assert.equal(t.sockets.length, 3);
		assert.deepEqual(t.log, []);
		t.last().onopen!();
		assert.deepEqual(t.sent(), ['reboot']);
		t.last().onmessage!({ data: 'a' });
		assert.deepEqual(t.log, ['a']);
	});

	it('gives up after three tries, without having sent anything', async () => {
		const t = setup();
		for (let i = 0; i < 3; i++) {
			t.last().fail();
			await advance(3000);
		}
		await advance(60_000);
		assert.equal(t.sockets.length, 3);
		assert.deepEqual([t.sent(), t.log], [[], ['unreachable']]);
	});

	it('never connects again after a connection opened: the run may go on', async () => {
		for (const tries of [1, 2]) {
			const t = setup();
			if (tries === 2) {
				t.last().fail();
				await advance(1000);
			}
			t.last().onopen!();
			t.last().fail();
			await advance(60_000);
			assert.equal(t.sockets.length, tries);
			assert.deepEqual([t.sent(), t.log], [['reboot'], ['closed']]);
		}
	});

	it('doesn’t send a run twice if a connection given up opens late', async () => {
		const t = setup();
		const first = t.last();
		first.fail();
		assert.ok(first.closed);
		await advance(1000);
		first.onopen!();
		assert.deepEqual(t.sent(), []);
		t.last().onopen!();
		assert.deepEqual(t.sent(), ['reboot']);
	});

	it('doesn’t try again when the server refuses, only when it can’t be asked', async () => {
		const refused = setup(async () => false);
		refused.last().fail();
		await advance(60_000);
		assert.deepEqual([refused.sockets.length, refused.log], [1, ['unreachable']]);
		const away = setup(() => Promise.reject(new Error()));
		away.last().fail();
		await advance(1000);
		assert.equal(away.sockets.length, 2);
	});

	it('doesn’t try again when connecting took long', async () => {
		const t = setup();
		await advance(20_000);
		t.last().fail();
		assert.deepEqual([t.sockets.length, t.log], [1, ['unreachable']]);
	});

	it('is quiet once closed, also during a pause or the question', async () => {
		const t = setup();
		t.last().fail();
		t.close();
		await advance(60_000);
		assert.deepEqual([t.sockets.length, t.log], [1, []]);

		let answer = (_: boolean) => {};
		const u = setup(() => new Promise<boolean>(done => answer = done));
		u.last().fail();
		await advance(1000);
		u.close();
		answer(true);
		await advance(60_000);
		assert.deepEqual([u.sockets.length, u.log], [1, []]);
	});
});

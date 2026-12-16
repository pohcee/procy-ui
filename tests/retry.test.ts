import './support/appImports.ts';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { $fetch } from 'ofetch';
import type { ILoginInput } from '../types.ts';
import { RETRY_WITHIN_MS, retryRead, spreadMs } from '../utils/retry.ts';

const { HttpFactory, HttpMethod } = await import('../repository/factory.ts');
const { default: AuthModule } = await import('../repository/modules/auth.ts');
const { default: AccountModule } = await import('../repository/modules/account.ts');
const { default: OperatorModule } = await import('../repository/modules/operator.ts');
const { default: ClientsModule } = await import('../repository/modules/clients.ts');

type Answer = number | 'offline' | 'broken';

/** A server that gives these answers, then 200. The real ofetch and the real modules are in between. */
const server = (...answers: Answer[]) => {
	const calls: { url: string; method: string; at: number }[] = [];
	const fetch = async (url: string, options: { method: string; signal?: AbortSignal }) => {
		calls.push({ url, method: options.method, at: Date.now() });
		options.signal?.throwIfAborted();
		const answer = answers.shift() ?? 200;
		if (answer === 'offline') throw new TypeError('Failed to fetch');
		if (answer === 'broken') return { status: 200, headers: new Headers(), body: {}, text: () => Promise.reject(new TypeError('network error')) };
		return new Response(JSON.stringify(answer === 200 ? { data: 'ok' } : { errors: [{ title: `Error ${answer}` }] }), {
			status: answer, headers: { 'Content-Type': 'application/json' },
		});
	};
	const fetcher = $fetch.create({}, { fetch: fetch as unknown as typeof globalThis.fetch });
	return { calls, fetcher, api: new HttpFactory(fetcher) };
};

/** Lets time pass until the request has ended. Returns its answer or error, and how long it took. */
const finish = async (request: Promise<unknown>) => {
	const start = Date.now();
	let result: { value?: unknown; error?: { status?: number; data?: unknown; name?: string } } | undefined;
	request.then(value => result = { value }, error => result = { error });
	for (let ms = 0; !result && ms < 60_000; ms += 10) {
		for (let i = 0; i < 5; i++) await new Promise(setImmediate);
		if (!result) mock.timers.tick(10);
	}
	assert.ok(result, 'the request never ended');
	return { ...result, took: Date.now() - start };
};

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => {
	mock.timers.reset();
	mock.restoreAll();
	Reflect.deleteProperty(globalThis, 'document');
});

describe('a GET', () => {
	it('is sent again after a brief failure, with growing pauses', async () => {
		mock.method(Math, 'random', () => 0.5);
		const s = server(503, 'offline', 502);
		const { value } = await finish(s.api.call('GET', '/x'));
		assert.deepEqual(value, { data: 'ok' });
		const at = s.calls.map(c => c.at - s.calls[0]!.at);
		assert.equal(at.length, 4);
		[500, 1500, 3500].forEach((ms, i) => assert.ok(Math.abs(at[i + 1]! - ms) <= 30, `${at}`));
	});

	for (const answer of [408, 500, 502, 503, 504, 'offline', 'broken'] as const) {
		it(`is sent again after ${answer}`, async () => {
			const s = server(answer);
			assert.deepEqual((await finish(s.api.call('GET', '/x'))).value, { data: 'ok' });
			assert.equal(s.calls.length, 2);
		});
	}

	for (const status of [400, 401, 402, 403, 404, 409, 423, 425, 429, 501]) {
		it(`is sent once after ${status}`, async () => {
			const s = server(status);
			assert.equal((await finish(s.api.call('GET', '/x'))).error?.status, status);
			assert.equal(s.calls.length, 1);
		});
	}

	it('stops at an answer that is no brief failure', async () => {
		const s = server(503, 429);
		assert.equal((await finish(s.api.call('GET', '/x'))).error?.status, 429);
		assert.equal(s.calls.length, 2);
	});

	it('fails with the last error after four tries, within 5 s', async () => {
		mock.method(Math, 'random', () => 1);
		const s = server(500, 500, 500, 503);
		const { error, took } = await finish(s.api.call('GET', '/x'));
		assert.equal(error?.status, 503);
		assert.deepEqual(error?.data, { errors: [{ title: 'Error 503' }] });
		assert.equal(s.calls.length, 4);
		assert.ok(took < 5000, `${took}`);
	});

	it('is not sent again when the failure itself took long', async () => {
		let sent = 0;
		const { error, took } = await finish(retryRead(async () => {
			sent++;
			await new Promise(done => setTimeout(done, 6000));
			throw Object.assign(new Error('late'), { status: 504 });
		}));
		assert.equal(error?.status, 504);
		assert.equal(sent, 2);
		assert.ok(took < RETRY_WITHIN_MS + 6000);
	});

	it('can ask for fewer tries', async () => {
		const one = server(503, 503, 503, 503);
		await finish(one.api.call('GET', '/x', undefined, { retry: 1 }));
		assert.equal(one.calls.length, 2);
		const none = server(503, 503);
		await finish(none.api.call('GET', '/x', undefined, { retry: false }));
		assert.equal(none.calls.length, 1);
	});

	it('that is aborted is not sent again, and ends at once', async () => {
		const before = new AbortController();
		before.abort();
		const a = server();
		assert.ok((await finish(a.api.call('GET', '/x', undefined, { signal: before.signal }))).error);
		assert.equal(a.calls.length, 1);

		const during = new AbortController();
		const b = server(503, 503);
		setTimeout(() => during.abort(), 100);
		const { error, took } = await finish(b.api.call('GET', '/x', undefined, { signal: during.signal }));
		assert.ok(error);
		assert.equal(b.calls.length, 1);
		assert.ok(took <= 120, `${took}`);
	});

	it('is not sent again for another session', async () => {
		const page = { cookie: 'orp2_token=one' };
		Object.assign(globalThis, { document: page });
		const s = server(503);
		setTimeout(() => page.cookie = 'orp2_token=two', 100);
		assert.equal((await finish(s.api.call('GET', '/x'))).error?.status, 503);
		assert.equal(s.calls.length, 1);
	});
});

describe('what changes something', () => {
	for (const method of [HttpMethod.POST, HttpMethod.PUT, HttpMethod.DELETE]) {
		it(`is sent once: ${method}`, async () => {
			for (const answer of [503, 'offline', 'broken'] as const) {
				const s = server(answer);
				assert.ok((await finish(s.api.call(method, '/x', { a: 1 }))).error);
				// also when somebody asks for it
				const t = server(answer);
				assert.ok((await finish(t.api.call(method, '/x', { a: 1 }, { retry: 3 }))).error);
				assert.deepEqual([s.calls.length, t.calls.length], [1, 1]);
			}
		});
	}

	const credentials = { username: 'jane', password: 'x', remember_me: '600' } as unknown as ILoginInput;
	for (const answer of [401, 423, 429, 500, 503, 'offline'] as const) {
		it(`signs in once, also when it fails with ${answer}`, async () => {
			const s = server(answer);
			const { error } = await finish(new AuthModule(s.fetcher).login(credentials));
			assert.ok(error);
			assert.deepEqual(s.calls.map(c => c.method), ['GET']);
			assert.match(s.calls[0]!.url, /\/login\?/);
		});
	}

	it('exports an organization once, as each export is in the audit log', async () => {
		const own = server(503);
		await finish(new AccountModule(own.fetcher).exportOrganization());
		const other = server(503);
		await finish(new OperatorModule(other.fetcher).exportOrg('acme'));
		assert.deepEqual([own.calls.length, other.calls.length], [1, 1]);
	});
});

it('the devices’ requests pass the options on', async () => {
	const s = server(503, 503);
	await finish(new ClientsModule(s.fetcher).show('a', { retry: false }));
	assert.equal(s.calls.length, 1);
});

it('spreadMs stays within its part, and differs', () => {
	const many = Array.from({ length: 200 }, () => spreadMs(1000));
	assert.ok(many.every(ms => ms >= 700 && ms <= 1300));
	assert.ok(new Set(many).size > 50);
});

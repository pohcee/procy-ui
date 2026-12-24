import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	backoffMs, DESKTOP_WITHIN_MS, INPUT_FRAME_BYTES, MAX_HELD_INPUT_BYTES, OUTPUT_HIGH_BYTES, PING_EVERY_MS, RemoteSession, RESUME_WINDOW_MS,
	type ReadyInfo, type RemoteSessionOptions, type SessionClock, type SessionState, type SessionStore, type SocketLike,
} from '../utils/remoteSessionProtocol.ts';

const bytes = (s: string) => new TextEncoder().encode(s);
const text = (b: Uint8Array[]) => new TextDecoder().decode(Buffer.concat(b));

class FakeClock implements SessionClock {
	time = 1_000_000;
	private timers: { id: number; at: number; fn: () => void }[] = [];
	private next = 1;
	now = () => this.time;
	setTimeout = (fn: () => void, ms: number) => {
		this.timers.push({ id: this.next, at: this.time + ms, fn });
		return this.next++;
	};

	clearTimeout = (id: unknown) => {
		this.timers = this.timers.filter(t => t.id !== id);
	};

	advance(ms: number) {
		const end = this.time + ms;
		for (;;) {
			const due = this.timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
			if (!due) break;
			this.timers = this.timers.filter(t => t !== due);
			this.time = Math.max(this.time, due.at);
			due.fn();
		}
		this.time = end;
	}

	/** The machine slept: time passes, then whatever is due fires once. */
	sleep(ms: number) {
		this.time += ms;
		this.advance(0);
	}
}

class FakeSocket implements SocketLike {
	binaryType = '';
	readyState = 0;
	bufferedAmount = 0;
	onopen: (() => void) | null = null;
	onmessage: ((event: { data: unknown }) => void) | null = null;
	onclose: (() => void) | null = null;
	onerror: (() => void) | null = null;
	json: Record<string, unknown>[] = [];
	binary: Uint8Array[] = [];
	closed = false;
	url: string;
	constructor(url: string) {
		this.url = url;
	}

	send(data: string | Uint8Array) {
		assert.equal(this.readyState, 1, 'sent on a socket that is not open');
		if (typeof data === 'string') this.json.push(JSON.parse(data));
		else this.binary.push(data.slice());
	}

	close() {
		this.closed = true;
		this.readyState = 3;
	}

	open() {
		this.readyState = 1;
		this.onopen?.();
	}

	message(m: object) {
		this.onmessage?.({ data: JSON.stringify(m) });
	}

	output(data: string | Uint8Array) {
		const b = typeof data === 'string' ? bytes(data) : data;
		this.onmessage?.({ data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
	}

	drop() {
		this.readyState = 3;
		this.onclose?.();
	}

	types() {
		return this.json.map(m => m.type);
	}
}

const memoryStore = (data: Record<string, string> = {}): SessionStore & { data: Record<string, string> } => ({
	data,
	getItem: k => data[k] ?? null,
	setItem: (k, v) => {
		data[k] = v;
	},
	removeItem: (k) => {
		Reflect.deleteProperty(data, k);
	},
});

const setup = (over: Partial<RemoteSessionOptions> = {}) => {
	const clock = new FakeClock();
	const sockets: FakeSocket[] = [];
	const states: SessionState[] = [];
	const infos: ReadyInfo[] = [];
	const added: { ok: boolean; message: string }[] = [];
	const out: Uint8Array[] = [];
	const dones: (() => void)[] = [];
	const store = memoryStore();
	const size = { cols: 80, rows: 24 };
	const auto = { done: true };
	let token = 0;
	const session = new RemoteSession({
		url: () => `ws://test/${++token}`,
		openSocket: (url) => {
			const s = new FakeSocket(url);
			sockets.push(s);
			return s;
		},
		size: () => size,
		storageKey: () => 'k',
		store,
		clock,
		random: () => 0.5, // the middle: exactly 1 s, 2 s, 4 s and so on
		onState: s => states.push(s),
		onReady: i => infos.push(i),
		onKeyAdded: (ok, message) => added.push({ ok, message }),
		onOutput: (b, done) => {
			out.push(b.slice());
			if (auto.done) done();
			else dones.push(done);
		},
		...over,
	});
	const last = () => sockets[sockets.length - 1]!;
	const ready = (m: object = {}) => last().message({
		type: 'ready', session_id: 's1', resume_token: 't1', username: 'ubuntu', credential_id: 3, credential_label: 'Main',
		notice: '', resumed: false, offset: 0, truncated: false, ...m,
	});
	const live = async () => {
		await session.start({ clientId: 'dev' });
		last().open();
		ready();
	};
	return { session, clock, sockets, states, infos, added, out, dones, auto, store, size, last, ready, live, state: () => session.state };
};

describe('opening a session', () => {
	it('sends the device, size and target, then shows each stage', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev', host: '10.0.0.9', port: 2222, credentialId: 7 });
		assert.deepEqual(t.state(), { kind: 'connecting' });
		t.last().open();
		assert.deepEqual(t.last().json[0], {
			type: 'open', client_id: 'dev', kind: 'ssh', cols: 80, rows: 24, credential_id: 7, host: '10.0.0.9', port: 2222,
		});
		t.last().message({ type: 'status', stage: 'signing_in' });
		assert.equal(t.state().kind, 'signing_in');
		t.ready({ notice: 'Signed in with the second credential.' });
		assert.equal(t.state().kind, 'ready');
		assert.equal(t.infos[0]!.username, 'ubuntu');
		assert.deepEqual([t.infos[0]!.sessionId, t.infos[0]!.filesToken], ['s1', '']);
		assert.equal(t.infos[0]!.credentialLabel, 'Main');
		assert.equal(t.infos[0]!.notice, 'Signed in with the second credential.');
		assert.equal(t.last().binaryType, 'arraybuffer');
	});

	it('stores the new token before confirming it', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		let stored = '';
		const send = t.last().send.bind(t.last());
		t.last().send = (d) => {
			if (String(d).includes('token_received')) stored = t.store.data.k ?? '';
			send(d);
		};
		t.ready();
		assert.deepEqual(JSON.parse(stored), { id: 's1', token: 't1' });
	});

	it('never stores a password, and forgets it once sent', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev', username: 'root', password: 'hunter2', save: true });
		t.last().open();
		assert.equal(t.last().json[0]!.password, 'hunter2');
		assert.equal(t.last().json[0]!.save, true);
		t.last().json = [];
		assert.ok(!JSON.stringify(t.session).includes('hunter2'));
		t.ready();
		assert.ok(!JSON.stringify(t.store.data).includes('hunter2'));
	});

	it('keeps the chosen username for a second attempt, so that nobody else is signed in', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev', username: 'root', password: 'hunter2', save: true });
		t.last().open();
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		const open = t.last().json[0]!;
		assert.equal(open.username, 'root');
		assert.ok(!('password' in open) && !('save' in open));
		assert.equal(t.session.username, 'root');
	});

	it('shows why the server refuses the websocket', async () => {
		const t = setup({ onUnreachable: async () => 'The organization is read-only.' });
		await t.session.start({ clientId: 'dev' });
		t.last().drop();
		await Promise.resolve();
		await Promise.resolve();
		assert.deepEqual(t.state(), { kind: 'error', code: 'refused', message: 'The organization is read-only.' });
		t.clock.advance(60_000);
		assert.equal(t.sockets.length, 1);
	});

	it('passes on a refusal with a code of its own (a device that needs an approved access request)', async () => {
		const t = setup({ onUnreachable: async () => ({ code: 'access_request_required' as const, message: 'Needs approval.' }) });
		await t.session.start({ clientId: 'dev' });
		t.last().drop();
		await Promise.resolve();
		await Promise.resolve();
		assert.deepEqual(t.state(), { kind: 'error', code: 'access_request_required', message: 'Needs approval.' });
		t.clock.advance(60_000);
		assert.equal(t.sockets.length, 1);
	});

	it('ignores a refusal that arrives after another start', async () => {
		let answer = (_: string) => {};
		const t = setup({ onUnreachable: () => new Promise((resolve) => {
			answer = resolve;
		}) });
		await t.session.start({ clientId: 'dev' });
		t.last().drop();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		answer('No.');
		await new Promise(resolve => setImmediate(resolve));
		assert.equal(t.state().kind, 'connecting');
	});

	it('keeps showing a changed host key that this user can’t accept', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'host_key_changed', old_fingerprint: 'SHA256:a', new_fingerprint: 'SHA256:b', can_accept: false });
		const socket = t.last();
		socket.message({ type: 'error', code: 'host_key_rejected', message: 'no' });
		assert.equal(t.state().kind, 'host_key');
		assert.ok(socket.closed);
		t.clock.advance(60_000);
		assert.equal(t.sockets.length, 1);
		t.session.disconnect();
		assert.deepEqual(t.state(), { kind: 'ended', reason: 'cancelled', code: null });
	});

	it('asks for a sign-in and sends it', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'auth_required', username: 'ubuntu', can_save: true, reason: 'none_saved' });
		assert.deepEqual(t.state(), { kind: 'auth', username: 'ubuntu', canSave: true, reason: 'none_saved', said: '', notice: '', keyId: null });
		t.session.signIn('ubuntu', 'pw', true);
		assert.deepEqual(t.last().json.at(-1), { type: 'auth', username: 'ubuntu', password: 'pw', save: true });
		assert.equal(t.state().kind, 'signing_in');
		t.last().message({ type: 'auth_required', username: 'ubuntu', can_save: false, reason: 'refused', said: 'Closed today.', notice: '', keyId: null });
		assert.deepEqual(t.state(), { kind: 'auth', username: 'ubuntu', canSave: false, reason: 'refused', said: 'Closed today.', notice: '', keyId: null });
	});

	it('shows prompts (a one-time code) and sends the answers', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'prompt', instruction: 'Two-factor', prompts: [{ text: 'Code: ', echo: true }, { text: 'PIN: ', echo: false }] });
		assert.deepEqual(t.state(), { kind: 'prompt', instruction: 'Two-factor', prompts: [{ text: 'Code: ', echo: true }, { text: 'PIN: ', echo: false }], retry: false });
		t.session.answer(['123', '9']);
		assert.deepEqual(t.last().json.at(-1), { type: 'answers', answers: ['123', '9'] });
		t.last().message({ type: 'prompt', instruction: '', prompts: [{ text: 'Code: ', echo: true }], retry: true });
		const again = t.state();
		assert.ok(again.kind === 'prompt' && again.retry);
	});

	it('signs in with an own SSH key', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev', keyId: 7 });
		t.last().open();
		assert.equal(t.last().json[0]!.key_id, 7);
		t.last().message({ type: 'auth_required', username: '', can_save: false, reason: 'none_saved', key_id: 7 });
		assert.deepEqual(t.state(), { kind: 'auth', username: '', canSave: false, reason: 'none_saved', said: '', notice: '', keyId: 7 });
		t.session.signInWithKey(7, 'jane');
		assert.deepEqual(t.last().json.at(-1), { type: 'auth', key_id: 7, username: 'jane' });
		t.last().message({ type: 'auth_required', username: 'jane', reason: 'refused', notice: 'Your key wasn’t accepted.' });
		const again = t.state();
		assert.ok(again.kind === 'auth' && again.notice === 'Your key wasn’t accepted.' && again.keyId === null);
		t.session.signInWithKey(7, '');
		assert.deepEqual(t.last().json.at(-1), { type: 'auth', key_id: 7 });
		t.last().message({ type: 'ready', session_id: 's', resume_token: 't', username: 'jane', key_id: 7, key_name: 'laptop' });
		assert.equal(t.infos[0]!.keyId, 7);
		assert.equal(t.infos[0]!.keyName, 'laptop');
		assert.equal(t.infos[0]!.credentialId, null);
	});

	it('asks for a key’s passphrase, which is stored nowhere', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		const ask = { type: 'prompt', prompts: [{ text: 'Passphrase for your key “laptop”:', echo: false }], key_id: 7, can_skip: true };
		t.last().message(ask);
		assert.deepEqual(t.state(), { kind: 'passphrase', keyId: 7, label: 'Passphrase for your key “laptop”:', wrong: false, canSkip: true });
		t.session.unlockKey('secret words');
		assert.deepEqual(t.last().json.at(-1), { type: 'answers', answers: ['secret words'] });
		t.last().message({ ...ask, wrong: true, can_skip: undefined });
		const again = t.state();
		assert.ok(again.kind === 'passphrase' && again.wrong && !again.canSkip);
		t.session.unlockKey(null);
		assert.deepEqual(t.last().json.at(-1), { type: 'answers', skip: true });
		t.session.unlockKey('once more');
		assert.equal(t.last().json.length, 3, 'nothing was asked');
		t.last().message({ type: 'ready', session_id: 's', resume_token: 't' });
		assert.doesNotMatch(JSON.stringify(t.store.data), /secret words/);
	});

	it('adds a key to the device of a running session', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		assert.equal(t.session.addKey(7), false);
		t.last().message({ type: 'ready', session_id: 's', resume_token: 't' });
		assert.equal(t.session.addKey(7), true);
		assert.deepEqual(t.last().json.at(-1), { type: 'add_key', key_id: 7 });
		t.last().message({ type: 'key_added', key_id: 7, ok: true, result: 'added', message: 'Your key was added for ubuntu.' });
		assert.deepEqual(t.added, [{ ok: true, message: 'Your key was added for ubuntu.' }]);
		assert.equal(t.state().kind, 'ready');
	});

	it('accepts a changed host key only when allowed', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'host_key_changed', old_fingerprint: 'SHA256:a', new_fingerprint: 'SHA256:b', can_accept: false });
		const sent = t.last().json.length;
		t.session.acceptHostKey();
		assert.equal(t.last().json.length, sent);
		t.last().message({ type: 'host_key_changed', old_fingerprint: 'SHA256:a', new_fingerprint: 'SHA256:b', can_accept: true });
		t.session.acceptHostKey();
		assert.deepEqual(t.last().json.at(-1), { type: 'accept_host_key', fingerprint: 'SHA256:b' });
	});

	it('shows the server’s error and stops', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'error', code: 'device_offline', message: 'web-01 is offline' });
		t.last().drop();
		t.clock.advance(60_000);
		assert.deepEqual(t.state(), { kind: 'error', code: 'device_offline', message: 'web-01 is offline' });
		assert.equal(t.sockets.length, 1);
	});

	it('tries again when the server can’t be reached, then says so', async () => {
		let asked = 0;
		const t = setup({ onUnreachable: () => void asked++ });
		await t.session.start({ clientId: 'dev' });
		t.last().drop();
		assert.equal(t.state().kind, 'connecting');
		t.clock.advance(1000);
		assert.equal(t.sockets.length, 2);
		t.last().drop();
		t.clock.advance(2000);
		t.last().drop();
		t.clock.advance(4000);
		t.last().drop();
		assert.equal(t.sockets.length, 4);
		assert.equal((t.state() as { code: string }).code, 'unreachable');
		assert.equal(asked, 4);
	});

	it('gives up on a connection that never opens', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.clock.advance(15_000);
		assert.ok(t.sockets[0]!.closed);
		t.clock.advance(1000);
		assert.equal(t.sockets.length, 2);
	});

	it('waits as long as the user needs for the sign-in form', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'auth_required', username: '', can_save: false, reason: 'none_saved' });
		t.clock.advance(10 * 60_000);
		assert.equal(t.state().kind, 'auth');
		assert.equal(t.sockets.length, 1);
		// The connection is kept open meanwhile.
		assert.ok(t.last().types().filter(x => x === 'ping').length >= 20);
	});

	it('a drop while signing in is an error, not a second attempt with the same password', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'status', stage: 'signing_in' });
		t.last().drop();
		t.clock.advance(60_000);
		assert.equal((t.state() as { code: string }).code, 'connection_lost');
		assert.equal(t.sockets.length, 1);
	});
});

describe('input and output', () => {
	it('passes output on as bytes, also when a character is split over two frames', async () => {
		const t = setup();
		await t.live();
		const euro = bytes('€');
		t.last().output(euro.slice(0, 1));
		t.last().output(euro.slice(1));
		assert.deepEqual(t.out.map(b => [...b]), [[...euro.slice(0, 1)], [...euro.slice(1)]]);
		assert.equal(text(t.out), '€');
	});

	it('sends a large paste in frames of 32 KiB, intact', async () => {
		const t = setup();
		await t.live();
		const paste = bytes('ä1'.repeat(1_500_000));
		t.session.input(paste);
		const frames = t.last().binary;
		assert.ok(frames.every(f => f.length <= INPUT_FRAME_BYTES));
		assert.equal(frames.length, Math.ceil(paste.length / INPUT_FRAME_BYTES));
		assert.ok(Buffer.concat(frames).equals(Buffer.from(paste)));
	});

	it('ignores input before the session is up and after it ended', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		assert.equal(t.session.input(bytes('x')), false);
		t.last().open();
		t.ready();
		assert.equal(t.session.input(bytes('x')), true);
		t.last().message({ type: 'exit', reason: 'exited', code: 0 });
		assert.equal(t.session.input(bytes('x')), false);
	});

	it('sends the size only when it changed', async () => {
		const t = setup();
		await t.live();
		t.session.resize();
		assert.ok(!t.last().types().includes('resize'));
		t.size.rows = 30;
		t.session.resize();
		t.session.resize();
		assert.deepEqual(t.last().json.filter(m => m.type === 'resize'), [{ type: 'resize', cols: 80, rows: 30 }]);
	});

	it('sends a size that changed while the session was opening', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.size.cols = 120;
		t.ready();
		assert.deepEqual(t.last().json.at(-1), { type: 'resize', cols: 120, rows: 24 });
	});

	it('drops the connection when the screen falls far behind, and continues where it was', async () => {
		const t = setup();
		await t.live();
		t.auto.done = false;
		const chunk = new Uint8Array(1024 * 1024);
		for (let i = 0; i <= OUTPUT_HIGH_BYTES / chunk.length; i++) t.last().output(chunk);
		const got = t.out.length * chunk.length;
		assert.ok(t.sockets[0]!.closed);
		assert.equal(t.state().kind, 'ready');
		// Ctrl+C typed meanwhile isn't lost.
		assert.equal(t.session.input(new Uint8Array([3])), true);
		assert.equal(t.sockets.length, 1);
		t.dones.forEach(done => done());
		assert.equal(t.sockets.length, 2);
		t.last().open();
		assert.equal(t.last().json[0]!.received, got);
		assert.equal(t.last().binary.length, 0);
		t.ready({ resumed: true, offset: got, resume_token: 't2' });
		assert.deepEqual([...t.last().binary[0]!], [3]);
		assert.ok(t.states.every(s => s.kind !== 'reconnecting'));
	});
});

describe('staying connected', () => {
	it('resumes after a drop with the bytes seen so far', async () => {
		const t = setup();
		await t.live();
		t.last().output('hello');
		t.last().drop();
		const s = t.state();
		assert.deepEqual(s, { kind: 'reconnecting', attempt: 1, retryAt: t.clock.now() + 1000 });
		t.clock.advance(1000);
		assert.deepEqual(t.state(), { kind: 'reconnecting', attempt: 1, retryAt: null });
		assert.equal(t.last().url, 'ws://test/2');
		t.last().open();
		assert.deepEqual(t.last().json[0], { type: 'resume', session_id: 's1', token: 't1', received: 5, cols: 80, rows: 24 });
		t.ready({ resumed: true, offset: 5, resume_token: 't2' });
		t.last().output(' world');
		assert.equal(text(t.out), 'hello world');
		assert.deepEqual(JSON.parse(t.store.data.k!), { id: 's1', token: 't2' });
		assert.deepEqual([t.infos[1]!.resumed, t.infos[1]!.replay, t.infos[1]!.gap], [true, false, false]);
	});

	it('shows nothing twice when the server starts earlier than asked', async () => {
		const t = setup();
		await t.live();
		t.last().output('hello');
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.ready({ resumed: true, offset: 2, resume_token: 't2' });
		t.last().output('l');
		t.last().output('lo world');
		assert.equal(text(t.out), 'hello world');
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		assert.equal(t.last().json[0]!.received, 11);
	});

	it('says when output was lost in between, and counts on from there', async () => {
		const t = setup();
		await t.live();
		t.last().output('hello');
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.ready({ resumed: true, offset: 100, truncated: true, resume_token: 't2' });
		assert.equal(t.infos[1]!.gap, true);
		t.last().output('abc');
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		assert.equal(t.last().json[0]!.received, 103);
	});

	it('uses the old token when the connection drops before the new one arrives', async () => {
		const t = setup();
		await t.live();
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.last().drop();
		t.clock.advance(2000);
		t.last().open();
		assert.equal(t.last().json[0]!.token, 't1');
	});

	it('spreads the waits, so that not all browsers come back at once after a restart', async () => {
		assert.equal(backoffMs(1, () => 0), 500);
		assert.equal(backoffMs(1, () => 1), 1500);
		assert.equal(backoffMs(20, () => 1), 22500);
		const many = Array.from({ length: 200 }, () => backoffMs(3));
		assert.ok(many.every(ms => ms >= 2000 && ms <= 6000));
		assert.ok(new Set(many).size > 50);
		// The session waits as long as it says.
		const t = setup({ random: () => 0.25 });
		await t.live();
		t.last().drop();
		assert.deepEqual(t.state(), { kind: 'reconnecting', attempt: 1, retryAt: t.clock.now() + 750 });
		t.clock.advance(749);
		assert.equal(t.sockets.length, 1);
		t.clock.advance(1);
		assert.equal(t.sockets.length, 2);
	});

	it('waits 1 s, then twice as long up to 15 s, for five minutes', async () => {
		const waits = (random: () => number) => [1, 2, 3, 4, 5, 6, 20].map(n => backoffMs(n, random));
		assert.deepEqual(waits(() => 0.5), [1000, 2000, 4000, 8000, 15000, 15000, 15000]);
		const t = setup();
		await t.live();
		const start = t.clock.now();
		t.last().drop();
		while (t.state().kind === 'reconnecting' && t.sockets.length < 100) {
			const n = t.sockets.length;
			while (t.sockets.length === n) t.clock.advance(500);
			t.last().drop();
		}
		assert.deepEqual(t.state(), { kind: 'ended', reason: 'lost', code: null });
		const took = t.clock.now() - start;
		assert.ok(took >= RESUME_WINDOW_MS && took < RESUME_WINDOW_MS + 20_000, String(took));
		assert.equal(t.store.data.k, undefined);
	});

	it('still tries once after the device slept for an hour', async () => {
		const t = setup();
		await t.live();
		t.last().drop();
		t.clock.sleep(3_600_000);
		assert.equal(t.sockets.length, 2);
		t.last().open();
		t.last().message({ type: 'error', code: 'resume_failed', message: '' });
		assert.deepEqual(t.state(), { kind: 'ended', reason: 'expired', code: null });
	});

	it('sends what was typed while the connection was away, once it is back', async () => {
		const t = setup();
		await t.live();
		t.last().drop();
		assert.equal(t.session.input(bytes('ls')), true);
		assert.equal(t.session.input(bytes('\r')), true);
		assert.equal(t.session.input(new Uint8Array(MAX_HELD_INPUT_BYTES)), false);
		t.clock.advance(1000);
		t.last().open();
		assert.equal(t.last().binary.length, 0);
		t.ready({ resumed: true, offset: 0, resume_token: 't2' });
		assert.equal(text(t.last().binary), 'ls\r');
	});

	it('pings every 25 s and treats silence as a drop', async () => {
		const t = setup();
		await t.live();
		t.clock.advance(PING_EVERY_MS);
		assert.equal(t.last().types().at(-1), 'ping');
		t.last().message({ type: 'pong' });
		t.clock.advance(15_000);
		assert.equal(t.state().kind, 'ready');
		t.clock.advance(10_000);
		t.clock.advance(10_000);
		assert.equal(t.state().kind, 'reconnecting');
		assert.ok(t.sockets[0]!.closed);
	});

	it('checks the connection as soon as the page is visible again', async () => {
		const t = setup();
		await t.live();
		t.session.wake();
		assert.equal(t.last().types().at(-1), 'ping');
		t.clock.advance(4000);
		assert.equal(t.state().kind, 'reconnecting');
		t.session.wake();
		assert.equal(t.sockets.length, 2);
	});

	it('holds input while it checks the connection after waking up', async () => {
		const t = setup();
		await t.live();
		t.session.wake();
		assert.equal(t.session.input(bytes('l')), true);
		assert.equal(t.last().binary.length, 0);
		t.last().message({ type: 'pong' });
		assert.equal(text(t.last().binary), 'l');
		t.last().output('l');
		// No answer: it goes out on the next connection.
		t.session.wake();
		t.session.input(bytes('s'));
		t.clock.advance(4000);
		t.session.wake();
		t.last().open();
		t.ready({ resumed: true, offset: 1 });
		assert.equal(text(t.last().binary), 's');
		assert.equal(t.infos.at(-1)!.inputLost, false);
	});

	it('keeps the order when there is too much input to hold', async () => {
		const t = setup();
		await t.live();
		t.session.wake();
		t.session.input(bytes('a'));
		assert.equal(t.session.input(new Uint8Array(MAX_HELD_INPUT_BYTES).fill(98)), true);
		t.session.input(bytes('c'));
		t.last().message({ type: 'pong' });
		const sent = text(t.last().binary);
		assert.equal(sent.length, MAX_HELD_INPUT_BYTES + 2);
		assert.ok(/^ab+c$/.test(sent));
	});

	it('says when input may not have arrived', async () => {
		const t = setup();
		await t.live();
		t.session.input(bytes('ls\r'));
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.ready({ resumed: true, offset: 0 });
		assert.equal(t.infos.at(-1)!.inputLost, true);
		t.session.input(bytes('x'));
		t.last().output('x');
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.ready({ resumed: true, offset: 1 });
		assert.equal(t.infos.at(-1)!.inputLost, false);
	});

	it('waits for a large paste that is still going out', async () => {
		const t = setup();
		await t.live();
		t.last().bufferedAmount = 3_000_000;
		t.clock.advance(PING_EVERY_MS);
		t.last().bufferedAmount = 2_000_000;
		t.clock.advance(10_000);
		t.last().bufferedAmount = 1_000_000;
		t.clock.advance(10_000);
		assert.equal(t.state().kind, 'ready');
		// Nothing moves any more.
		t.clock.advance(15_000);
		assert.equal(t.state().kind, 'reconnecting');
	});

	it('reconnects when asked, without a second attempt at the same time', async () => {
		const t = setup();
		await t.live();
		t.last().drop();
		t.session.retryNow();
		t.session.retryNow();
		t.clock.advance(5000);
		assert.equal(t.sockets.length, 2);
	});

	it('disconnect ends it for good', async () => {
		const t = setup();
		await t.live();
		const socket = t.last();
		t.session.disconnect();
		assert.equal(socket.types().at(-1), 'disconnect');
		assert.deepEqual(t.state(), { kind: 'ended', reason: 'disconnected', code: null });
		assert.equal(t.store.data.k, undefined);
		t.clock.advance(600_000);
		assert.equal(t.sockets.length, 1);
	});

	it('disconnect while the connection is away comes back once to end it', async () => {
		const t = setup();
		await t.live();
		t.last().output('abc');
		t.last().drop();
		t.session.disconnect();
		assert.deepEqual(t.state(), { kind: 'ended', reason: 'disconnected_away', code: null });
		assert.equal(t.store.data.k, undefined);
		assert.equal(t.sockets.length, 2);
		const socket = t.last();
		socket.open();
		assert.equal(socket.json[0]!.type, 'resume');
		assert.equal(socket.json[0]!.token, 't1');
		t.ready({ resumed: true, offset: 3 });
		assert.equal(socket.types().at(-1), 'disconnect');
		socket.message({ type: 'exit', reason: 'disconnected' });
		assert.ok(socket.closed);
		assert.equal(t.state().kind, 'ended');
		assert.equal(t.infos.length, 1);
	});

	it('gives up ending a session in the background', async () => {
		const t = setup();
		await t.live();
		t.last().drop();
		t.session.disconnect();
		t.clock.advance(60_000);
		assert.ok(t.last().closed);
		assert.equal(t.sockets.length, 2);
	});

	it('an exit ends it without reconnecting', async () => {
		const t = setup();
		await t.live();
		t.last().message({ type: 'exit', reason: 'exited', code: 130 });
		t.last().drop();
		t.clock.advance(60_000);
		assert.deepEqual(t.state(), { kind: 'ended', reason: 'exited', code: 130 });
		assert.equal(t.sockets.length, 1);
		assert.equal(t.store.data.k, undefined);
	});
});

describe('after a reload', () => {
	const stored = () => ({ k: JSON.stringify({ id: 's1', token: 't5' }) });

	it('resumes the stored session and replays from the start of the buffer', async () => {
		const t = setup({ store: memoryStore(stored()) });
		await t.session.start({ clientId: 'dev' }, true);
		t.last().open();
		assert.deepEqual(t.last().json[0], { type: 'resume', session_id: 's1', token: 't5', received: 0, cols: 80, rows: 24 });
		t.ready({ resumed: true, offset: 900, truncated: true, resume_token: 't6' });
		assert.deepEqual([t.infos[0]!.replay, t.infos[0]!.gap], [true, false]);
		t.last().output('abc');
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		assert.equal(t.last().json[0]!.received, 903);
	});

	it('marks the output that was printed before', async () => {
		const marks: [string, boolean][] = [];
		const t = setup({
			store: memoryStore(stored()),
			onOutput: (b, done, replay) => {
				marks.push([new TextDecoder().decode(b), replay]);
				done();
			},
		});
		await t.session.start({ clientId: 'dev' }, true);
		t.last().open();
		t.ready({ resumed: true, offset: 10, end: 14 });
		t.last().output('ab');
		t.last().output('cdNEW');
		t.last().output('more');
		assert.deepEqual(marks, [['ab', true], ['cd', true], ['NEW', false], ['more', false]]);
	});

	it('remembers the chosen username for when the session is gone', async () => {
		const store = memoryStore();
		const a = setup({ store });
		await a.session.start({ clientId: 'dev', username: 'root', password: 'hunter2' });
		a.last().open();
		a.ready();
		assert.ok(!JSON.stringify(store.data).includes('hunter2'));
		const b = setup({ store });
		await b.session.start({ clientId: 'dev' }, true);
		b.last().open();
		b.last().message({ type: 'error', code: 'resume_failed', message: '' });
		b.last().open();
		assert.equal(b.last().json[0]!.type, 'open');
		assert.equal(b.last().json[0]!.username, 'root');
	});

	it('opens a new session when the stored one is gone', async () => {
		const t = setup({ store: memoryStore(stored()) });
		await t.session.start({ clientId: 'dev' }, true);
		t.last().open();
		t.last().message({ type: 'error', code: 'resume_failed', message: '' });
		assert.equal(t.state().kind, 'connecting');
		t.last().open();
		assert.equal(t.last().json[0]!.type, 'open');
		t.ready();
		assert.equal(t.infos[0]!.replaced, true);
	});

	it('a duplicated tab opens its own session', async () => {
		const store = memoryStore(stored());
		const claimed: string[] = [];
		const t = setup({
			store,
			claims: {
				claim: async (id) => {
					claimed.push(id);
					return id !== 's1';
				},
				release: () => {},
			},
		});
		await t.session.start({ clientId: 'dev' }, true);
		t.last().open();
		assert.equal(t.last().json[0]!.type, 'open');
		t.ready({ session_id: 's2', resume_token: 'x' });
		assert.deepEqual(claimed, ['s1', 's2']);
		assert.equal(t.infos[0]!.replaced, false);
		assert.deepEqual(JSON.parse(store.data.k!), { id: 's2', token: 'x' });
	});

	it('leaving the page keeps the session for this tab', async () => {
		let released = 0;
		const t = setup({ claims: { claim: async () => true, release: () => released++ } });
		await t.live();
		const socket = t.last();
		t.session.dispose();
		assert.ok(socket.closed);
		assert.ok(!socket.types().includes('disconnect'));
		assert.ok(t.store.data.k);
		assert.equal(released, 1);
		t.clock.advance(60_000);
		assert.equal(t.sockets.length, 1);
	});

	it('works without storage', async () => {
		const broken: SessionStore = {
			getItem: () => {
				throw new Error('denied');
			},
			setItem: () => {
				throw new Error('denied');
			},
			removeItem: () => {
				throw new Error('denied');
			},
		};
		const t = setup({ store: broken });
		await t.session.start({ clientId: 'dev' }, true);
		t.last().open();
		t.ready();
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		assert.equal(t.last().json[0]!.type, 'resume');
	});
});

describe('a remote desktop', () => {
	const options = { width: 1600, height: 900, keyboard: 'de-de-qwertz', timezone: 'Europe/Berlin', quality: 'balanced', sound: false } as const;
	const desktop = () => {
		const chosen: { width: number; height: number; sound: boolean } = { width: 1600, height: 900, sound: false };
		const t = setup({ kind: 'rdp', size: undefined, desktop: () => ({ ...options, ...chosen }) });
		return { ...t, chosen };
	};

	it('is opened with its options, and TLS without NLA only if allowed', async () => {
		const t = desktop();
		await t.session.start({ clientId: 'dev', username: 'admin', password: 'pw', security: 'tls' });
		t.last().open();
		assert.deepEqual(t.last().json[0], {
			type: 'open', client_id: 'dev', kind: 'rdp', desktop: options, username: 'admin', password: 'pw', security: 'tls',
		});
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		assert.ok(!('security' in t.last().json[0]!));
	});

	it('sends input as it is, and never later', async () => {
		const t = desktop();
		await t.live();
		const large = new Uint8Array(INPUT_FRAME_BYTES + 10);
		assert.equal(t.session.input(large), true);
		assert.equal(t.last().binary.length, 1);
		// Waking up doesn't hold it back.
		t.session.wake();
		assert.equal(t.session.input(bytes('5.mouse,1.1,1.1,1.0;')), true);
		assert.equal(t.last().binary.length, 2);
		t.last().drop();
		assert.equal(t.session.input(bytes('3.key,2.97,1.1;')), false);
		t.clock.advance(1000);
		t.last().open();
		t.ready({ resumed: true, offset: 99 });
		assert.equal(t.last().binary.length, 0);
		assert.equal(t.infos.at(-1)!.inputLost, false);
		t.session.resize();
		t.session.redraw();
		assert.deepEqual(t.last().types(), ['resume', 'token_received']);
	});

	it('starts with a new picture after a drop', async () => {
		const t = desktop();
		await t.live();
		t.last().output('old');
		t.last().drop();
		t.clock.advance(1000);
		t.chosen.width = 1200;
		t.last().open();
		assert.deepEqual(t.last().json[0], { type: 'resume', session_id: 's1', token: 't1', received: 3, desktop: { ...options, width: 1200 } });
		t.ready({ resumed: true, offset: 5000, end: 5000, resume_token: 't2' });
		const info = t.infos.at(-1)!;
		assert.deepEqual([info.resumed, info.gap, info.replay], [true, false, false]);
		t.last().output('new');
		assert.equal(text(t.out), 'oldnew');
	});

	it('is found again after a reload', async () => {
		const t = desktop();
		t.store.data.k = JSON.stringify({ id: 's9', token: 't9' });
		await t.session.start({ clientId: 'dev' }, true);
		t.last().open();
		t.ready({ resumed: true, offset: 5000, end: 5000 });
		assert.equal(t.infos[0]!.replay, false);
		t.last().output('new');
		assert.equal(text(t.out), 'new');
	});

	it('gives the machine time to sign in again', async () => {
		const t = desktop();
		await t.live();
		t.last().drop();
		t.clock.advance(1000);
		const socket = t.last();
		socket.open();
		t.clock.advance(DESKTOP_WITHIN_MS - 1000);
		assert.ok(!socket.closed);
		socket.message({ type: 'status', stage: 'connecting' });
		t.clock.advance(DESKTOP_WITHIN_MS - 1000);
		assert.ok(!socket.closed);
		t.clock.advance(1000);
		assert.ok(socket.closed);
		assert.equal(t.state().kind, 'reconnecting');
	});

	it('keeps trying while the device is away, and then says what was wrong', async () => {
		const t = desktop();
		await t.live();
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.last().message({ type: 'error', code: 'device_offline', message: 'It is offline.' });
		assert.deepEqual(t.state(), { kind: 'reconnecting', attempt: 2, retryAt: t.clock.now() + 2000, problem: 'device_offline' });
		for (let i = 0; i < 40 && t.state().kind === 'reconnecting'; i++) {
			t.clock.advance(15_000);
			if (t.last().readyState !== 0) continue;
			t.last().open();
			t.last().message({ type: 'error', code: 'device_offline', message: 'It is offline.' });
		}
		assert.deepEqual(t.state(), { kind: 'error', code: 'device_offline', message: 'It is offline.' });
	});

	it('stops when the machine no longer takes the password', async () => {
		const t = desktop();
		await t.live();
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.last().message({ type: 'error', code: 'sign_in_failed', message: 'Sign in again.' });
		assert.deepEqual(t.state(), { kind: 'error', code: 'sign_in_failed', message: 'Sign in again.' });
		assert.deepEqual(t.store.data, {});
	});

	it('stops when the saved credential may not be used any more', async () => {
		const t = desktop();
		await t.live();
		t.last().drop();
		t.clock.advance(1000);
		t.last().open();
		t.last().message({ type: 'error', code: 'credential_not_found', message: 'It was changed.' });
		assert.deepEqual(t.state(), { kind: 'error', code: 'credential_not_found', message: 'It was changed.' });
		assert.deepEqual(t.store.data, {});
	});

	it('signs in again for changed options', async () => {
		const t = desktop();
		await t.live();
		const before = t.last();
		t.chosen.sound = true;
		t.session.restart();
		assert.ok(before.closed);
		assert.deepEqual(t.state(), { kind: 'reconnecting', attempt: 0, retryAt: null });
		t.last().open();
		assert.equal((t.last().json[0] as { desktop: { sound: boolean } }).desktop.sound, true);
		t.ready({ resumed: true, offset: 1 });
		assert.equal(t.state().kind, 'ready');
	});

	it('is not dropped for a screen that falls behind', async () => {
		const t = desktop();
		t.auto.done = false;
		await t.live();
		t.last().output(new Uint8Array(OUTPUT_HIGH_BYTES + 1));
		assert.equal(t.state().kind, 'ready');
		assert.ok(!t.last().closed);
	});
});

describe('a recorded session', () => {
	it('says whether the session is recorded', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.ready({ recording: 'required' });
		assert.equal(t.infos[0]!.recording, 'required');
	});

	it('says when a desktop has no clipboard, and an older server’s desktop has one', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.ready({ recording: 'required', recorded_only: true, no_clipboard: true });
		assert.equal(t.infos[0]!.noClipboard, true);
		const u = setup();
		await u.session.start({ clientId: 'dev' });
		u.last().open();
		u.ready({ recording: 'required', recorded_only: true });
		assert.equal(u.infos[0]!.noClipboard, false);
	});

	it('reads a missing or unknown recording field as not recorded', async () => {
		const t = setup();
		await t.live();
		assert.equal(t.infos[0]!.recording, '');
		const u = setup();
		await u.session.start({ clientId: 'dev' });
		u.last().open();
		u.ready({ recording: 'sometimes' });
		assert.equal(u.infos[0]!.recording, '');
	});

	it('passes on that recording stopped, and the session goes on', async () => {
		const stopped: string[] = [];
		const t = setup({ onRecording: (state, message) => stopped.push(`${state}: ${message}`) });
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.ready({ recording: 'on' });
		t.last().message({ type: 'recording', state: 'stopped', message: 'Recording stopped: the size limit was reached.' });
		assert.deepEqual(stopped, ['stopped: Recording stopped: the size limit was reached.']);
		assert.equal(t.state().kind, 'ready');
		t.last().message({ type: 'recording', state: 'paused-ish' });
		assert.equal(stopped.length, 1);
	});

	it('ends with recording_failed', async () => {
		const t = setup();
		await t.live();
		t.last().message({ type: 'exit', reason: 'recording_failed' });
		assert.deepEqual(t.state(), { kind: 'ended', reason: 'recording_failed', code: null });
	});

	it('fails with recording_unavailable and the server’s message', async () => {
		const t = setup();
		await t.session.start({ clientId: 'dev' });
		t.last().open();
		t.last().message({ type: 'error', code: 'recording_unavailable', message: 'Recording storage is full.' });
		assert.deepEqual(t.state(), { kind: 'error', code: 'recording_unavailable', message: 'Recording storage is full.' });
	});
});

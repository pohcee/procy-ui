/**
 * One terminal session over `GET /ws/remote-sessions`: opening it, the questions on the way (sign-in, host key,
 * prompts), and staying connected. Plain TypeScript: the socket, the clock, the storage and the check for other tabs
 * are injected, so tests drive every path (tests/remoteSessionProtocol.test.ts). Frames: binary is terminal input and
 * output, text is JSON with a `type`.
 *
 * Rules that matter:
 * - the session id and resume token go to the tab's session storage, nothing else does; a password is sent and dropped;
 * - the new token is stored before it is confirmed (`token_received`), so a drop in between can still use the old one;
 * - `received` counts output bytes, so a resume continues exactly where the screen is.
 */

export type ErrorCode
	= | 'bad_request' | 'device_offline' | 'target_not_allowed' | 'target_unreachable' | 'server_updating'
		| 'sign_in_failed' | 'credential_not_found' | 'credential_wrong_address' | 'too_many_sessions' | 'resume_failed'
		| 'host_key_rejected' | 'internal'
		// This side: the server can't be reached at all, or the connection dropped before the session was up.
		| 'unreachable' | 'connection_lost';

export type EndReason
	= | 'exited' | 'disconnected' | 'idle' | 'access_lost' | 'device_offline' | 'server_stopping' | 'taken_over'
		// This side: the server no longer has the session, five minutes went by without a connection, or the user stopped.
		| 'expired' | 'lost' | 'cancelled';

export type AuthReason = 'none_saved' | 'refused' | 'vault_locked';

export interface PromptField { text: string; echo: boolean }

export type SessionState
	= | { kind: 'idle' }
		| { kind: 'connecting' }
		| { kind: 'signing_in' }
		| { kind: 'auth'; username: string; canSave: boolean; reason: AuthReason }
		| { kind: 'prompt'; instruction: string; prompts: PromptField[] }
		| { kind: 'host_key'; oldFingerprint: string; newFingerprint: string; canAccept: boolean }
		| { kind: 'ready' }
		/** `retryAt` is null while an attempt is under way. */
		| { kind: 'reconnecting'; attempt: number; retryAt: number | null }
		| { kind: 'ended'; reason: EndReason; code: number | null }
		| { kind: 'error'; code: ErrorCode; message: string };

/** What to open. A password stays here only until the `open` frame is sent. */
export interface OpenRequest {
	clientId: string;
	credentialId?: number;
	username?: string;
	password?: string;
	host?: string;
	port?: number;
	save?: boolean;
}

export interface ReadyInfo {
	username: string;
	credentialId: number | null;
	credentialLabel: string;
	notice: string;
	resumed: boolean;
	/** The page was loaded again: the output that follows is a replay of the recent screen. */
	replay: boolean;
	/** Output was lost between what is on the screen and what follows. */
	gap: boolean;
	/** The server no longer had all of the output, so what follows may start in the middle of something. */
	truncated: boolean;
	/** A stored session couldn't be resumed, so this is a new one. */
	replaced: boolean;
}

export interface SocketLike {
	binaryType: string;
	readonly readyState: number;
	onopen: (() => void) | null;
	onmessage: ((event: { data: unknown }) => void) | null;
	onclose: (() => void) | null;
	onerror: (() => void) | null;
	send(data: string | Uint8Array): void;
	close(): void;
}

export interface SessionClock {
	now(): number;
	setTimeout(fn: () => void, ms: number): unknown;
	clearTimeout(id: unknown): void;
}

export interface SessionStore {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

/** Whether this tab is the one that shows a session (see utils/sessionClaim.ts). */
export interface SessionClaims {
	claim(sessionId: string): Promise<boolean>;
	release(): void;
}

export interface RemoteSessionOptions {
	/** The websocket address, asked again for each connection (the access token may have changed). */
	url: () => string;
	openSocket: (url: string) => SocketLike;
	/** The terminal's current size. */
	size: () => { cols: number; rows: number };
	/** Where this tab keeps the session, per device and target. */
	storageKey: () => string;
	store?: SessionStore | null;
	claims?: SessionClaims | null;
	clock?: SessionClock;
	onState: (state: SessionState) => void;
	onReady?: (info: ReadyInfo) => void;
	/** Output as bytes (a character may be split over two calls). Call `done` once it is on the screen. */
	onOutput: (bytes: Uint8Array, done: () => void) => void;
	/** The socket couldn't be opened; the caller can check whether the user is still signed in. */
	onUnreachable?: () => void;
}

/** Large input goes out in frames of this size. */
export const INPUT_FRAME_BYTES = 32 * 1024;
/** Input typed while the connection is away is kept up to this size and sent on return. */
export const MAX_HELD_INPUT_BYTES = 64 * 1024;
export const RESUME_WINDOW_MS = 5 * 60 * 1000;
export const PING_EVERY_MS = 25 * 1000;
const PONG_WITHIN_MS = 10 * 1000;
/** After the phone or laptop wakes up, a dead connection should be noticed quickly. */
const WAKE_PONG_WITHIN_MS = 4 * 1000;
const CONNECT_WITHIN_MS = 15 * 1000;
const OPEN_ATTEMPTS = 4;
/**
 * A websocket can't be told to wait, so when the screen falls this far behind, the connection is dropped and resumed
 * once it has caught up. The server keeps the recent output meanwhile. (xterm.js itself throws data away at 50 MB.)
 */
export const OUTPUT_HIGH_BYTES = 16 * 1024 * 1024;
const OUTPUT_LOW_BYTES = 1024 * 1024;

const OPEN = 1;

/** 1 s, 2 s, 4 s, 8 s, then every 15 s. */
export const backoffMs = (attempt: number): number => Math.min(1000 * 2 ** Math.max(0, attempt - 1), 15000);

const systemClock: SessionClock = {
	now: () => Date.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

type Message = Record<string, unknown> & { type?: unknown };
interface Saved { id: string; token: string }
type Phase = 'none' | 'opening' | 'resuming' | 'live';

export class RemoteSession {
	private readonly o: RemoteSessionOptions;
	private readonly clock: SessionClock;
	private current: SessionState = { kind: 'idle' };
	private request: OpenRequest | null = null;
	private socket: SocketLike | null = null;
	private phase: Phase = 'none';
	/** Raised for each start, so that an answer to an older question (another tab's lock) is ignored. */
	private run = 0;
	private saved: Saved | null = null;
	/** The stored session is from before the page was loaded: there is nothing on the screen yet. */
	private fresh = false;
	private replaced = false;
	private received = 0;
	private skip = 0;
	private pending = 0;
	private paused = false;
	private held: Uint8Array[] = [];
	private heldBytes = 0;
	private sentSize = '';
	private attempt = 0;
	private droppedAt = 0;
	private retryTimer: unknown = null;
	private connectTimer: unknown = null;
	private pingTimer: unknown = null;
	private pongTimer: unknown = null;
	private disposed = false;

	constructor(options: RemoteSessionOptions) {
		this.o = options;
		this.clock = options.clock ?? systemClock;
	}

	get state(): SessionState {
		return this.current;
	}

	/** Whether there is a session that ends or pauses when the page goes away. */
	get live(): boolean {
		return this.current.kind === 'ready' || this.current.kind === 'reconnecting';
	}

	/** Opens a session; with `resume`, first tries the one this tab had before the page was loaded. */
	async start(request: OpenRequest, resume = false): Promise<void> {
		this.reset();
		const run = this.run;
		this.request = request;
		this.setState({ kind: 'connecting' });
		const saved = resume ? this.load() : null;
		if (saved) {
			const mine = this.o.claims ? await this.o.claims.claim(saved.id) : true;
			if (run !== this.run || this.disposed) return;
			if (mine) {
				this.saved = saved;
				this.fresh = true;
				this.connect('resuming');
				return;
			}
			// A duplicated tab: the session belongs to the other one.
		}
		this.forget();
		this.connect('opening');
	}

	/** Ends the session at once. It is never resumed. */
	disconnect(): void {
		const live = this.live;
		if (this.socket?.readyState === OPEN) this.sendJson({ type: 'disconnect' });
		this.finish({ kind: 'ended', reason: live ? 'disconnected' : 'cancelled', code: null });
	}

	/** The page goes away. The session stays on the server for a while and this tab can come back to it. */
	dispose(): void {
		this.run++;
		this.disposed = true;
		this.phase = 'none';
		this.stopTimers();
		this.closeSocket();
		this.o.claims?.release();
	}

	signIn(username: string, password: string, save: boolean): void {
		if (this.current.kind !== 'auth') return;
		this.sendJson({ type: 'auth', username, password, save });
		this.setState({ kind: 'signing_in' });
	}

	answer(answers: string[]): void {
		if (this.current.kind !== 'prompt') return;
		this.sendJson({ type: 'answers', answers });
		this.setState({ kind: 'signing_in' });
	}

	acceptHostKey(): void {
		if (this.current.kind !== 'host_key' || !this.current.canAccept) return;
		this.sendJson({ type: 'accept_host_key', fingerprint: this.current.newFingerprint });
		this.setState({ kind: 'signing_in' });
	}

	/** Sends terminal input. Returns false when it can't be sent or kept for later. */
	input(bytes: Uint8Array): boolean {
		if (!this.live || !bytes.length) return false;
		if (this.phase === 'live' && this.socket?.readyState === OPEN) {
			this.sendInput(bytes);
			return true;
		}
		if (this.heldBytes + bytes.length > MAX_HELD_INPUT_BYTES) return false;
		this.held.push(bytes);
		this.heldBytes += bytes.length;
		return true;
	}

	/** Tells the server the terminal's size, if it changed. */
	resize(): void {
		if (this.phase !== 'live') return;
		const { cols, rows } = this.o.size();
		if (`${cols}x${rows}` === this.sentSize) return;
		this.sentSize = `${cols}x${rows}`;
		this.sendJson({ type: 'resize', cols, rows });
	}

	/**
	 * Makes full-screen programs draw again: they only do so when the size changes. Used when the screen was rebuilt
	 * from output that starts in the middle.
	 */
	redraw(): void {
		if (this.phase !== 'live') return;
		const { cols, rows } = this.o.size();
		this.sendJson({ type: 'resize', cols, rows: Math.max(1, rows - 1) });
		this.sendJson({ type: 'resize', cols, rows });
	}

	/** The network is back, or the tab is visible again: don't wait for the next attempt or ping. */
	wake(): void {
		if (this.current.kind === 'reconnecting') this.retryNow();
		else if (this.phase === 'live' && this.pongTimer === null) this.ping(WAKE_PONG_WITHIN_MS);
	}

	retryNow(): void {
		if (this.current.kind !== 'reconnecting' || this.retryTimer === null) return;
		this.clearTimer('retryTimer');
		this.connect('resuming');
	}

	// ---- Connections ----

	private connect(phase: 'opening' | 'resuming'): void {
		this.closeSocket();
		this.phase = phase;
		if (this.current.kind === 'reconnecting') {
			this.setState({ kind: 'reconnecting', attempt: this.current.attempt, retryAt: null });
		}
		let socket: SocketLike;
		try {
			socket = this.o.openSocket(this.o.url());
		}
		catch {
			this.dropped(false);
			return;
		}
		let opened = false;
		socket.binaryType = 'arraybuffer';
		this.socket = socket;
		const drop = () => {
			if (this.socket === socket) this.dropped(opened);
		};
		this.connectTimer = this.clock.setTimeout(drop, CONNECT_WITHIN_MS);
		socket.onopen = () => {
			if (this.socket !== socket) return;
			opened = true;
			// A resume is answered at once; opening may wait for the user, so its limit ends here.
			if (phase === 'opening') this.clearTimer('connectTimer');
			this.sendFirst(phase);
			this.schedulePing();
		};
		socket.onmessage = (event) => {
			if (this.socket === socket) this.receive(event.data);
		};
		socket.onclose = drop;
		socket.onerror = drop;
	}

	private sendFirst(phase: 'opening' | 'resuming'): void {
		const { cols, rows } = this.o.size();
		this.sentSize = `${cols}x${rows}`;
		if (phase === 'resuming' && this.saved) {
			this.sendJson({
				type: 'resume', session_id: this.saved.id, token: this.saved.token,
				received: this.fresh ? 0 : this.received, cols, rows,
			});
			return;
		}
		const r = this.request!;
		this.sendJson({
			type: 'open', client_id: r.clientId, kind: 'ssh', cols, rows,
			credential_id: r.credentialId,
			username: r.username || undefined,
			password: r.password || undefined,
			host: r.host || undefined,
			port: r.port || undefined,
			save: r.save || undefined,
		});
		// The password has done its job; a later attempt asks for it again.
		if (r.password) this.request = { ...r, username: undefined, password: undefined, save: undefined };
	}

	/** The connection is gone (or never came up) without the server saying why. */
	private dropped(opened: boolean): void {
		const phase = this.phase;
		this.closeSocket();
		this.stopTimers();
		if (this.disposed || phase === 'none') return;
		if (!opened) this.o.onUnreachable?.();

		if (phase === 'opening') {
			const asked = this.current.kind !== 'connecting';
			this.attempt++;
			if (asked || this.attempt >= OPEN_ATTEMPTS) {
				this.finish({ kind: 'error', code: opened || asked ? 'connection_lost' : 'unreachable', message: '' });
				return;
			}
			this.retryTimer = this.clock.setTimeout(() => {
				this.retryTimer = null;
				this.connect('opening');
			}, backoffMs(this.attempt));
			return;
		}

		if (phase === 'live') {
			this.attempt = 0;
			this.droppedAt = this.clock.now();
		}
		else if (this.droppedAt === 0) {
			this.droppedAt = this.clock.now();
		}
		// Checked after an attempt, never before one: a phone that slept for an hour still tries once.
		if (this.attempt > 0 && this.clock.now() - this.droppedAt >= RESUME_WINDOW_MS) {
			this.finish({ kind: 'ended', reason: 'lost', code: null });
			return;
		}
		this.attempt++;
		const wait = backoffMs(this.attempt);
		this.phase = 'resuming';
		this.retryTimer = this.clock.setTimeout(() => {
			this.retryTimer = null;
			this.connect('resuming');
		}, wait);
		this.paused = false;
		this.setState({ kind: 'reconnecting', attempt: this.attempt, retryAt: this.clock.now() + wait });
	}

	// ---- Messages ----

	private receive(data: unknown): void {
		this.clearTimer('pongTimer');
		if (typeof data !== 'string') {
			if (data instanceof ArrayBuffer) this.output(new Uint8Array(data));
			else if (data instanceof Uint8Array) this.output(data);
			return;
		}
		let m: Message;
		try {
			m = JSON.parse(data) as Message;
		}
		catch {
			return;
		}
		switch (m.type) {
			case 'status':
				if (this.phase === 'opening') this.setState({ kind: m.stage === 'signing_in' ? 'signing_in' : 'connecting' });
				break;
			case 'auth_required':
				this.setState({
					kind: 'auth',
					username: str(m.username),
					canSave: m.can_save === true,
					reason: m.reason === 'refused' || m.reason === 'vault_locked' ? m.reason : 'none_saved',
				});
				break;
			case 'prompt':
				this.setState({
					kind: 'prompt',
					instruction: str(m.instruction),
					prompts: (Array.isArray(m.prompts) ? m.prompts as Record<string, unknown>[] : [])
						.map(p => ({ text: str(p?.text), echo: p?.echo === true })),
				});
				break;
			case 'host_key_changed':
				this.setState({
					kind: 'host_key',
					oldFingerprint: str(m.old_fingerprint),
					newFingerprint: str(m.new_fingerprint),
					canAccept: m.can_accept === true,
				});
				break;
			case 'ready':
				this.ready(m);
				break;
			case 'exit':
				this.finish({ kind: 'ended', reason: (str(m.reason) || 'exited') as EndReason, code: num(m.code) });
				break;
			case 'error':
				this.failed((str(m.code) || 'internal') as ErrorCode, str(m.message));
				break;
		}
	}

	private ready(m: Message): void {
		const id = str(m.session_id);
		const token = str(m.resume_token);
		const resumed = m.resumed === true;
		const offset = num(m.offset) ?? 0;
		const replay = resumed && this.fresh;
		let gap = false;
		if (resumed && !this.fresh) {
			gap = offset > this.received;
			// The server may start earlier than asked: what is on the screen already isn't shown twice.
			this.skip = Math.max(0, this.received - offset);
			if (gap) this.received = offset;
		}
		else {
			this.received = offset;
			this.skip = 0;
		}
		// Stored first, confirmed after: until the confirmation arrives the server accepts the old token as well.
		this.save({ id, token });
		this.clearTimer('connectTimer');
		this.phase = 'live';
		this.fresh = false;
		this.attempt = 0;
		this.droppedAt = 0;
		this.sendJson({ type: 'token_received' });
		if (!resumed) void this.o.claims?.claim(id);
		const replaced = this.replaced;
		this.replaced = false;
		this.setState({ kind: 'ready' });
		this.o.onReady?.({
			username: str(m.username),
			credentialId: num(m.credential_id),
			credentialLabel: str(m.credential_label),
			notice: str(m.notice),
			resumed, replay, gap, replaced,
			truncated: resumed && m.truncated === true,
		});
		this.resize();
		const held = this.held;
		this.held = [];
		this.heldBytes = 0;
		held.forEach(bytes => this.sendInput(bytes));
	}

	private failed(code: ErrorCode, message: string): void {
		if (code === 'resume_failed') {
			if (this.fresh) {
				// Just loaded, with nothing on the screen to keep: go straight to a new session.
				this.fresh = false;
				this.replaced = true;
				this.forget();
				this.setState({ kind: 'connecting' });
				this.connect('opening');
				return;
			}
			this.finish({ kind: 'ended', reason: 'expired', code: null });
			return;
		}
		this.finish({ kind: 'error', code, message });
	}

	private output(bytes: Uint8Array): void {
		if (this.phase !== 'live') return;
		if (this.skip > 0) {
			const drop = Math.min(this.skip, bytes.length);
			this.skip -= drop;
			bytes = bytes.subarray(drop);
			if (!bytes.length) return;
		}
		const size = bytes.length;
		const run = this.run;
		this.received += size;
		this.pending += size;
		this.o.onOutput(bytes, () => {
			if (run !== this.run) return;
			this.pending -= size;
			if (this.paused && this.pending <= OUTPUT_LOW_BYTES) {
				this.paused = false;
				this.connect('resuming');
			}
		});
		if (this.pending > OUTPUT_HIGH_BYTES && !this.paused) {
			this.paused = true;
			this.stopTimers();
			this.closeSocket();
			this.phase = 'resuming';
		}
	}

	// ---- Sending ----

	private sendInput(bytes: Uint8Array): void {
		for (let i = 0; i < bytes.length; i += INPUT_FRAME_BYTES) {
			this.socket?.send(bytes.subarray(i, i + INPUT_FRAME_BYTES));
		}
	}

	private sendJson(message: object): void {
		if (this.socket?.readyState === OPEN) this.socket.send(JSON.stringify(message));
	}

	private schedulePing(): void {
		this.clearTimer('pingTimer');
		this.pingTimer = this.clock.setTimeout(() => this.ping(PONG_WITHIN_MS), PING_EVERY_MS);
	}

	private ping(within: number): void {
		this.sendJson({ type: 'ping' });
		this.schedulePing();
		// Only a running session is dropped for silence: before that the server may be waiting for the device.
		if (this.phase !== 'live') return;
		this.clearTimer('pongTimer');
		this.pongTimer = this.clock.setTimeout(() => this.dropped(true), within);
	}

	// ---- State ----

	private setState(state: SessionState): void {
		this.current = state;
		if (!this.disposed) this.o.onState(state);
	}

	private finish(state: SessionState): void {
		this.run++;
		this.phase = 'none';
		this.stopTimers();
		this.closeSocket();
		this.clearHeld();
		this.forget();
		this.o.claims?.release();
		this.setState(state);
	}

	private reset(): void {
		this.run++;
		this.phase = 'none';
		this.stopTimers();
		this.closeSocket();
		this.clearHeld();
		this.saved = null;
		this.fresh = false;
		this.replaced = false;
		this.received = 0;
		this.skip = 0;
		this.pending = 0;
		this.paused = false;
		this.attempt = 0;
		this.droppedAt = 0;
	}

	private clearHeld(): void {
		this.held = [];
		this.heldBytes = 0;
	}

	private closeSocket(): void {
		const socket = this.socket;
		this.socket = null;
		if (!socket) return;
		socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
		try {
			socket.close();
		}
		catch {
			// Already closed.
		}
	}

	private stopTimers(): void {
		this.clearTimer('retryTimer');
		this.clearTimer('connectTimer');
		this.clearTimer('pingTimer');
		this.clearTimer('pongTimer');
	}

	private clearTimer(name: 'retryTimer' | 'connectTimer' | 'pingTimer' | 'pongTimer'): void {
		if (this[name] !== null) this.clock.clearTimeout(this[name]);
		this[name] = null;
	}

	// ---- Storage (this tab only) ----

	private load(): Saved | null {
		try {
			const raw = JSON.parse(this.o.store?.getItem(this.o.storageKey()) ?? 'null') as Partial<Saved> | null;
			return raw && typeof raw.id === 'string' && raw.id && typeof raw.token === 'string' && raw.token
				? { id: raw.id, token: raw.token }
				: null;
		}
		catch {
			return null;
		}
	}

	private save(saved: Saved): void {
		this.saved = saved;
		try {
			this.o.store?.setItem(this.o.storageKey(), JSON.stringify(saved));
		}
		catch {
			// No storage: a reload opens a new session, a dropped connection still resumes.
		}
	}

	private forget(): void {
		this.saved = null;
		try {
			this.o.store?.removeItem(this.o.storageKey());
		}
		catch {
			// No storage.
		}
	}
}

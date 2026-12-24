/**
 * One session over `GET /ws/remote-sessions`, a terminal or a remote desktop: opening it, the questions on the way
 * (sign-in, host key, prompts), and staying connected. Plain TypeScript: the socket, the clock, the storage and the
 * check for other tabs are injected, so tests drive every path (tests/remoteSessionProtocol.test.ts). Frames: binary is
 * input and output, text is JSON with a `type`.
 *
 * Rules that matter:
 * - the session id, resume token and chosen username go to the tab's session storage, nothing else does; a password is
 *   sent and dropped;
 * - the new token is stored before it is confirmed (`token_received`), so a drop in between can still use the old one;
 * - `received` counts output bytes, so a resume continues exactly where the screen is.
 *
 * A desktop's output can't be continued in the middle. Its resume signs in to the machine again, which takes a moment
 * and can fail for a while, and starts with an empty screen. What was clicked or typed while the connection was away is
 * dropped: it was meant for another picture.
 */

import type { SessionKind } from './ownApp.ts';
import { spreadMs } from './retry.ts';

export type ErrorCode
	= | 'bad_request' | 'device_offline' | 'target_not_allowed' | 'target_unreachable' | 'server_updating'
		| 'sign_in_failed' | 'credential_not_found' | 'credential_wrong_address' | 'too_many_sessions' | 'resume_failed'
		| 'host_key_rejected' | 'server_busy' | 'desktop_unavailable' | 'nla_required' | 'internal'
		// The device doesn't accept connections made by the server (its [connections] accept_from_server setting).
		| 'device_refuses'
		// The organization requires recording and it can't start (vault locked, storage full): the message says why.
		| 'recording_unavailable'
		// The device needs an approved access request, and none runs for this user (pohcee/procy#46).
		| 'access_request_required'
		// This side: the server can't be reached at all, the connection dropped before the session was up, or the server
		// refused the websocket itself.
		| 'unreachable' | 'connection_lost' | 'refused';

export type EndReason
	= | 'exited' | 'disconnected' | 'idle' | 'access_lost' | 'device_offline' | 'server_stopping' | 'taken_over'
		| 'desktop_taken' | 'connection_lost'
		// The organization requires recording, and it failed or reached its size limit.
		| 'recording_failed'
		// An administrator ended the organization's terminal sessions that weren't recorded (recording is now required).
		| 'recording_required'
		// The approved access request ended (pohcee/procy#46).
		| 'access_ended'
		// This side: the server no longer has the session, five minutes went by without a connection, or the user stopped
		// (while the connection was away, so the server may not know yet).
		| 'expired' | 'lost' | 'cancelled' | 'disconnected_away';

export type AuthReason = 'none_saved' | 'refused' | 'vault_locked';

export interface PromptField { text: string; echo: boolean }

export type SessionState
	= | { kind: 'idle' }
		| { kind: 'connecting' }
		| { kind: 'signing_in' }
		/** `notice`: why the user's own SSH keys didn't work. `keyId`: one that only lacks a username. */
		| { kind: 'auth'; username: string; canSave: boolean; reason: AuthReason; said: string; notice: string; keyId: number | null }
		/** `retry`: the answers before were refused. */
		| { kind: 'prompt'; instruction: string; prompts: PromptField[]; retry: boolean }
		/** The passphrase of an own SSH key. `wrong`: the one before was. `canSkip`: there are other ways to sign in. */
		| { kind: 'passphrase'; keyId: number; label: string; wrong: boolean; canSkip: boolean }
		| { kind: 'host_key'; oldFingerprint: string; newFingerprint: string; canAccept: boolean }
		| { kind: 'ready' }
		/** `retryAt` is null while an attempt is under way. `problem`: what the server said about the last one. */
		| { kind: 'reconnecting'; attempt: number; retryAt: number | null; problem?: ErrorCode }
		| { kind: 'ended'; reason: EndReason; code: number | null }
		| { kind: 'error'; code: ErrorCode; message: string };

/** What to open. A password stays here only until the `open` frame is sent. */
export interface OpenRequest {
	clientId: string;
	credentialId?: number;
	/** Sign in with this own SSH key only. */
	keyId?: number;
	username?: string;
	password?: string;
	host?: string;
	port?: number;
	save?: boolean;
	/** Desktops: 'tls' allows a machine without NLA for a sign-in that is typed. */
	security?: 'tls';
}

/** How a desktop is shown. Sent with each connection to it, so a resume can change it. */
export interface DesktopOptions {
	width: number;
	height: number;
	keyboard: string;
	timezone: string;
	quality: 'low' | 'balanced' | 'best';
	sound: boolean;
}

/** Whether the server records the session's output: '' when it doesn't (or is a server without recordings). */
export type RecordingMode = '' | 'on' | 'required';

export interface ReadyInfo {
	sessionId: string;
	/** For the files of the device, '' if the server has none. Each connection gets a new one. */
	filesToken: string;
	username: string;
	credentialId: number | null;
	credentialLabel: string;
	/** The own SSH key that signed in. */
	keyId: number | null;
	keyName: string;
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
	/** The connection dropped right after something was typed, which may not have arrived. */
	inputLost: boolean;
	/** The server records this session's output ('on': when it can, 'required': or no session). */
	recording: RecordingMode;
	/**
	 * The terminal runs on an approval of a recorded terminal only: always recorded, no files, no adding of keys, and it
	 * ends with the approval.
	 */
	recordedOnly: boolean;
	/** A desktop that copies and pastes nothing, either way: the server drops it (an approval of recorded sessions). */
	noClipboard: boolean;
}

export interface SocketLike {
	binaryType: string;
	readonly readyState: number;
	readonly bufferedAmount?: number;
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
	/** A terminal (the default) or a desktop. */
	kind?: SessionKind;
	/** The terminal's current size. */
	size?: () => { cols: number; rows: number };
	desktop?: () => DesktopOptions;
	/** Where this tab keeps the session, per device and target. */
	storageKey: () => string;
	store?: SessionStore | null;
	claims?: SessionClaims | null;
	clock?: SessionClock;
	/** For the pauses before a reconnection, as Math.random. */
	random?: () => number;
	onState: (state: SessionState) => void;
	onReady?: (info: ReadyInfo) => void;
	/** The answer to addKey. `message` is for the user. */
	onKeyAdded?: (ok: boolean, message: string) => void;
	/** Recording stopped in the middle of the session (`on` mode), which goes on unrecorded. `message` is for the user. */
	onRecording?: (state: 'stopped', message: string) => void;
	/**
	 * Output as bytes (a character may be split over two calls). Call `done` once it is on the screen. `replay`: it was
	 * printed before the page was loaded.
	 */
	onOutput: (bytes: Uint8Array, done: () => void, replay: boolean) => void;
	/**
	 * The socket couldn't be opened, and a browser doesn't say why. The caller can ask the server: a text means that it
	 * refuses, so trying again is pointless. A code with it says why, when the page has words of its own for that.
	 */
	onUnreachable?: () => Promise<string | { code: ErrorCode; message: string } | null> | undefined;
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
/** For ending a session whose connection is away. */
const END_WITHIN_MS = 20 * 1000;
const OPEN_ATTEMPTS = 4;
/** Signing in to a desktop again, from the last word of the server on. */
export const DESKTOP_WITHIN_MS = 60 * 1000;
/** After these the server no longer has the session. Others, such as an offline device, may pass. */
const ENDS_DESKTOP = new Set<ErrorCode>(['sign_in_failed', 'host_key_rejected', 'bad_request', 'too_many_sessions', 'credential_not_found', 'device_refuses']);
/**
 * A websocket can't be told to wait, so when the screen falls this far behind, the connection is dropped and resumed
 * once it has caught up. The server keeps the recent output meanwhile. (xterm.js itself throws data away at 50 MB.)
 */
export const OUTPUT_HIGH_BYTES = 16 * 1024 * 1024;
const OUTPUT_LOW_BYTES = 1024 * 1024;

const OPEN = 1;

/** About 1 s, 2 s, 4 s, 8 s, then every 15 s, each up to half of it shorter or longer. */
export const backoffMs = (attempt: number, random?: () => number): number =>
	spreadMs(Math.min(1000 * 2 ** Math.max(0, attempt - 1), 15000), 0.5, random);

const systemClock: SessionClock = {
	now: () => Date.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

type Message = Record<string, unknown> & { type?: unknown };
/** `username`: the one the user chose, for when the session turns out to be gone. */
interface Saved { id: string; token: string; username?: string }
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
	/** Where the output printed before the page was loaded ends. */
	private replayEnd = 0;
	private paused = false;
	private held: Uint8Array[] = [];
	private heldBytes = 0;
	/** Woken up, and the server hasn't answered yet: what is sent now could be lost. */
	private checking = false;
	/** Input went out, and nothing has come back since. */
	private unanswered = false;
	private inputLost = false;
	private sentSize = '';
	private attempt = 0;
	private droppedAt = 0;
	/** Why the server couldn't bring a desktop back at the last attempt. */
	private problem: { code: ErrorCode; message: string } | null = null;
	private readonly rdp: boolean;
	private retryTimer: unknown = null;
	private connectTimer: unknown = null;
	private pingTimer: unknown = null;
	private pongTimer: unknown = null;
	private disposed = false;

	constructor(options: RemoteSessionOptions) {
		this.o = options;
		this.clock = options.clock ?? systemClock;
		this.rdp = options.kind === 'rdp';
	}

	get state(): SessionState {
		return this.current;
	}

	/** Whether there is a session that ends or pauses when the page goes away. */
	get live(): boolean {
		return this.current.kind === 'ready' || this.current.kind === 'reconnecting';
	}

	/** The username the user chose for this session, or ''. Who opens the next one in its place has to ask for the same. */
	get username(): string {
		return this.request?.username ?? '';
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
				if (saved.username && !request.username) this.request = { ...request, username: saved.username };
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
		const away = live && this.phase !== 'live' ? this.saved : null;
		if (this.socket?.readyState === OPEN) this.sendJson({ type: 'disconnect' });
		const received = this.received;
		this.finish({ kind: 'ended', reason: away ? 'disconnected_away' : live ? 'disconnected' : 'cancelled', code: null });
		if (away) this.endElsewhere(away, received);
	}

	/** Comes back to a session once, only to end it. If that fails, the server ends it after the resume time. */
	private endElsewhere(saved: Saved, received: number): void {
		let socket: SocketLike;
		try {
			socket = this.o.openSocket(this.o.url());
		}
		catch {
			return;
		}
		const close = () => {
			this.clock.clearTimeout(timer);
			socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
			try {
				socket.close();
			}
			catch {
				// Already closed.
			}
		};
		const timer = this.clock.setTimeout(close, END_WITHIN_MS);
		socket.binaryType = 'arraybuffer';
		socket.onclose = socket.onerror = close;
		socket.onopen = () => socket.send(JSON.stringify({
			type: 'resume', session_id: saved.id, token: saved.token, received, ...this.view(),
		}));
		socket.onmessage = ({ data }) => {
			if (typeof data !== 'string') return;
			if (data.includes('"type":"ready"')) socket.send(JSON.stringify({ type: 'disconnect' }));
			else if (/"type":"(exit|error)"/.test(data)) close();
		};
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

	/** Signs in with one of the user's own SSH keys. Without a username the server chooses it. */
	signInWithKey(keyId: number, username: string): void {
		if (this.current.kind !== 'auth') return;
		this.sendJson({ type: 'auth', key_id: keyId, username: username || undefined });
		this.setState({ kind: 'signing_in' });
	}

	/** Answers the question for a passphrase; null goes on without the key. */
	unlockKey(passphrase: string | null): void {
		if (this.current.kind !== 'passphrase') return;
		this.sendJson(passphrase === null ? { type: 'answers', skip: true } : { type: 'answers', answers: [passphrase] });
		this.setState({ kind: 'signing_in' });
	}

	/** Puts the public half of an own SSH key on the device, for the account of this session. False when not connected. */
	addKey(keyId: number): boolean {
		if (this.phase !== 'live' || this.socket?.readyState !== OPEN) return false;
		this.sendJson({ type: 'add_key', key_id: keyId });
		return true;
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

	/** Sends input. Returns false when it can't be sent or kept for later. */
	input(bytes: Uint8Array): boolean {
		if (!this.live || !bytes.length) return false;
		const open = this.phase === 'live' && this.socket?.readyState === OPEN;
		if (this.rdp) {
			// As it is: each frame holds whole instructions.
			if (open) this.socket!.send(bytes);
			return open;
		}
		const fits = this.heldBytes + bytes.length <= MAX_HELD_INPUT_BYTES;
		if (open && (!this.checking || !fits)) {
			this.sendHeld();
			this.sendInput(bytes);
			return true;
		}
		if (!fits) return false;
		this.held.push(bytes);
		this.heldBytes += bytes.length;
		return true;
	}

	/** Tells the server the terminal's size, if it changed. */
	resize(): void {
		if (this.phase !== 'live' || this.rdp) return;
		const { cols, rows } = this.size();
		if (`${cols}x${rows}` === this.sentSize) return;
		this.sentSize = `${cols}x${rows}`;
		this.sendJson({ type: 'resize', cols, rows });
	}

	/**
	 * Makes full-screen programs draw again: they only do so when the size changes. Used when the screen was rebuilt
	 * from output that starts in the middle.
	 */
	redraw(): void {
		if (this.phase !== 'live' || this.rdp) return;
		const { cols, rows } = this.size();
		this.sendJson({ type: 'resize', cols, rows: Math.max(1, rows - 1) });
		this.sendJson({ type: 'resize', cols, rows });
	}

	/** The network is back, or the tab is visible again: don't wait for the next attempt or ping. */
	wake(): void {
		if (this.current.kind === 'reconnecting') this.retryNow();
		else if (this.phase === 'live' && !this.checking) {
			this.checking = true;
			this.ping(WAKE_PONG_WITHIN_MS);
		}
	}

	/** Desktops: signs in again with the options as they are now. Most of them can't change during a connection. */
	restart(): void {
		if (!this.rdp || this.phase !== 'live') return;
		this.stopTimers();
		this.closeSocket();
		this.attempt = 0;
		this.droppedAt = this.clock.now();
		this.setState({ kind: 'reconnecting', attempt: 0, retryAt: null });
		this.connect('resuming');
	}

	private size(): { cols: number; rows: number } {
		return this.o.size?.() ?? { cols: 80, rows: 24 };
	}

	/** What the first frame says about the view. */
	private view(): object {
		return this.rdp ? { desktop: this.o.desktop?.() } : this.size();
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
			this.setState({ ...this.current, retryAt: null });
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
			else if (this.rdp) this.awaitDesktop();
			this.sendFirst(phase);
			this.schedulePing();
		};
		socket.onmessage = (event) => {
			if (this.socket === socket) this.receive(event.data);
		};
		socket.onclose = drop;
		socket.onerror = drop;
	}

	private awaitDesktop(): void {
		this.clearTimer('connectTimer');
		this.connectTimer = this.clock.setTimeout(() => this.dropped(true), DESKTOP_WITHIN_MS);
	}

	private sendFirst(phase: 'opening' | 'resuming'): void {
		const { cols, rows } = this.size();
		this.sentSize = `${cols}x${rows}`;
		if (phase === 'resuming' && this.saved) {
			this.sendJson({
				type: 'resume', session_id: this.saved.id, token: this.saved.token,
				received: this.fresh ? 0 : this.received, ...this.view(),
			});
			return;
		}
		const r = this.request!;
		this.sendJson({
			type: 'open', client_id: r.clientId, kind: this.rdp ? 'rdp' : 'ssh', ...this.view(),
			credential_id: r.credentialId,
			key_id: r.keyId,
			username: r.username || undefined,
			password: r.password || undefined,
			host: r.host || undefined,
			port: r.port || undefined,
			save: r.save || undefined,
			security: r.security,
		});
		// The password has done its job; a later attempt asks for it again. The username stays: without it the server would
		// sign in with a saved credential, as somebody else.
		if (r.password) this.request = { ...r, password: undefined, save: undefined };
	}

	/** The connection is gone (or never came up) without the server saying why. */
	private dropped(opened: boolean): void {
		const phase = this.phase;
		if (phase === 'live') this.inputLost ||= this.unanswered;
		this.closeSocket();
		this.stopTimers();
		if (this.disposed || phase === 'none') return;
		if (!opened) this.askWhy();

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
			}, backoffMs(this.attempt, this.o.random));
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
			this.finish(this.problem ? { kind: 'error', ...this.problem } : { kind: 'ended', reason: 'lost', code: null });
			return;
		}
		this.attempt++;
		const wait = backoffMs(this.attempt, this.o.random);
		this.phase = 'resuming';
		this.retryTimer = this.clock.setTimeout(() => {
			this.retryTimer = null;
			this.connect('resuming');
		}, wait);
		this.paused = false;
		this.setState({
			kind: 'reconnecting', attempt: this.attempt, retryAt: this.clock.now() + wait, ...(this.problem ? { problem: this.problem.code } : {}),
		});
	}

	private askWhy(): void {
		const run = this.run;
		this.o.onUnreachable?.()?.then((answer) => {
			if (answer && run === this.run && !this.disposed && this.phase !== 'live') {
				this.finish({ kind: 'error', ...(typeof answer === 'string' ? { code: 'refused', message: answer } : answer) });
			}
		}, () => {});
	}

	// ---- Messages ----

	private receive(data: unknown): void {
		this.clearTimer('pongTimer');
		this.unanswered = false;
		if (this.checking) {
			this.checking = false;
			if (this.phase === 'live') this.sendHeld();
		}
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
				else if (this.phase === 'resuming' && this.rdp) this.awaitDesktop();
				break;
			case 'auth_required':
				this.setState({
					kind: 'auth',
					username: str(m.username),
					canSave: m.can_save === true,
					reason: m.reason === 'refused' || m.reason === 'vault_locked' ? m.reason : 'none_saved',
					said: str(m.said),
					notice: str(m.notice),
					keyId: num(m.key_id),
				});
				break;
			case 'prompt': {
				const keyId = num(m.key_id);
				if (keyId !== null) {
					const first = Array.isArray(m.prompts) ? m.prompts[0] as Record<string, unknown> | undefined : undefined;
					this.setState({
						kind: 'passphrase', keyId, label: str(first?.text), wrong: m.wrong === true, canSkip: m.can_skip === true,
					});
					break;
				}
				this.setState({
					kind: 'prompt',
					instruction: str(m.instruction),
					prompts: (Array.isArray(m.prompts) ? m.prompts as Record<string, unknown>[] : [])
						.map(p => ({ text: str(p?.text), echo: p?.echo === true })),
					retry: m.retry === true,
				});
				break;
			}
			case 'key_added':
				this.o.onKeyAdded?.(m.ok === true, str(m.message));
				break;
			case 'recording':
				if (m.state === 'stopped') this.o.onRecording?.('stopped', str(m.message));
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
		const replay = resumed && this.fresh && !this.rdp;
		let gap = false;
		if (resumed && !this.fresh && !this.rdp) {
			gap = offset > this.received;
			// The server may start earlier than asked: what is on the screen already isn't shown twice.
			this.skip = Math.max(0, this.received - offset);
			if (gap) this.received = offset;
		}
		else {
			this.received = offset;
			this.skip = 0;
		}
		this.replayEnd = replay ? num(m.end) ?? 0 : 0;
		// Stored first, confirmed after: until the confirmation arrives the server accepts the old token as well.
		this.save({ id, token, username: this.username || undefined });
		this.clearTimer('connectTimer');
		this.phase = 'live';
		this.fresh = false;
		this.attempt = 0;
		this.droppedAt = 0;
		this.problem = null;
		this.sendJson({ type: 'token_received' });
		if (!resumed) void this.o.claims?.claim(id);
		const replaced = this.replaced;
		this.replaced = false;
		const inputLost = this.inputLost;
		this.inputLost = false;
		this.setState({ kind: 'ready' });
		this.o.onReady?.({
			sessionId: id,
			filesToken: str(m.files_token),
			username: str(m.username),
			credentialId: num(m.credential_id),
			credentialLabel: str(m.credential_label),
			keyId: num(m.key_id),
			keyName: str(m.key_name),
			notice: str(m.notice),
			resumed, replay, gap, replaced, inputLost,
			truncated: resumed && m.truncated === true,
			recording: m.recording === 'on' || m.recording === 'required' ? m.recording : '',
			recordedOnly: m.recorded_only === true,
			noClipboard: m.no_clipboard === true,
		});
		this.resize();
		this.sendHeld();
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
		if (this.rdp && this.phase === 'resuming' && !this.fresh && !ENDS_DESKTOP.has(code)) {
			// The session is still there, only its machine isn't.
			this.problem = { code, message };
			this.dropped(true);
			return;
		}
		if (code === 'host_key_rejected' && this.current.kind === 'host_key' && !this.current.canAccept) {
			// Follows at once when this user may not accept the key: the question already says so, with both fingerprints.
			this.phase = 'none';
			this.stopTimers();
			this.closeSocket();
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
		const old = this.replayEnd - this.received;
		if (old > 0 && old < bytes.length) {
			this.print(bytes.subarray(0, old), true);
			bytes = bytes.subarray(old);
		}
		this.print(bytes, old >= bytes.length && old > 0);
		// A desktop waits by itself: guacd sends no more pictures than the browser confirms.
		if (this.pending > OUTPUT_HIGH_BYTES && !this.paused && !this.rdp) {
			this.paused = true;
			this.stopTimers();
			this.closeSocket();
			this.phase = 'resuming';
		}
	}

	private print(bytes: Uint8Array, replay: boolean): void {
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
		}, replay);
	}

	// ---- Sending ----

	private sendHeld(): void {
		const held = this.held;
		this.clearHeld();
		held.forEach(bytes => this.sendInput(bytes));
	}

	private sendInput(bytes: Uint8Array): void {
		this.unanswered = true;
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
		this.awaitPong(within);
	}

	private awaitPong(within: number): void {
		this.clearTimer('pongTimer');
		const before = this.socket?.bufferedAmount ?? 0;
		this.pongTimer = this.clock.setTimeout(() => {
			this.pongTimer = null;
			// The ping waits behind a large paste: as long as that moves, the connection works.
			if ((this.socket?.bufferedAmount ?? 0) < before) this.awaitPong(PONG_WITHIN_MS);
			else this.dropped(true);
		}, within);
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
		this.inputLost = false;
		this.replayEnd = 0;
		this.replaced = false;
		this.received = 0;
		this.skip = 0;
		this.pending = 0;
		this.paused = false;
		this.attempt = 0;
		this.droppedAt = 0;
		this.problem = null;
	}

	private clearHeld(): void {
		this.held = [];
		this.heldBytes = 0;
	}

	private closeSocket(): void {
		const socket = this.socket;
		this.socket = null;
		this.checking = false;
		this.unanswered = false;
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
				? { id: raw.id, token: raw.token, username: str(raw.username) || undefined }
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

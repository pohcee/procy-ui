/**
 * Which tab shows a session. Browsers copy session storage when a tab is duplicated, so the copy would take over the
 * original's session. A tab therefore holds a Web Lock named after the session while it shows it. Pages on plain http
 * have no Web Locks: there the tabs ask each other over a BroadcastChannel.
 */
import type { SessionClaims } from './remoteSessionProtocol.ts';

export interface LockManagerLike {
	request(name: string, options: { signal?: AbortSignal }, callback: () => Promise<void>): Promise<unknown>;
}

export interface ChannelLike {
	onmessage: ((event: { data: unknown }) => void) | null;
	postMessage(message: unknown): void;
	close(): void;
}

/** A reloaded page's old document may hold the lock for a moment longer; another tab holds it for good. */
const LOCK_WAIT_MS = 700;
const ANSWER_WAIT_MS = 250;

const lockName = (id: string) => `procy-session-${id}`;

export const lockClaims = (locks: LockManagerLike, waitMs = LOCK_WAIT_MS): SessionClaims => {
	let free: (() => void) | null = null;
	let heldId = '';
	let waiting: AbortController | null = null;
	const release = () => {
		waiting?.abort();
		waiting = null;
		free?.();
		free = null;
		heldId = '';
	};
	return {
		claim(id) {
			if (heldId === id) return Promise.resolve(true);
			release();
			return new Promise<boolean>((resolve) => {
				const abort = waiting = new AbortController();
				const timer = setTimeout(() => abort.abort(), waitMs);
				locks.request(lockName(id), { signal: abort.signal }, () => new Promise<void>((done) => {
					clearTimeout(timer);
					waiting = null;
					free = done;
					heldId = id;
					resolve(true);
				})).catch(() => {
					clearTimeout(timer);
					resolve(!abort.signal.aborted);
				});
			});
		},
		release,
	};
};

export const channelClaims = (open: () => ChannelLike, waitMs = ANSWER_WAIT_MS): SessionClaims => {
	let channel: ChannelLike | null = null;
	let heldId = '';
	const asking = new Map<string, () => void>();
	const me = Math.random().toString(36).slice(2);
	const listen = (): ChannelLike => {
		if (channel) return channel;
		channel = open();
		channel.onmessage = ({ data }) => {
			const m = data as { ask?: string; held?: string; from?: string; to?: string };
			if (m.ask && m.ask === heldId && m.from !== me) channel?.postMessage({ held: m.ask, to: m.from });
			if (m.held && m.to === me) asking.get(m.held)?.();
		};
		return channel;
	};
	return {
		claim(id) {
			if (heldId === id) return Promise.resolve(true);
			heldId = '';
			return new Promise<boolean>((resolve) => {
				const timer = setTimeout(() => {
					asking.delete(id);
					heldId = id;
					resolve(true);
				}, waitMs);
				asking.set(id, () => {
					clearTimeout(timer);
					asking.delete(id);
					resolve(false);
				});
				listen().postMessage({ ask: id, from: me });
			});
		},
		release() {
			heldId = '';
			channel?.close();
			channel = null;
		},
	};
};

/** The check this browser supports, or null (then a duplicated tab takes the session over). */
export const browserClaims = (): SessionClaims | null => {
	if (navigator.locks) return lockClaims(navigator.locks as unknown as LockManagerLike);
	if (typeof BroadcastChannel !== 'undefined') {
		return channelClaims(() => new BroadcastChannel('procy-sessions') as unknown as ChannelLike);
	}
	return null;
};

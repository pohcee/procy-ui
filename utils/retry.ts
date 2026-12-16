/**
 * Trying again after a brief failure, such as a server that restarts. Only for what may be repeated: reading. Something
 * that changes the server, or runs on a device, may have taken effect although its answer got lost.
 */

/** The server or the proxy before it is away for a moment. Not 429 and 423: asking again makes a ban longer. */
const BRIEF = new Set([408, 500, 502, 503, 504]);

/** Before the second, third and fourth try. Short: somebody is waiting. */
const READ_PAUSES_MS = [500, 1000, 2000];
/** No other try later than this after the first. A request can hang for a long time before it fails. */
export const RETRY_WITHIN_MS = 10_000;

/** `ms`, up to `part` of it shorter or longer, so that the browsers cut off by a restart don't all come back at once. */
export const spreadMs = (ms: number, part = 0.3, random: () => number = Math.random): number =>
	Math.round(ms * (1 - part + 2 * part * random()));

/** Whether a failed request may work in a moment: the server had a brief problem, or no (whole) answer arrived. */
export const isBriefFailure = (e: unknown): boolean => {
	const { name, status, response } = (e ?? {}) as { name?: string; status?: number; response?: { status?: number } };
	const code = response?.status ?? status;
	// fetch throws a TypeError if the connection breaks; ofetch makes a FetchError of most of them.
	return code ? BRIEF.has(code) : name === 'FetchError' || name === 'TypeError';
};

const pause = (ms: number, signal?: AbortSignal | null) => new Promise<void>((done) => {
	const timer = setTimeout(end, ms);
	function end() {
		clearTimeout(timer);
		signal?.removeEventListener('abort', end);
		done();
	}
	signal?.addEventListener('abort', end);
});

export interface RetryOptions {
	/** How many more tries at most. */
	retries?: number;
	signal?: AbortSignal | null;
	/** Asked before each further try: whether the answer is still wanted. */
	wanted?: () => boolean;
}

/** Sends a request that only reads, again if the server fails briefly. Fails with the error of the last try. */
export const retryRead = async <T>(send: () => Promise<T>, o: RetryOptions = {}): Promise<T> => {
	const started = Date.now();
	const retries = Math.min(o.retries ?? READ_PAUSES_MS.length, READ_PAUSES_MS.length);
	for (let tried = 0; ; tried++) {
		try {
			return await send();
		}
		catch (e) {
			if (tried >= retries || o.signal?.aborted || !isBriefFailure(e)) throw e;
			const ms = spreadMs(READ_PAUSES_MS[tried]!);
			if (Date.now() + ms - started > RETRY_WITHIN_MS) throw e;
			await pause(ms, o.signal);
			if (o.signal?.aborted || o.wanted?.() === false) throw e;
		}
	}
};

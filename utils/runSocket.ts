import { RETRY_WITHIN_MS, spreadMs } from './retry.ts';

/** Before the second and third try to connect. */
const PAUSES_MS = [1000, 3000];

export interface RunSocketOptions {
	/** Asked for each try: the token may have changed. */
	connect: () => WebSocket;
	/** What to run. Sent once, when a connection is open. */
	payload: string;
	/** Asked before another try, as a browser doesn't say why it couldn't connect. False: the server refuses, so don't. */
	mayRetry: () => Promise<boolean>;
	onMessage: (data: string) => void;
	/** The server couldn't be reached, so the run was not sent. Nothing follows. */
	onUnreachable: () => void;
	/** The connection ended after the run was sent, also by an error. The run may go on. */
	onClose: () => void;
}

/**
 * The websocket of one run. It connects again if the connection never opened: the server has then got nothing to run.
 * After it opened it never does, as the command may be running. Returns a function that ends it; nothing is reported
 * after that. Throws if the address can't be used.
 */
export const openRunSocket = (o: RunSocketOptions): (() => void) => {
	const started = Date.now();
	let socket: WebSocket;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;
	let over = false;

	const fail = () => {
		over = true;
		o.onUnreachable();
	};

	const again = () => {
		const wait = PAUSES_MS[failures++];
		if (wait === undefined) return fail();
		const ms = spreadMs(wait);
		if (Date.now() + ms - started > RETRY_WITHIN_MS) return fail();
		timer = setTimeout(async () => {
			const may = await o.mayRetry().catch(() => true);
			if (over) return;
			if (!may) return fail();
			try {
				connect();
			}
			catch {
				fail();
			}
		}, ms);
	};

	const connect = () => {
		const mine = socket = o.connect();
		let opened = false;
		let done = false;
		const current = () => !over && !done;
		// A broken connection reports an error and then a close: whichever comes first counts.
		const ended = () => {
			if (!current()) return;
			done = true;
			mine.close();
			if (!opened) return again();
			over = true;
			o.onClose();
		};
		mine.onopen = () => {
			if (!current()) return;
			opened = true;
			mine.send(o.payload);
		};
		mine.onmessage = (event) => {
			if (current()) o.onMessage(event.data as string);
		};
		mine.onerror = ended;
		mine.onclose = ended;
	};

	connect();
	return () => {
		over = true;
		clearTimeout(timer);
		socket.close();
	};
};

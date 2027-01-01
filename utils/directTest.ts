/**
 * The administrator's test of a direct connection from this browser to a device: one WebRTC connection that carries
 * nothing. The server only brings the offer to the device and the answer back. The browser's part for applications,
 * which also opens streams, is in the server's repository (share/direct/web).
 */
import { intlLocale, t } from './i18n.ts';

export type TestDetail = 'browser_udp' | 'device_udp' | 'both_udp' | 'no_path';
export interface DirectTestResult {
	ok: boolean;
	/** '' when it worked: a code of the server, `no_direct_connection`, `unsupported` or `signaling`. */
	code: string;
	detail: TestDetail | '';
	/** Until the connection was there. */
	ms: number;
}

const PRIVATE = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|f[cd]|fe[89ab]|::1$)/i;
/** Whether an SDP has an address that can be reached from outside: UDP to the internet works at that end. */
export const hasPublicAddress = (sdp: string): boolean => [...sdp.matchAll(/^a=candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ (\S+)/gm)]
	.some(([, ip = '', type]) => type === 'srflx' || (!ip.endsWith('.local') && !PRIVATE.test(ip)));
export const blockedAt = (browser: boolean, device: boolean): TestDetail =>
	(browser ? (device ? 'no_path' : 'device_udp') : device ? 'browser_udp' : 'both_udp');

export const testText = (r: DirectTestResult, device: string): string => {
	if (r.ok) return t('It works: this browser and {device} connected directly after {seconds} s.', { device, seconds: (r.ms / 1000).toFixed(1) });
	switch (r.code) {
		case 'no_direct_connection': break;
		case 'offline': return t('{device} isn’t connected to Procy.', { device });
		case 'update_needed': return t('The Procy client on {device} is too old for direct connections.', { device });
		case 'refused_by_device': return t('{device} doesn’t allow direct connections: see tunnel_allowed in the config of its Procy client.', { device });
		case 'rate_limited': return t('Too many tests. Try again in a minute.');
		case 'unsupported': return t('This browser can’t make direct connections, or its settings turn them off.');
		case 'busy': return t('{device} has as many direct connections as it takes. Try again later.', { device });
		default: return t('The test failed. Try again in a moment.');
	}
	switch (r.detail) {
		case 'browser_udp': return t('No direct connection: the network of this browser blocks UDP.');
		case 'device_udp': return t('No direct connection: the network of {device} blocks UDP.', { device });
		case 'both_udp': return t('No direct connection: the networks at both ends block UDP.');
		default: return t('No direct connection: the routers at both ends are too strict. A UDP port that the router at {device} forwards to it solves this.', { device });
	}
};

/** `send` brings the offer to the device: the answers, or a code. */
export const testDirect = async (stun: string[], send: (offer: string) => Promise<{ answers: string[]; code: string }>, wait = 15_000): Promise<DirectTestResult> => {
	const start = performance.now();
	const failed = (code: string, detail: TestDetail | '' = ''): DirectTestResult => ({ ok: false, code, detail, ms: Math.round(performance.now() - start) });
	if (typeof RTCPeerConnection === 'undefined') return failed('unsupported');
	let pc: RTCPeerConnection;
	try {
		pc = new RTCPeerConnection({ iceServers: stun.map(s => ({ urls: `stun:${s}` })) });
	}
	catch {
		return failed('unsupported');
	}
	try {
		// The device takes only connections with this channel first.
		pc.createDataChannel('procy-control');
		const gathered = new Promise<void>((done) => {
			pc.onicegatheringstatechange = () => {
				if (pc.iceGatheringState === 'complete') done();
			};
			// A STUN server that doesn't answer mustn't hold it up for long.
			setTimeout(done, 5_000);
		});
		await pc.setLocalDescription();
		await gathered;
		const offer = pc.localDescription?.sdp ?? '';
		const { answers, code } = await send(offer);
		const [answer] = answers;
		if (!answer) return failed(code || 'signaling');
		const connected = new Promise<boolean>((done) => {
			pc.onconnectionstatechange = () => {
				if (pc.connectionState === 'connected') done(true);
				else if (pc.connectionState === 'failed') done(false);
			};
			setTimeout(() => done(false), wait);
		});
		await pc.setRemoteDescription({ type: 'answer', sdp: answer });
		if (await connected) return { ok: true, code: '', detail: '', ms: Math.round(performance.now() - start) };
		return failed('no_direct_connection', blockedAt(hasPublicAddress(offer), hasPublicAddress(answer)));
	}
	finally {
		pc.close();
	}
};

// ---- The speed test ----

/** One way of the comparison: bytes per second from the device and to it, or why there is none. */
export interface SpeedOfWay { ok: boolean; down: number; up: number; code: string; detail: TestDetail | ''; way: string }
export interface SpeedComparison { direct: SpeedOfWay; relay: SpeedOfWay | null }

/** How much goes through the server at most, each way: it counts as traffic of the organization. */
export const RELAY_LIMIT = 50_000_000;
const SECONDS = 4;

interface Measured { ok: boolean; reason?: string; detail?: string; down?: number; up?: number; way?: string }
export const speedOf = (r: Measured): SpeedOfWay => ({
	ok: r.ok && !!r.down && !!r.up, down: r.down ?? 0, up: r.up ?? 0, code: r.ok ? '' : r.reason ?? 'signaling', detail: (r.detail ?? '') as TestDetail | '', way: r.way ?? '',
});

/** Measures both ways one after the other, so that they don't share the line. `relayable`: the device takes the way through the server. */
export const compareSpeeds = async (o: {
	stun: string[];
	relayable: boolean;
	send: (offers: string[]) => Promise<{ answers: string[]; code: string }>;
	socket: () => WebSocket;
	step: (way: 'direct' | 'relay') => void;
}): Promise<SpeedComparison> => {
	const { DirectClient, DirectError } = await import('../vendor/procy-direct/index.js');
	const measure = async (path: 'direct' | 'relay') => {
		o.step(path);
		const client = new DirectClient({
			path, stun: o.stun.map(s => `stun:${s}`), authorize: async () => ({ url: '', token: '', device: '' }),
			signal: async (_, offers) => {
				const { answers, code } = await o.send(offers);
				if (!answers.length) throw new DirectError((code || 'signaling') as 'signaling');
				return answers;
			},
			socket: o.socket,
		});
		return speedOf(await client.measure({ seconds: SECONDS, ...(path === 'relay' ? { limit: RELAY_LIMIT } : {}) }));
	};
	const direct = await measure('direct');
	return { direct, relay: o.relayable ? await measure('relay') : null };
};

/** "38 MB/s (304 Mbit/s)" */
export const speedText = (bytes: number): string => {
	const n = (v: number) => new Intl.NumberFormat(intlLocale('en-US'), { maximumFractionDigits: v < 10 ? 1 : 0 }).format(v);
	// i18n-ignore -- units
	return `${n(bytes / 1e6)} MB/s (${n(bytes * 8 / 1e6)} Mbit/s)`;
};

const LIKE = 1.15;
/** Which way is faster: one sentence, or more where the two directions differ. */
export const comparisonText = ({ direct, relay }: SpeedComparison, device: string): string => {
	if (!direct.ok) {
		const why = testText({ ok: false, code: direct.code, detail: direct.detail, ms: 0 }, device);
		return relay?.ok ? `${why} ${t('Through Procy it works.')}` : why;
	}
	if (!relay) return t('Going through Procy can be measured after an update of the Procy client on {device}.', { device });
	if (!relay.ok) return t('The way through Procy couldn’t be measured.');
	const [down, up] = [direct.down / relay.down, direct.up / relay.up];
	const times = (x: number) => new Intl.NumberFormat(intlLocale('en-US'), { maximumFractionDigits: x < 10 ? 1 : 0 }).format(x);
	if (down >= LIKE && up >= LIKE) return t('From here, directly is {times} times as fast from the device and {timesTo} times as fast to it.', { times: times(down), timesTo: times(up) });
	if (down <= 1 / LIKE && up <= 1 / LIKE) return t('From here, through Procy is faster: {times} times as fast from the device and {timesTo} times as fast to it.', { times: times(1 / down), timesTo: times(1 / up) });
	if (down < LIKE && up < LIKE && down > 1 / LIKE && up > 1 / LIKE) return t('From here, both ways are about as fast.');
	return t('From here, which way is faster depends on the direction.');
};

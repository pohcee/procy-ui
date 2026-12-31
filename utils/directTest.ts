/**
 * The administrator's test of a direct connection from this browser to a device: one WebRTC connection that carries
 * nothing. The server only brings the offer to the device and the answer back. The browser's part for applications,
 * which also opens streams, is in the server's repository (share/direct/web).
 */
import { t } from './i18n.ts';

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

/**
 * One connection to a remote desktop, drawn by Apache Guacamole's browser library. Its tunnel here is the session's
 * websocket (utils/remoteSessionProtocol.ts). A desktop that is connected again starts with a new one of these.
 */
import Guacamole, { type GuacClient, type GuacDisplay, type GuacLayer, type MouseState } from 'guacamole-common-js';
import { normalLines } from './desktopKeys.ts';

/** What the server passes on to guacd (server/remotedesktop/input.go). The library also sends others, such as "nop". */
const SENT = new Set(['mouse', 'key', 'size', 'clipboard', 'blob', 'end', 'ack', 'sync']);

/** guacd keeps no more than this of a clipboard, in bytes of UTF-8. */
export const MAX_CLIPBOARD_BYTES = 256 * 1024;
/** So that an instruction stays within what guacd reads at once (8 KB), in base64. */
const BLOB_BYTES = 6048;

export interface DesktopClientHost {
	/** Whole instructions, for a binary frame. */
	send(bytes: Uint8Array): void;
	/** The first picture is on the screen. */
	onShown(): void;
	onResize(width: number, height: number): void;
	onCursor(image: HTMLCanvasElement, x: number, y: number): void;
	/** The desktop's clipboard holds another text. */
	onClipboard(text: string): void;
}

const isHigh = (unit: number) => unit >= 0xD800 && unit < 0xDC00;

/**
 * The text as guacd wants it, cut between two characters when it is too long. That is UTF-8, except that both halves of
 * a character beyond U+FFFF, such as an emoji, are written on their own: guacd hands them on one by one, and drops a
 * character that is one.
 */
export const clipboardBytes = (text: string, max = MAX_CLIPBOARD_BYTES): { bytes: Uint8Array; cut: boolean } => {
	const out = new Uint8Array(Math.min(max, text.length * 3));
	let n = 0;
	for (let i = 0; i < text.length; i++) {
		const unit = text.charCodeAt(i);
		const size = unit < 0x80 ? 1 : unit < 0x800 ? 2 : 3;
		if (n + (isHigh(unit) ? 6 : size) > max) return { bytes: out.subarray(0, n), cut: true };
		if (size === 1) out[n++] = unit;
		else if (size === 2) out[n++] = 0xC0 | (unit >> 6);
		else {
			out[n++] = 0xE0 | (unit >> 12);
			out[n++] = 0x80 | ((unit >> 6) & 0x3F);
		}
		if (size > 1) out[n++] = 0x80 | (unit & 0x3F);
	}
	return { bytes: out.subarray(0, n), cut: false };
};

/** The other way around. Both ways of writing an emoji are read. */
export const clipboardText = (bytes: Uint8Array): string => {
	const units: string[] = [];
	for (let i = 0; i < bytes.length;) {
		const b = bytes[i]!;
		const size = b < 0x80 ? 1 : b >= 0xF0 ? 4 : b >= 0xE0 ? 3 : 2;
		let code = size === 1 ? b : b & (0x7F >> size);
		for (let k = 1; k < size; k++) code = (code << 6) | ((bytes[i + k] ?? 0) & 0x3F);
		units.push(code > 0x10FFFF ? '\uFFFD' : String.fromCodePoint(code));
		i += size;
	}
	return units.join('');
};

export const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
export const fromBase64 = (data: string): Uint8Array => Uint8Array.from(atob(data), c => c.charCodeAt(0));

export class DesktopClient {
	readonly display: GuacDisplay;
	private readonly client: GuacClient;
	private readonly parser = new Guacamole.Parser();
	private readonly decoder = new TextDecoder();
	private readonly host: DesktopClientHost;
	private closed = false;

	constructor(host: DesktopClientHost) {
		this.host = host;
		const encoder = new TextEncoder();
		const tunnel = new Guacamole.Tunnel();
		tunnel.connect = () => tunnel.setState(Guacamole.Tunnel.State.OPEN);
		tunnel.disconnect = () => tunnel.setState(Guacamole.Tunnel.State.CLOSED);
		tunnel.sendMessage = (...elements) => {
			if (!this.closed && SENT.has(String(elements[0]))) host.send(encoder.encode(Guacamole.Parser.toInstruction(elements)));
		};
		const client = this.client = new Guacamole.Client(tunnel);
		// "mouse" is where the pointer is for others who watch. It would draw a second one here.
		this.parser.oninstruction = (opcode, parameters) => {
			if (opcode !== 'mouse') tunnel.oninstruction?.(opcode, parameters);
		};
		this.display = client.getDisplay();
		// The library leaves decoded pictures to the garbage collector, which is late: browsers hold few at a time.
		const { drawStream } = this.display;
		const frugal = new WeakSet<GuacLayer>();
		this.display.drawStream = (layer, x, y, stream, mimetype) => {
			if (!frugal.has(layer)) {
				frugal.add(layer);
				const { drawImage } = layer;
				layer.drawImage = (atX, atY, image) => {
					drawImage(atX, atY, image);
					if (typeof VideoFrame !== 'undefined' && image instanceof VideoFrame) image.close();
				};
			}
			drawStream(layer, x, y, stream, mimetype);
		};
		this.display.onresize = (width, height) => host.onResize(width, height);
		this.display.oncursor = (image, x, y) => host.onCursor(image, x, y);
		let shown = false;
		client.onsync = () => {
			// Pictures are decoded in the background: this runs when those before it are drawn.
			if (!shown) this.display.flush(() => {
				if (shown || this.closed || !this.display.getWidth()) return;
				shown = true;
				host.onShown();
			});
		};
		client.onclipboard = (stream, mimetype) => {
			if (!/^text\/plain\b/.test(mimetype)) {
				stream.sendAck('Only text', 0x0100); // i18n-ignore: to guacd
				return;
			}
			const parts: Uint8Array[] = [];
			let size = 0;
			stream.onblob = (data) => {
				const part = fromBase64(data);
				size += part.length;
				if (size <= 2 * MAX_CLIPBOARD_BYTES) parts.push(part);
				stream.sendAck('OK', 0);
			};
			stream.onend = () => {
				const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
				let at = 0;
				parts.forEach((p) => {
					all.set(p, at);
					at += p.length;
				});
				const text = normalLines(clipboardText(all));
				if (text && !this.closed) host.onClipboard(text);
			};
		};
		client.connect();
	}

	/** Output of the server. A frame can end anywhere, also within a character. */
	receive(bytes: Uint8Array): void {
		if (!this.closed) this.parser.receive(this.decoder.decode(bytes, { stream: true }));
	}

	size(width: number, height: number): void {
		this.client.sendSize(width, height);
	}

	key(pressed: boolean, keysym: number): void {
		this.client.sendKeyEvent(pressed ? 1 : 0, keysym);
	}

	mouse(state: MouseState): void {
		this.client.sendMouseState(state);
	}

	/** Puts text on the desktop's clipboard. Returns false when only its beginning fits. */
	clipboard(text: string): boolean {
		const { bytes, cut } = clipboardBytes(normalLines(text));
		const stream = this.client.createClipboardStream('text/plain');
		for (let i = 0; i < bytes.length; i += BLOB_BYTES) stream.sendBlob(toBase64(bytes.subarray(i, i + BLOB_BYTES)));
		stream.sendEnd();
		return !cut;
	}

	/** The last picture stays. */
	close(): void {
		if (this.closed) return;
		this.closed = true;
		this.display.onresize = this.display.oncursor = null;
		this.client.disconnect();
	}
}

/** Browsers start sound only after a click or key. */
export const resumeSound = (): void => {
	const context = Guacamole.AudioContextFactory.getAudioContext();
	if (context?.state === 'suspended') void context.resume().catch(() => {});
};

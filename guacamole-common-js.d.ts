/** The parts of Apache Guacamole's browser library that Procy uses (utils/desktopClient.ts). It comes without types. */
declare module 'guacamole-common-js' {
	export interface GuacStream {
		index: number;
		sendBlob(data: string): void;
		sendEnd(): void;
		sendAck(message: string, code: number): void;
		onblob: ((data: string) => void) | null;
		onend: (() => void) | null;
	}

	export interface GuacLayer {
		drawImage(x: number, y: number, image: CanvasImageSource): void;
	}

	export interface GuacDisplay {
		drawStream(layer: GuacLayer, x: number, y: number, stream: GuacStream, mimetype: string): void;
		getElement(): HTMLDivElement;
		getWidth(): number;
		getHeight(): number;
		flush(done?: () => void): void;
		scale(scale: number): void;
		showCursor(shown: boolean): void;
		onresize: ((width: number, height: number) => void) | null;
		oncursor: ((canvas: HTMLCanvasElement, x: number, y: number) => void) | null;
	}

	export interface GuacTunnel {
		state: number;
		connect: (data?: string) => void;
		disconnect: () => void;
		sendMessage: (...elements: unknown[]) => void;
		oninstruction: ((opcode: string, parameters: string[]) => void) | null;
		setState(state: number): void;
	}

	export interface GuacClient {
		getDisplay(): GuacDisplay;
		connect(data?: string): void;
		disconnect(): void;
		sendSize(width: number, height: number): void;
		sendKeyEvent(pressed: 0 | 1, keysym: number): void;
		sendMouseState(state: MouseState): void;
		createClipboardStream(mimetype: string): GuacStream;
		onsync: ((timestamp: number) => void) | null;
		onclipboard: ((stream: GuacStream, mimetype: string) => void) | null;
		onerror: ((status: { code: number }) => void) | null;
	}

	export interface MouseState { x: number; y: number; left?: boolean; middle?: boolean; right?: boolean; up?: boolean; down?: boolean }

	export interface GuacParser {
		receive(text: string): void;
		oninstruction: ((opcode: string, parameters: string[]) => void) | null;
	}

	export interface GuacKeyboard {
		modifiers: { shift: boolean; ctrl: boolean; alt: boolean; meta: boolean; hyper: boolean };
		pressed: Record<number, boolean>;
		/** Return false to keep the browser from acting on the key, true to let it. */
		onkeydown: ((keysym: number) => boolean | undefined) | null;
		onkeyup: ((keysym: number) => void) | null;
		reset(): void;
	}

	const Guacamole: {
		Tunnel: { new(): GuacTunnel; State: { CONNECTING: number; OPEN: number; CLOSED: number } };
		Client: new (tunnel: GuacTunnel) => GuacClient;
		Parser: { new(): GuacParser; toInstruction(elements: unknown[]): string };
		Keyboard: new (element: Element | Document) => GuacKeyboard;
		AudioContextFactory: { getAudioContext(): AudioContext | null };
	};
	export default Guacamole;
}

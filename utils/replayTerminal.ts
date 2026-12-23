/**
 * The terminal that recordings play into. A recording is someone else's terminal output, so it is untrusted: this
 * terminal takes no input and connects nothing to the outside.
 * - input off (`disableStdin`), and the player never listens to `onData` (answers to DA/DSR queries go nowhere);
 * - no web-links addon, and OSC 8 links do nothing when clicked;
 * - no clipboard addon, and OSC 52 (clipboard) is swallowed;
 * - OSC 0/1/2 (title, icon) are swallowed, and nothing listens to title changes;
 * - nothing listens to the bell;
 * - sequences with huge counts are cut (utils/terminalGuard.ts), and sizes are cut by the player.
 * ReplayScreen is what the player (utils/recordingPlayer.ts) writes to: everything goes through TerminalInput, in
 * order, including a restored snapshot, so a snapshot can't do what the recording itself couldn't. Snapshots are made
 * by @xterm/addon-serialize from the screen's cells, which hold only printed text and colors.
 * The Terminal and SerializeAddon classes are passed in, so tests use xterm.js in Node (tests/recordingPlayer.test.ts).
 */

import type { ITerminalAddon, ITerminalInitOnlyOptions, ITerminalOptions, Terminal } from '@xterm/xterm';
import type { PlayerTerminal, ScreenSnapshot } from './recordingPlayer.ts';
import { guardTerminal, TerminalInput } from './terminalGuard.ts';

export type ReplayTerminal = Terminal;
type TerminalClass = new (options?: ITerminalOptions & ITerminalInitOnlyOptions) => Terminal;
interface Serializer extends ITerminalAddon { serialize(options?: { scrollback?: number }): string }
type SerializerClass = new () => Serializer;

/** OSC codes that reach outside the terminal: title and icon (0, 1, 2), hyperlinks (8), clipboard (52). */
const SWALLOWED_OSC = [0, 1, 2, 8, 52];
/** Lines above the screen kept in a snapshot; older ones are gone after a seek. */
export const SNAPSHOT_SCROLLBACK = 500;
export const REPLAY_SCROLLBACK = 10_000;

export const createReplayTerminal = (
	TerminalClass: TerminalClass,
	options: Pick<ITerminalOptions, 'fontFamily' | 'fontSize' | 'theme'> & { cols: number; rows: number },
): ReplayTerminal => {
	const t = new TerminalClass({
		...options,
		disableStdin: true,
		cursorBlink: false,
		cursorInactiveStyle: 'none',
		scrollback: REPLAY_SCROLLBACK,
		allowProposedApi: false,
		// A link from the recording is never opened.
		linkHandler: { activate: () => {}, allowNonHttpProtocols: false },
	});
	for (const code of SWALLOWED_OSC) t.parser.registerOscHandler(code, () => true);
	guardTerminal(t);
	return t;
};

/** The replay terminal as the player sees it: every call takes effect in order with the output before it. */
export class ReplayScreen implements PlayerTerminal {
	private readonly term: ReplayTerminal;
	private readonly serializer: Serializer | null;
	/** The size the output being written now will meet (resizes wait their turn). */
	private size: { cols: number; rows: number };
	private readonly input: TerminalInput;

	constructor(term: ReplayTerminal, SerializerClass?: SerializerClass | null) {
		this.term = term;
		this.size = { cols: term.cols, rows: term.rows };
		this.input = new TerminalInput(() => this.size);
		this.serializer = SerializerClass ? new SerializerClass() : null;
		if (this.serializer) term.loadAddon(this.serializer);
	}

	write(data: Uint8Array): void {
		this.term.write(this.input.bytes(data));
	}

	resize(cols: number, rows: number): void {
		this.size = { cols, rows };
		this.term.write('', () => this.term.resize(cols, rows));
	}

	reset(): void {
		this.input.reset();
		this.term.write('', () => this.term.reset());
	}

	flush(done: () => void): void {
		this.term.write('', done);
	}

	snapshot(): ScreenSnapshot | null {
		if (!this.serializer) return null;
		return { cols: this.term.cols, rows: this.term.rows, data: this.serializer.serialize({ scrollback: SNAPSHOT_SCROLLBACK }) };
	}

	restore(s: ScreenSnapshot): void {
		this.reset();
		this.resize(s.cols, s.rows);
		this.term.write(this.input.text(s.data));
		this.input.reset();
	}
}

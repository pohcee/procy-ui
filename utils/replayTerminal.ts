/**
 * The terminal that recordings play into. A recording is someone else's terminal output, so it is untrusted: this
 * terminal takes no input and connects nothing to the outside.
 * - input off (`disableStdin`), and the player never listens to `onData` (answers to DA/DSR queries go nowhere);
 * - no web-links addon, and OSC 8 links do nothing when clicked;
 * - no clipboard addon, and OSC 52 (clipboard) is swallowed;
 * - OSC 0/1/2 (title, icon) are swallowed, and nothing listens to title changes;
 * - nothing listens to the bell.
 * The Terminal class is passed in, so tests use xterm.js in Node (tests/recordingPlayer.test.ts).
 */

import type { ITerminalInitOnlyOptions, ITerminalOptions, Terminal } from '@xterm/xterm';

export type ReplayTerminal = Terminal;
type TerminalClass = new (options?: ITerminalOptions & ITerminalInitOnlyOptions) => Terminal;

/** OSC codes that reach outside the terminal: title and icon (0, 1, 2), hyperlinks (8), clipboard (52). */
const SWALLOWED_OSC = [0, 1, 2, 8, 52];

export const createReplayTerminal = (
	TerminalClass: TerminalClass,
	options: Pick<ITerminalOptions, 'fontFamily' | 'fontSize' | 'theme'> & { cols: number; rows: number },
): ReplayTerminal => {
	const t = new TerminalClass({
		...options,
		disableStdin: true,
		cursorBlink: false,
		cursorInactiveStyle: 'none',
		scrollback: 10_000,
		allowProposedApi: false,
		// A link from the recording is never opened.
		linkHandler: { activate: () => {}, allowNonHttpProtocols: false },
	});
	for (const code of SWALLOWED_OSC) t.parser.registerOscHandler(code, () => true);
	return t;
};

/**
 * Keeps terminal output from blocking the page. A few control sequences of xterm.js do work in proportion to a count
 * the output chooses: scroll up/down (CSI S, T), insert/delete lines (L, M), tab forward/back (I, Z) and repeat the
 * last character (REP, b). `ESC[999999999S` takes the tab minutes to hours; REP with a huge count also asks for
 * gigabytes. A count beyond what the screen holds shows nothing more, so the count is cut to that before xterm.js
 * reads it: the screen comes out the same.
 *
 * TerminalInput sits in front of `Terminal.write`: it decodes UTF-8 (a character split between writes comes out whole)
 * and rewrites those counts, following the sequences the way xterm.js's parser does (ESC [ and the one-character
 * CSI U+009B, sequences split between writes, C0 controls inside a sequence, the states that cancel one).
 * guardTerminal adds a second line of defense inside the terminal: a sequence that still arrives with a count far
 * beyond any screen is dropped.
 *
 * Used by the live terminal (components/session/TerminalView.vue) and the replay terminal (utils/replayTerminal.ts).
 * Pure: no Vue or Nuxt imports; tested with xterm.js in Node (tests/terminalGuard.test.ts).
 */

import type { IDisposable, Terminal } from '@xterm/xterm';
import { Utf8ToUtf32 } from './xtermUtf8.ts';

export interface TerminalSize { cols: number; rows: number }

const MAX_VALUE = 0x7FFFFFFF;

const gcd = (a: number, b: number): number => {
	while (b) [a, b] = [b, a % b];
	return a;
};

const dims = (s: TerminalSize) => ({ cols: Math.max(1, Math.floor(s.cols) || 1), rows: Math.max(1, Math.floor(s.rows) || 1) });

/** The most lines or columns a count of S, T, L, M, I or Z can act on, with room for a resize on the way. */
export const lineLimit = (s: TerminalSize): number => {
	const { cols, rows } = dims(s);
	return 2 * Math.max(cols, rows) + 8;
};

/**
 * REP's count, cut so that the screen comes out the same. Past a few screens full the result repeats with the
 * length of a line, counted in characters of width 1 or 2, so the count keeps its remainder for both.
 */
export const repCount = (n: number, s: TerminalSize): number => {
	const { cols, rows } = dims(s);
	const half = Math.max(1, Math.floor(cols / 2));
	const period = (cols * half) / gcd(cols, half);
	const enough = cols * (rows + 2);
	return n <= enough + period ? n : enough + ((n - enough) % period);
};

/** Final bytes (no prefix, no intermediates) whose count is cut. */
const LINE_FINALS = new Set(['S', 'T', 'L', 'M', 'I', 'Z']);

const State = { Ground: 0, Escape: 1, Entry: 2, Param: 3, Intermediate: 4, Ignore: 5 } as const;
type State = typeof State[keyof typeof State];

const isExecutable = (c: number) => c <= 0x17 || c === 0x19 || (c >= 0x1c && c <= 0x1f);

/** Long parameter text (only nonsense is long) kept short: the same values, at most 64 of them. */
const compact = (params: string): string => {
	const tokens = params.split(/([;:])/);
	const out: string[] = [];
	for (let i = 0; i < tokens.length && i < 127; i++) {
		const tok = tokens[i]!;
		if (tok === ';' || tok === ':' || tok === '') {
			out.push(tok);
			continue;
		}
		const digits = tok.replace(/^0+(?=\d)/, '');
		out.push(String(digits.length > 10 ? MAX_VALUE : Math.min(MAX_VALUE, Number(digits))));
	}
	return out.join('');
};

/** The first parameter's value, or -1 when it has none. */
const firstParam = (params: string): { value: number; length: number } => {
	let i = 0;
	let value = 0;
	while (i < params.length) {
		const c = params.charCodeAt(i);
		if (c < 0x30 || c > 0x39) break;
		value = Math.min(MAX_VALUE, value * 10 + (c - 0x30));
		i++;
	}
	return { value: i ? value : -1, length: i };
};

/**
 * Rewrites the counts of costly CSI sequences in text on its way to xterm.js. Keeps state between calls: a sequence
 * may arrive in pieces. Everything else passes unchanged and in order.
 */
export class CsiClamp {
	private state: State = State.Ground;
	/** Held back until the sequence ends: its parameters and intermediates. The introducer and prefix went out already. */
	private params = '';
	private inter = '';
	private prefix = false;
	/** The sequence can't be a costly one (odd intermediates): what's held went out, the rest goes out as it comes. */
	private passing = false;

	private readonly size: () => TerminalSize;

	constructor(size: () => TerminalSize) {
		this.size = size;
	}

	reset(): void {
		this.state = State.Ground;
		this.params = '';
		this.inter = '';
		this.prefix = false;
		this.passing = false;
	}

	filter(s: string): string {
		let out = '';
		let i = 0;
		const n = s.length;
		while (i < n) {
			if (this.state === State.Ground) {
				// Fast path: nothing to look at until ESC or CSI.
				let j = i;
				while (j < n) {
					const c = s.charCodeAt(j);
					if (c === 0x1b || c === 0x9b) break;
					j++;
				}
				out += s.slice(i, j);
				if (j === n) break;
				out += s[j];
				if (s.charCodeAt(j) === 0x1b) this.state = State.Escape;
				else this.enter();
				i = j + 1;
				continue;
			}
			out += this.step(s.charCodeAt(i), s[i]!);
			i++;
		}
		return out;
	}

	private enter(): void {
		this.state = State.Entry;
		this.params = '';
		this.inter = '';
		this.prefix = false;
		this.passing = false;
	}

	/** What is held, given out because the sequence won't be dispatched or can't be costly. */
	private release(): string {
		const held = this.params + this.inter;
		this.params = '';
		this.inter = '';
		return held;
	}

	/** Controls that act in every state (as in xterm.js's parser). Null for others. */
	private anywhere(c: number, ch: string): string | null {
		if (c === 0x1b) {
			const held = this.release();
			this.state = State.Escape;
			return held + ch;
		}
		if (c === 0x9b) {
			const held = this.release();
			this.enter();
			return held + ch;
		}
		if (c === 0x18 || c === 0x1a || (c >= 0x80 && c <= 0x9f)) {
			const held = this.release();
			this.state = State.Ground;
			return held + ch;
		}
		return null;
	}

	private step(c: number, ch: string): string {
		const any = this.anywhere(c, ch);
		if (any !== null) return any;
		switch (this.state) {
			case State.Escape:
				if (c === 0x5b) this.enter();
				else if (!isExecutable(c) && c !== 0x7f) this.state = State.Ground;
				return ch;
			case State.Entry:
			case State.Param:
			case State.Intermediate:
				return this.inSequence(c, ch);
			case State.Ignore:
				if (c >= 0x40 && c <= 0x7e) this.state = State.Ground;
				return ch;
			default:
				return ch;
		}
	}

	private inSequence(c: number, ch: string): string {
		// C0 controls are carried out in the middle of a sequence: they can go first.
		if (isExecutable(c) || c === 0x7f) return ch;
		// Anything else above ASCII cancels the sequence.
		if (c >= 0xa0) {
			const held = this.release();
			this.state = State.Ground;
			return held + ch;
		}
		if (c >= 0x40 && c <= 0x7e) {
			this.state = State.Ground;
			return this.dispatch(ch);
		}
		if (this.state === State.Entry && c >= 0x3c && c <= 0x3f) {
			this.prefix = true;
			this.state = State.Param;
			return ch;
		}
		if (c >= 0x30 && c <= 0x3b && this.state !== State.Intermediate) {
			this.state = State.Param;
			this.params += ch;
			if (this.params.length > 1024) this.params = compact(this.params);
			return '';
		}
		if (c >= 0x20 && c <= 0x2f) {
			this.state = State.Intermediate;
			if (this.passing) return ch;
			this.inter += ch;
			if (this.inter.length > 2) {
				this.passing = true;
				return this.release();
			}
			return '';
		}
		// A prefix after parameters, or a parameter after intermediates: the sequence is ignored.
		this.state = State.Ignore;
		return this.release() + ch;
	}

	private dispatch(final: string): string {
		const passing = this.passing;
		this.passing = false;
		if (passing || this.prefix) return this.release() + final;
		const params = this.params;
		const inter = this.inter;
		this.params = '';
		this.inter = '';
		if (inter || (!LINE_FINALS.has(final) && final !== 'b')) return params + inter + final;
		const first = firstParam(params);
		if (first.value < 0) return params + final;
		const size = this.size();
		const limit = final === 'b' ? repCount(first.value, size) : Math.min(first.value, lineLimit(size));
		if (limit === first.value) return params + final;
		return String(limit) + params.slice(first.length) + final;
	}
}

/** Decodes UTF-8 like xterm.js, keeping a character split between calls for the next one. */
export class XtermUtf8Decoder {
	private readonly decoder = new Utf8ToUtf32();
	private target = new Uint32Array(4096);

	decode(data: Uint8Array): string {
		if (this.target.length < data.length + 4) this.target = new Uint32Array(data.length + 4);
		const n = this.decoder.decode(data, this.target);
		let out = '';
		const units: number[] = [];
		for (let i = 0; i < n; i++) {
			let cp = this.target[i]!;
			if (cp > 0xFFFF) {
				cp -= 0x10000;
				units.push((cp >> 10) + 0xD800, (cp % 0x400) + 0xDC00);
			}
			else {
				units.push(cp);
			}
			if (units.length >= 8192) {
				out += String.fromCharCode(...units);
				units.length = 0;
			}
		}
		if (units.length) out += String.fromCharCode(...units);
		return out;
	}

	reset(): void {
		this.decoder.clear();
	}
}

/**
 * Output bytes on their way to a terminal: decoded as UTF-8 the way xterm.js decodes bytes (what is invalid is dropped,
 * as before this filter existed), and kept from blocking the page.
 */
export class TerminalInput {
	private decoder = new XtermUtf8Decoder();
	private readonly clamp: CsiClamp;

	constructor(size: () => TerminalSize) {
		this.clamp = new CsiClamp(size);
	}

	bytes(data: Uint8Array): string {
		return this.clamp.filter(this.decoder.decode(data));
	}

	text(s: string): string {
		return this.clamp.filter(s);
	}

	reset(): void {
		this.decoder.reset();
		this.clamp.reset();
	}
}

/** Beyond these a sequence that got past TerminalInput is dropped rather than run. */
export const BACKSTOP_LINES = 65_536;
export const BACKSTOP_REP = 4_000_000;

/** The second line of defense, inside the terminal: S, T, L, M, I, Z and REP with absurd counts do nothing. */
export const guardTerminal = (term: Pick<Terminal, 'parser'>): IDisposable => {
	const first = (params: (number | number[])[]) => {
		const p = params[0];
		return Array.isArray(p) ? (p[0] ?? 0) : (p ?? 0);
	};
	const handlers = [
		...[...LINE_FINALS].map(final => term.parser.registerCsiHandler({ final }, params => first(params) > BACKSTOP_LINES)),
		term.parser.registerCsiHandler({ final: 'b' }, params => first(params) > BACKSTOP_REP),
	];
	return { dispose: () => handlers.forEach(h => h.dispose()) };
};

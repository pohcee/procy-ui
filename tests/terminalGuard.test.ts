import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import xterm from '@xterm/xterm';
import { BACKSTOP_LINES, CsiClamp, guardTerminal, lineLimit, repCount, TerminalInput } from '../utils/terminalGuard.ts';

const { Terminal } = xterm;
type Term = InstanceType<typeof Terminal>;

const utf8 = (s: string) => new TextEncoder().encode(s);
const written = (t: Term, data: string | Uint8Array) => new Promise<void>(done => t.write(data, done));

/** A terminal as the app sets one up: guarded, written to through TerminalInput. */
const guarded = (cols: number, rows: number) => {
	const t = new Terminal({ cols, rows, scrollback: 50, allowProposedApi: true });
	guardTerminal(t);
	const input = new TerminalInput(() => ({ cols: t.cols, rows: t.rows }));
	return { t, write: (b: Uint8Array) => written(t, input.bytes(b)) };
};

/** What is on screen, and where the cursor is. */
const screen = (t: Term): string => {
	const b = t.buffer.active;
	const lines: string[] = [];
	for (let y = 0; y < t.rows; y++) lines.push(b.getLine(b.baseY + y)?.translateToString(false) ?? '');
	return `${lines.join('|')} @${b.cursorX},${b.cursorY}`;
};

describe('CsiClamp', () => {
	const size = { cols: 80, rows: 24 };
	const clamp = () => new CsiClamp(() => size);

	it('cuts the count of costly sequences, in both CSI forms', () => {
		const lim = lineLimit(size);
		for (const f of ['S', 'T', 'L', 'M', 'I', 'Z']) {
			assert.equal(clamp().filter(`a\x1b[999999999${f}b`), `a\x1b[${lim}${f}b`);
			assert.equal(clamp().filter(`\x9b999999999${f}`), `\x9b${lim}${f}`);
		}
		assert.equal(clamp().filter(`x\x1b[999999999b`), `x\x1b[${repCount(999999999, size)}b`);
		assert.ok(repCount(999999999, size) < 80 * 26 + 80);
	});

	it('keeps sub-parameters and the rest, and leaves small counts and other sequences alone', () => {
		assert.equal(clamp().filter('\x1b[999999999:5;7S'), `\x1b[${lineLimit(size)}:5;7S`);
		for (const s of ['\x1b[5S', '\x1b[S', '\x1b[;5S', '\x1b[?999999999S', '\x1b[999999999 @', '\x1b[38;2;1;2;3m', '\x1b[999999999H', '\x1b]0;999999999S\x07']) {
			assert.equal(clamp().filter(s), s, JSON.stringify(s));
		}
	});

	it('follows a sequence split between writes', () => {
		const c = clamp();
		assert.equal(c.filter('ab\x1b'), 'ab\x1b');
		assert.equal(c.filter('[99'), '[');
		assert.equal(c.filter('99999'), '');
		assert.equal(c.filter('9S!'), `${lineLimit(size)}S!`);
	});

	it('lets C0 controls in a sequence go first, as the terminal carries them out there', () => {
		assert.equal(clamp().filter('\x1b[99\n9999999S'), `\x1b[\n${lineLimit(size)}S`);
	});

	it('gives back what it held when the sequence is cancelled', () => {
		assert.equal(clamp().filter('\x1b[999999999\x18S'), '\x1b[999999999\x18S');
		assert.equal(clamp().filter('\x1b[999999999éS'), '\x1b[999999999éS');
		assert.equal(clamp().filter('\x1b[999999999\x1b[999999999S'), `\x1b[999999999\x1b[${lineLimit(size)}S`);
		assert.equal(clamp().filter('\x1b[12?999999999S'), '\x1b[12?999999999S');
	});

	it('keeps endless parameters short, with their values', () => {
		const c = clamp();
		let out = c.filter('\x1b[');
		for (let i = 0; i < 1000; i++) out += c.filter('0'.repeat(100));
		out += c.filter('5;0000000000000000000000000007S');
		assert.ok(out.length < 1200, String(out.length));
		assert.equal(out.replace(/(?<=[[;:])0+(?=\d)/g, ''), '\x1b[5;7S');
	});
});

describe('repCount', () => {
	it('keeps small counts, and the remainder of large ones', () => {
		const s = { cols: 9, rows: 5 };
		assert.equal(repCount(10, s), 10);
		const cut = repCount(1_000_000, s);
		assert.ok(cut < 9 * 7 + 36 + 1);
		assert.equal((1_000_000 - cut) % 9, 0);
		assert.equal((1_000_000 - cut) % 4, 0);
	});
});

// The seconds a sequence may take; without the guard ESC[999999999S takes many minutes.
const BOUND_MS = 1500;

describe('the guarded terminal', () => {
	it('gets through every CSI final byte with huge counts, in both forms, quickly', async () => {
		const prefixes = ['', '?', '>', '='];
		const intermediates = ['', ' ', '\'', '$', '"', '!'];
		const counts = ['999999999', '2147483647', '99999999999999999999', '999999999:999999999', '999999999;999999999'];
		const intros = ['\x1b[', '\x9b'];
		let slowest = { ms: 0, seq: '' };
		for (let f = 0x40; f <= 0x7e; f++) {
			const { t, write } = guarded(120, 40);
			await write(utf8('x'.repeat(500)));
			for (const intro of intros) {
				// Every prefix, intermediate and count of this final byte at once: each alone takes minutes unguarded.
				let seq = '';
				for (const p of prefixes) {
					for (const i of intermediates) {
						for (const n of counts) seq += `x${intro}${p}${n}${i}${String.fromCharCode(f)}`;
					}
				}
				const start = performance.now();
				await write(utf8(seq));
				const ms = performance.now() - start;
				if (ms > slowest.ms) slowest = { ms, seq: `${JSON.stringify(intro)} ${String.fromCharCode(f)}` };
				assert.ok(ms < BOUND_MS, `${JSON.stringify(intro)} ${String.fromCharCode(f)} took ${ms} ms`);
			}
			// Leave the alternate screen and modes that change nothing for the next round.
			t.dispose();
		}
		assert.ok(slowest.ms < BOUND_MS, JSON.stringify(slowest));
	});

	it('drops absurd counts that get past the input (written straight to the terminal)', async () => {
		const t = new Terminal({ cols: 80, rows: 24, allowProposedApi: true });
		guardTerminal(t);
		for (const f of ['S', 'T', 'L', 'M', 'I', 'Z', 'b']) {
			const start = performance.now();
			await written(t, `x\x1b[999999999${f}\x9b999999999${f}`);
			assert.ok(performance.now() - start < BOUND_MS, f);
		}
		// Counts up to the backstop still work.
		await written(t, `\x1b[H\x1b[2Jtop\x1b[${BACKSTOP_LINES}S`);
		assert.equal(t.buffer.active.getLine(0)?.translateToString(true), '');
	});

	it('shows the same screen as the terminal without the guard', async () => {
		// Small screens, so that the counts below are far past what they hold; the plain terminal can still run them.
		let seed = 7;
		const random = (n: number) => {
			seed = (seed * 1103515245 + 12345) & 0x7fffffff;
			return seed % n;
		};
		const counts = ['', '1', '5', '50', '999', '12345', '0'];
		const parts = [
			'ab', 'x', '中', 'é', ' ', '\r\n', '\n', '\r', '\t', '\x1b[H', '\x1b[3;4H', '\x1b[2;4r', '\x1b[r', '\x1b[?6h', '\x1b[?6l',
			'\x1b[4h', '\x1b[4l', '\x1b[?7l', '\x1b[?7h', '\x1b[44m', '\x1b[0m', '\x1bH', '\x1b[3g', '\x18', '\x1b[', '9', ';', ':',
		];
		const finals = ['S', 'T', 'L', 'M', 'I', 'Z', 'b'];
		for (const [cols, rows] of [[9, 5], [10, 4], [7, 3]] as const) {
			for (let round = 0; round < 40; round++) {
				let text = '';
				for (let k = 0; k < 30; k++) {
					if (random(3) === 0) {
						text += `${random(2) ? '\x1b[' : '\x9b'}${counts[random(counts.length)]}${random(5) === 0 ? ':2' : ''}${finals[random(finals.length)]}`;
					}
					else {
						text += parts[random(parts.length)];
					}
				}
				const bytes = utf8(text);
				const plain = new Terminal({ cols, rows, scrollback: 50, allowProposedApi: true });
				const safe = guarded(cols, rows);
				// The same bytes, cut in different places.
				let at = 0;
				const writes: Promise<void>[] = [];
				while (at < bytes.length) {
					const end = Math.min(bytes.length, at + 1 + random(8));
					writes.push(safe.write(bytes.subarray(at, end)));
					at = end;
				}
				await Promise.all(writes);
				await written(plain, bytes);
				assert.equal(screen(safe.t), screen(plain), `${cols}x${rows} ${JSON.stringify(text)}`);
				plain.dispose();
				safe.t.dispose();
			}
		}
	});

	it('shows invalid UTF-8 as xterm.js does (it drops it), also split between writes', async () => {
		let seed = 11;
		const random = (n: number) => {
			seed = (seed * 1103515245 + 12345) & 0x7fffffff;
			return seed % n;
		};
		const pieces = [
			[0x61], [0xc3, 0xa9], [0xe4, 0xb8, 0xad], [0xf0, 0x9f, 0x98, 0x80], [0xff], [0xfe], [0x80], [0xbf], [0xc3], [0xe4, 0xb8],
			[0xf0, 0x9f], [0xc0, 0xaf], [0xe0, 0x80, 0xaf], [0xed, 0xa0, 0x80], [0xef, 0xbb, 0xbf], [0xf4, 0x90, 0x80, 0x80], [0x0d, 0x0a],
			[0xc2, 0x9b, 0x32, 0x53], [0x1b, 0x5b, 0x48],
		];
		for (let round = 0; round < 60; round++) {
			const bytes: number[] = [];
			for (let k = 0; k < 40; k++) bytes.push(...pieces[random(pieces.length)]!);
			const data = new Uint8Array(bytes);
			const plain = new Terminal({ cols: 20, rows: 6, scrollback: 50, allowProposedApi: true });
			const safe = guarded(20, 6);
			// The same writes to both: xterm.js's decoder itself depends on where the bytes are cut.
			let at = 0;
			const writes: Promise<void>[] = [];
			while (at < data.length) {
				const end = Math.min(data.length, at + 1 + random(5));
				writes.push(safe.write(data.subarray(at, end)), written(plain, data.subarray(at, end)));
				at = end;
			}
			await Promise.all(writes);
			assert.equal(screen(safe.t), screen(plain), JSON.stringify(bytes));
			plain.dispose();
			safe.t.dispose();
		}
	});

	it('decodes a character split between writes, and C1 CSI split between writes', async () => {
		const { t, write } = guarded(20, 3);
		const e = utf8('é');
		await write(e.subarray(0, 1));
		await write(e.subarray(1));
		const csi = utf8('\x9b999999999S');
		const start = performance.now();
		await write(csi.subarray(0, 1));
		await write(csi.subarray(1));
		assert.ok(performance.now() - start < BOUND_MS);
		assert.equal(t.buffer.active.getLine(0)?.translateToString(true), '');
	});
});

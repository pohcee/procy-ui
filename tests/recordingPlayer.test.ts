import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import xterm from '@xterm/xterm';
import serialize from '@xterm/addon-serialize';
import {
	AHEAD_PAGES, BATCH_BYTES, IDLE_CAP_MS, MAX_COLS, MAX_ROWS, RecordingPlayer,
	type PlayerClock, type PlayerTerminal, type RecordingSource, type ScreenSnapshot,
} from '../utils/recordingPlayer.ts';
import { createReplayTerminal, ReplayScreen, type ReplayTerminal } from '../utils/replayTerminal.ts';
import type { EventsPage, RecordingEvent } from '../utils/recordings.ts';

const { Terminal } = xterm;
const { SerializeAddon } = serialize;
const bytes = (s: string) => new TextEncoder().encode(s);
const out = (t: number, s: string | Uint8Array): RecordingEvent => ({ t, o: typeof s === 'string' ? bytes(s) : s });
/** Lets answers from the source arrive. */
const tick = () => new Promise(done => setImmediate(done));

class FakeClock implements PlayerClock {
	time = 0;
	private timers: { id: number; at: number; fn: () => void }[] = [];
	private next = 1;
	now = () => this.time;
	setTimeout = (fn: () => void, ms: number) => {
		this.timers.push({ id: this.next, at: this.time + ms, fn });
		return this.next++;
	};

	clearTimeout = (id: unknown) => {
		this.timers = this.timers.filter(t => t.id !== id);
	};

	advance(ms: number) {
		const end = this.time + ms;
		for (;;) {
			const due = this.timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
			if (!due) break;
			this.timers = this.timers.filter(t => t !== due);
			this.time = Math.max(this.time, due.at);
			due.fn();
		}
		this.time = end;
	}
}

/** Records what the player does, in order. `deferFlush`: flush answers when the test says so. */
class FakeTerminal implements PlayerTerminal {
	log: string[] = [];
	decoder = new TextDecoder();
	text = '';
	cols = 0;
	rows = 0;
	bytes = 0;
	flushes: (() => void)[] = [];
	deferFlush = false;
	write(data: Uint8Array) {
		const s = this.decoder.decode(data, { stream: true });
		this.text += s;
		this.bytes += data.length;
		this.log.push(`w:${s.length > 20 ? `${s.slice(0, 20)}…` : s}`);
	}

	resize(cols: number, rows: number) {
		this.cols = cols;
		this.rows = rows;
		this.log.push(`r:${cols}x${rows}`);
	}

	reset() {
		this.text = '';
		this.decoder = new TextDecoder();
		this.log.push('reset');
	}

	flush(done: () => void) {
		if (this.deferFlush) this.flushes.push(done);
		else done();
	}

	answerFlushes() {
		const f = this.flushes;
		this.flushes = [];
		f.forEach(done => done());
	}

	snapshot(): ScreenSnapshot {
		return { cols: this.cols, rows: this.rows, data: this.text };
	}

	restore(s: ScreenSnapshot) {
		this.reset();
		this.resize(s.cols, s.rows);
		this.text = s.data;
		this.log.push(`restore:${s.data.length}`);
	}
}

/** Pages of events, each starting where the previous one's `next` says. `hold`: answers wait for release(). */
class FakeSource implements RecordingSource {
	asked: number[] = [];
	held: (() => void)[] = [];
	hold = false;
	fail = 0;
	private readonly pages = new Map<number, EventsPage>();
	constructor(pages: RecordingEvent[][]) {
		pages.forEach((events, i) => this.pages.set(i * 10, { events, next: i < pages.length - 1 ? (i + 1) * 10 : null, done: i === pages.length - 1 }));
	}

	events(from: number): Promise<EventsPage> {
		this.asked.push(from);
		if (this.fail > 0) {
			this.fail--;
			return Promise.reject(new Error('offline'));
		}
		const page = this.pages.get(from) ?? { events: [], next: null, done: true };
		if (!this.hold) return Promise.resolve(page);
		return new Promise(done => this.held.push(() => done(page)));
	}

	release() {
		const h = this.held;
		this.held = [];
		h.forEach(done => done());
	}
}

interface SetupOptions { cols?: number; rows?: number; snapshotEveryBytes?: number; durationMs?: number; index?: { seq: number; t: number }[] }

const setup = async (pages: RecordingEvent[][], options: SetupOptions = {}) => {
	const clock = new FakeClock();
	const terminal = new FakeTerminal();
	const source = new FakeSource(pages);
	const player = new RecordingPlayer({
		terminal, source, clock, cols: options.cols ?? 80, rows: options.rows ?? 24,
		snapshotEveryBytes: options.snapshotEveryBytes, durationMs: options.durationMs, index: options.index,
	});
	for (let i = 0; i < 5; i++) await tick();
	return { clock, terminal, source, player };
};

describe('RecordingPlayer', () => {
	it('starts at the recording’s size and plays the output in order, in time', async () => {
		const { clock, terminal, player } = await setup([[out(0, 'a'), out(100, 'b'), { t: 150, cols: 120, rows: 40 }, out(300, 'c')]]);
		// The screen at 0:00 shows what was there at once.
		assert.deepEqual(terminal.log, ['r:80x24', 'w:a']);
		player.play();
		assert.deepEqual(terminal.log, ['r:80x24', 'w:a']);
		clock.advance(99);
		assert.equal(terminal.text, 'a');
		clock.advance(1);
		assert.equal(terminal.text, 'ab');
		clock.advance(50);
		assert.deepEqual(terminal.log.at(-1), 'r:120x40');
		clock.advance(150);
		assert.deepEqual(terminal.log, ['r:80x24', 'w:a', 'w:b', 'r:120x40', 'w:c']);
		assert.equal(player.ended, true);
		assert.equal(player.playing, false);
	});

	it('plays faster', async () => {
		const { clock, terminal, player } = await setup([[out(0, 'a'), out(800, 'b')]]);
		player.setSpeed(8);
		player.play();
		clock.advance(100);
		assert.equal(terminal.text, 'ab');
	});

	it('shortens long pauses, and can keep them', async () => {
		const { clock, terminal, player } = await setup([[out(0, 'a'), out(60_000, 'b')]]);
		player.play();
		clock.advance(IDLE_CAP_MS);
		assert.equal(terminal.text, 'ab');

		const kept = await setup([[out(0, 'a'), out(60_000, 'b')]]);
		kept.player.skipIdle = false;
		kept.player.play();
		kept.clock.advance(IDLE_CAP_MS);
		assert.equal(kept.terminal.text, 'a');
		kept.clock.advance(60_000);
		assert.equal(kept.terminal.text, 'ab');
	});

	it('pauses and goes on where it was', async () => {
		const { clock, terminal, player } = await setup([[out(0, 'a'), out(1000, 'b')]]);
		player.play();
		clock.advance(500);
		player.pause();
		assert.ok(Math.abs(player.position() - 500) < 1);
		clock.advance(5000);
		assert.equal(terminal.text, 'a');
		player.play();
		clock.advance(499);
		assert.equal(terminal.text, 'a');
		clock.advance(1);
		assert.equal(terminal.text, 'ab');
	});

	it('seeks forward by writing what comes before, and back by starting over when it has no snapshot', async () => {
		const { terminal, player } = await setup([[out(0, 'a'), { t: 10, cols: 100, rows: 30 }, out(500, 'b'), out(900, 'c')]]);
		player.seek(600);
		assert.equal(terminal.text, 'ab');
		assert.equal(player.position(), 600);
		assert.equal(player.seeking, false);
		player.seek(200);
		assert.equal(terminal.text, 'a');
		assert.deepEqual(terminal.log.slice(-4), ['reset', 'r:80x24', 'w:a', 'r:100x30']);
	});

	it('waits for more of the recording, then goes on', async () => {
		const clock = new FakeClock();
		const terminal = new FakeTerminal();
		const source = new FakeSource([[out(0, 'a')], [out(1200, 'b')]]);
		source.hold = true;
		const player = new RecordingPlayer({ terminal, source, clock, cols: 80, rows: 24 });
		source.release();
		await tick();
		player.play();
		clock.advance(1000);
		await tick();
		assert.equal(player.waiting, true);
		assert.equal(player.ended, false);
		source.release();
		await tick();
		clock.advance(1200);
		assert.equal(terminal.text, 'ab');
		assert.equal(player.ended, true);
	});

	it('plays again from the start once ended', async () => {
		const { clock, terminal, player } = await setup([[out(0, 'a'), out(10, 'b')]]);
		player.play();
		clock.advance(10);
		assert.equal(player.ended, true);
		player.play();
		assert.equal(terminal.log.includes('reset'), true);
		clock.advance(10);
		assert.equal(terminal.text, 'ab');
	});

	it('refuses sizes no terminal has, and cuts large ones', async () => {
		const { terminal, player } = await setup([[{ t: 1, cols: 100_000, rows: 100_000 }, out(2, 'x'), { t: 3, cols: 0, rows: 10 }, out(4, 'y')]]);
		assert.equal(player.sizeCut, false);
		player.seek(10);
		assert.deepEqual(terminal.log, ['r:80x24', `r:${MAX_COLS}x${MAX_ROWS}`, 'w:x', 'w:y']);
		assert.equal(player.sizeCut, true);

		const big = await setup([[out(0, 'x')]], { cols: 2000, rows: 1000 });
		assert.deepEqual(big.terminal.log, [`r:${MAX_COLS}x${MAX_ROWS}`, 'w:x']);
		assert.equal(big.player.sizeCut, true);
	});

	it('applies only the last of size changes with no output between', async () => {
		const resizes: RecordingEvent[] = Array.from({ length: 50_000 }, (_, i) => ({ t: 1 + i / 1000, cols: 40 + (i % 50), rows: 10 }));
		const { terminal, player } = await setup([[out(0, 'a'), ...resizes, { t: 60, cols: 90, rows: 20 }, out(61, 'b')]]);
		player.seek(100);
		assert.deepEqual(terminal.log, ['r:80x24', 'w:a', 'r:90x20', 'w:b']);
	});

	it('writes bytes as they are, so a character split between events comes out whole', async () => {
		const e = bytes('é');
		const { clock, terminal, player } = await setup([[out(0, e.subarray(0, 1)), out(5, e.subarray(1))]]);
		player.play();
		clock.advance(5);
		assert.equal(terminal.text, 'é');
	});

	it('takes a page with more events than an array can spread', async () => {
		const many = Array.from({ length: 200_000 }, (_, i) => out(i, 'x'));
		const { terminal, player } = await setup([many]);
		player.seek(1_000_000);
		assert.equal(terminal.text.length, 200_000);
		assert.equal(player.duration, 199_999);
	});

	it('keeps only a few pages in memory and drops those played', async () => {
		const pages = Array.from({ length: 30 }, (_, p) => Array.from({ length: 100 }, (_, i) => out(p * 1000 + i * 10, 'x')));
		const { source, terminal, player } = await setup(pages);
		let most = player.pagesHeld;
		const ask = source.events.bind(source);
		source.events = (from: number) => {
			most = Math.max(most, player.pagesHeld);
			return ask(from);
		};
		for (let i = 0; i < 40; i++) {
			player.seek(1000 * i);
			await tick();
			most = Math.max(most, player.pagesHeld);
		}
		assert.ok(most <= 1 + AHEAD_PAGES, `held ${most} pages`);
		assert.equal(player.complete, true);
		assert.equal(terminal.text.length, 3000);
	});

	it('seeks back from the nearest snapshot, loading only from its page', async () => {
		const pages = Array.from({ length: 6 }, (_, p) => Array.from({ length: 10 }, (_, i) => out(p * 1000 + i * 100, `${p}${i} `)));
		const { source, terminal, player } = await setup(pages, { snapshotEveryBytes: 30 });
		for (let i = 0; i < 10; i++) {
			player.seek(Infinity);
			await tick();
		}
		assert.equal(player.complete, true);
		assert.ok(player.snapshotCount > 2);
		const full = terminal.text;
		assert.ok(full.endsWith('59 '));
		source.asked = [];
		player.seek(3450);
		for (let i = 0; i < 10; i++) await tick();
		const restore = terminal.log.findLast(l => l.startsWith('restore') || l === 'reset');
		assert.match(restore ?? '', /^restore/);
		// Never back to the start.
		assert.ok(!source.asked.includes(0), JSON.stringify(source.asked));
		assert.equal(terminal.text, full.slice(0, full.indexOf('34 ') + 3));
	});

	it('writes a long jump in batches, waiting for the terminal, and a new seek stops it', async () => {
		const chunk = 'y'.repeat(64 * 1024);
		const { terminal, player } = await setup([Array.from({ length: 40 }, (_, i) => out(i, chunk))]);
		terminal.deferFlush = true;
		player.seek(39);
		assert.ok(terminal.bytes <= BATCH_BYTES + chunk.length, String(terminal.bytes));
		assert.equal(player.seeking, true);
		player.seek(0);
		// The old wait doesn't go on writing.
		terminal.answerFlushes();
		assert.equal(terminal.text, chunk);
		assert.equal(player.seeking, false);
		player.seek(39);
		while (terminal.flushes.length) terminal.answerFlushes();
		assert.equal(terminal.text.length, chunk.length * 40);
		assert.equal(player.seeking, false);
	});

	it('knows the length from the index before it is loaded', async () => {
		const { player } = await setup([[out(0, 'a')]], { index: [{ seq: 0, t: 0 }, { seq: 1, t: 90_000 }] });
		assert.equal(player.duration, 90_000);
	});

	it('says when loading fails, and tries again', async () => {
		const clock = new FakeClock();
		const terminal = new FakeTerminal();
		const source = new FakeSource([[out(0, 'a')], [out(5, 'b')]]);
		source.fail = 1;
		const player = new RecordingPlayer({ terminal, source, clock, cols: 80, rows: 24 });
		await tick();
		assert.equal(player.error, 'offline');
		player.retry();
		for (let i = 0; i < 5; i++) await tick();
		player.seek(10);
		assert.equal(terminal.text, 'ab');
		assert.equal(player.error, '');
	});
});

// ---- the real xterm.js, as the replay page sets it up ----

const line = (t: ReplayTerminal, y = 0) => t.buffer.active.getLine(y)?.translateToString(true) ?? '';
const flushed = (s: ReplayScreen) => new Promise<void>(done => s.flush(done));
const screenOf = (t: ReplayTerminal) => {
	const b = t.buffer.active;
	const lines: string[] = [];
	for (let y = 0; y < t.rows; y++) lines.push(b.getLine(b.baseY + y)?.translateToString(false) ?? '');
	return `${t.cols}x${t.rows} ${lines.join('|')} @${b.cursorX},${b.cursorY}`;
};

describe('the replay terminal', () => {
	const g = globalThis as Record<string, unknown>;
	const saved: Record<string, unknown> = {};
	let opened: unknown[];
	let copied: string[];
	beforeEach(() => {
		for (const k of ['window', 'document', 'navigator']) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
		opened = [];
		copied = [];
		const doc = { title: 'Replay' };
		Object.defineProperty(globalThis, 'document', { value: doc, configurable: true, writable: true });
		Object.defineProperty(globalThis, 'window', { value: { open: (...a: unknown[]) => opened.push(a), document: doc }, configurable: true, writable: true });
		Object.defineProperty(globalThis, 'navigator', {
			value: { clipboard: { writeText: async (s: string) => void copied.push(s) } }, configurable: true, writable: true,
		});
	});
	afterEach(() => {
		for (const k of ['window', 'document', 'navigator']) {
			if (saved[k]) Object.defineProperty(globalThis, k, saved[k] as PropertyDescriptor);
			else Reflect.deleteProperty(g, k);
		}
	});

	it('has input switched off', () => {
		const t = createReplayTerminal(Terminal, { cols: 80, rows: 24 });
		assert.equal(t.options.disableStdin, true);
	});

	it('decodes a character split between writes', async () => {
		const t = createReplayTerminal(Terminal, { cols: 80, rows: 24 });
		const screen = new ReplayScreen(t);
		const e = bytes('é');
		screen.write(e.subarray(0, 1));
		screen.write(e.subarray(1));
		await flushed(screen);
		assert.equal(line(t), 'é');
	});

	it('opens no link, copies nothing and changes no title, whatever the output says, also after a snapshot', async () => {
		const t = createReplayTerminal(Terminal, { cols: 80, rows: 24 });
		const screen = new ReplayScreen(t, SerializeAddon);
		let titles = 0;
		t.onTitleChange(() => titles++);
		screen.write(bytes('\x1b]8;;https://example.com/x\x07click\x1b]8;;\x07 '));
		screen.write(bytes(`\x1b]52;c;${Buffer.from('stolen').toString('base64')}\x07`));
		screen.write(bytes('\x1b]0;evil title\x07\x1b]2;evil 2\x07\x1b]1;icon\x07'));
		screen.write(bytes('\x07')); // bell
		await flushed(screen);
		const snap = screen.snapshot()!;
		assert.ok(!snap.data.includes('\x1b]'), 'no OSC in a snapshot');
		screen.restore(snap);
		await flushed(screen);
		const handler = t.options.linkHandler;
		handler?.activate({} as MouseEvent, 'https://example.com/x', { start: { x: 1, y: 1 }, end: { x: 5, y: 1 } });
		assert.deepEqual(opened, []);
		assert.deepEqual(copied, []);
		assert.equal((globalThis as { document: { title: string } }).document.title, 'Replay');
		assert.equal(titles, 0);
		assert.ok(line(t).startsWith('click'));
	});

	it('cuts huge counts, in both CSI forms', async () => {
		const t = createReplayTerminal(Terminal, { cols: 80, rows: 24 });
		const screen = new ReplayScreen(t);
		const start = performance.now();
		screen.write(bytes('top\x1b[999999999S\x9b999999999Tx\x1b[999999999b\x1b[999999999L\x9b999999999Z'));
		await flushed(screen);
		assert.ok(performance.now() - start < 2000);
	});

	it('applies size changes in order with the output', async () => {
		const t = createReplayTerminal(Terminal, { cols: 20, rows: 5 });
		const screen = new ReplayScreen(t);
		screen.write(bytes('a'.repeat(30)));
		screen.resize(40, 5);
		screen.write(bytes('\r\n'));
		screen.write(bytes('b'.repeat(30)));
		await flushed(screen);
		// The a's wrapped at 20 columns, the b's fit on a 40-column line.
		assert.equal(line(t, 0), 'a'.repeat(20));
		assert.equal(line(t, 2), 'b'.repeat(30));
	});

	it('shows the same screen after a seek back through a snapshot as when played from the start', async () => {
		const events: RecordingEvent[] = [];
		for (let i = 0; i < 200; i++) {
			events.push(out(i * 10, `\x1b[3${i % 8}mline ${i}\x1b[0m ${'·'.repeat(i % 13)}\r\n`));
			if (i === 80) events.push({ t: i * 10 + 1, cols: 50, rows: 12 });
			if (i % 50 === 25) events.push(out(i * 10 + 2, '\x1b[2J\x1b[Hcleared\r\n'));
		}
		const pages = [events.slice(0, 70), events.slice(70, 140), events.slice(140)];
		const make = () => {
			const t = createReplayTerminal(Terminal, { cols: 60, rows: 10 });
			const screen = new ReplayScreen(t, SerializeAddon);
			const source = new FakeSource(pages);
			const player = new RecordingPlayer({ terminal: screen, source, cols: 60, rows: 10, snapshotEveryBytes: 500 });
			return { t, screen, player, source };
		};
		const settle = async (s: ReplayScreen) => {
			for (let i = 0; i < 20; i++) {
				await tick();
				await flushed(s);
			}
		};

		const a = make();
		await settle(a.screen);
		a.player.seek(Infinity);
		await settle(a.screen);
		a.player.seek(Infinity);
		await settle(a.screen);
		assert.equal(a.player.complete, true);
		assert.ok(a.player.snapshotCount > 2);
		a.source.asked = [];
		a.player.seek(1234);
		await settle(a.screen);
		assert.ok(!a.source.asked.includes(0), JSON.stringify(a.source.asked));

		const b = make();
		await settle(b.screen);
		b.player.seek(1234);
		await settle(b.screen);
		assert.equal(screenOf(a.t), screenOf(b.t));
		assert.match(screenOf(a.t), /line 123/);
	});
});

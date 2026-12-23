import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import xterm from '@xterm/xterm';
import { IDLE_CAP_MS, RecordingPlayer, type PlayerClock, type PlayerTerminal } from '../utils/recordingPlayer.ts';
import { createReplayTerminal, type ReplayTerminal } from '../utils/replayTerminal.ts';
import type { RecordingEvent } from '../utils/recordings.ts';

const { Terminal } = xterm;
const bytes = (s: string) => new TextEncoder().encode(s);
const out = (t: number, s: string | Uint8Array): RecordingEvent => ({ t, o: typeof s === 'string' ? bytes(s) : s });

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

/** Records what the player does, in order. */
class FakeTerminal implements PlayerTerminal {
	log: string[] = [];
	decoder = new TextDecoder();
	text = '';
	write(data: Uint8Array) {
		const s = this.decoder.decode(data, { stream: true });
		this.text += s;
		this.log.push(`w:${s}`);
	}

	resize(cols: number, rows: number) {
		this.log.push(`r:${cols}x${rows}`);
	}

	reset() {
		this.text = '';
		this.decoder = new TextDecoder();
		this.log.push('reset');
	}
}

const setup = (events: RecordingEvent[], done = true) => {
	const clock = new FakeClock();
	const terminal = new FakeTerminal();
	const player = new RecordingPlayer({ terminal, cols: 80, rows: 24, clock });
	player.append(events, done);
	return { clock, terminal, player };
};

describe('RecordingPlayer', () => {
	it('starts at the recording’s size and plays the output in order, in time', () => {
		const { clock, terminal, player } = setup([out(0, 'a'), out(100, 'b'), { t: 150, cols: 120, rows: 40 }, out(300, 'c')]);
		assert.deepEqual(terminal.log, ['r:80x24']);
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

	it('plays faster', () => {
		const { clock, terminal, player } = setup([out(0, 'a'), out(800, 'b')]);
		player.setSpeed(8);
		player.play();
		clock.advance(100);
		assert.equal(terminal.text, 'ab');
	});

	it('shortens long pauses, and can keep them', () => {
		const { clock, terminal, player } = setup([out(0, 'a'), out(60_000, 'b')]);
		player.play();
		clock.advance(IDLE_CAP_MS);
		assert.equal(terminal.text, 'ab');

		const kept = setup([out(0, 'a'), out(60_000, 'b')]);
		kept.player.skipIdle = false;
		kept.player.play();
		kept.clock.advance(IDLE_CAP_MS);
		assert.equal(kept.terminal.text, 'a');
		kept.clock.advance(60_000);
		assert.equal(kept.terminal.text, 'ab');
	});

	it('pauses and goes on where it was', () => {
		const { clock, terminal, player } = setup([out(0, 'a'), out(1000, 'b')]);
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

	it('seeks forward by writing what comes before, and back by starting over', () => {
		const { terminal, player } = setup([out(0, 'a'), { t: 10, cols: 100, rows: 30 }, out(500, 'b'), out(900, 'c')]);
		player.seek(600);
		assert.equal(terminal.text, 'ab');
		assert.equal(player.position(), 600);
		player.seek(200);
		assert.equal(terminal.text, 'a');
		assert.deepEqual(terminal.log.slice(-4), ['reset', 'r:80x24', 'w:a', 'r:100x30']);
	});

	it('waits for more of the recording, then goes on', () => {
		const { clock, terminal, player } = setup([out(0, 'a')], false);
		player.play();
		clock.advance(1000);
		assert.equal(player.waiting, true);
		assert.equal(player.ended, false);
		player.append([out(1200, 'b')], true);
		clock.advance(1200);
		assert.equal(terminal.text, 'ab');
		assert.equal(player.ended, true);
	});

	it('plays again from the start once ended', () => {
		const { clock, terminal, player } = setup([out(0, 'a'), out(10, 'b')]);
		player.play();
		clock.advance(10);
		assert.equal(player.ended, true);
		player.play();
		assert.equal(terminal.log.includes('reset'), true);
		clock.advance(10);
		assert.equal(terminal.text, 'ab');
	});

	it('refuses sizes no terminal has', () => {
		const { terminal, player } = setup([{ t: 0, cols: 100_000, rows: 100_000 }, { t: 1, cols: 0, rows: 10 }, out(2, 'x')]);
		player.seek(10);
		assert.deepEqual(terminal.log, ['r:80x24', 'r:1000x500', 'w:x']);
	});

	it('writes bytes as they are, so a character split between events comes out whole', () => {
		const e = bytes('é');
		const { clock, terminal, player } = setup([out(0, e.subarray(0, 1)), out(5, e.subarray(1))]);
		player.play();
		clock.advance(5);
		assert.equal(terminal.text, 'é');
	});
});

// ---- the real xterm.js, as the replay page sets it up ----

const written = (t: ReplayTerminal, data: Uint8Array | string) => new Promise<void>(done => t.write(data, done));
const line = (t: ReplayTerminal, y = 0) => t.buffer.active.getLine(y)?.translateToString(true) ?? '';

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
		const e = bytes('é');
		await written(t, e.subarray(0, 1));
		await written(t, e.subarray(1));
		assert.equal(line(t), 'é');
	});

	it('opens no link, copies nothing and changes no title, whatever the output says', async () => {
		const t = createReplayTerminal(Terminal, { cols: 80, rows: 24 });
		let titles = 0;
		t.onTitleChange(() => titles++);
		await written(t, bytes('\x1b]8;;https://example.com/x\x07click\x1b]8;;\x07 '));
		await written(t, bytes(`\x1b]52;c;${Buffer.from('stolen').toString('base64')}\x07`));
		await written(t, bytes('\x1b]0;evil title\x07\x1b]2;evil 2\x07\x1b]1;icon\x07'));
		await written(t, bytes('\x07')); // bell
		const handler = t.options.linkHandler;
		handler?.activate({} as MouseEvent, 'https://example.com/x', { start: { x: 1, y: 1 }, end: { x: 5, y: 1 } });
		assert.deepEqual(opened, []);
		assert.deepEqual(copied, []);
		assert.equal((globalThis as { document: { title: string } }).document.title, 'Replay');
		assert.equal(titles, 0);
		assert.ok(line(t).startsWith('click'));
	});
});

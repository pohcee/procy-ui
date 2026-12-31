import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULT_DESKTOP, DEFAULT_TERMINAL, createSaveQueue, desktopFromOldFields, fixedSize, parseDesktop, localValuesToCopy, mergePatches, overlayPatch, parseCommandHistory, parsePreferences,
	parseTerminal, withCurrent, type PreferencesPatch, type SaveState,
} from '../utils/preferences.ts';

describe('parseTerminal', () => {
	it('fills in the defaults', () => {
		assert.deepEqual(parseTerminal(null), {
			font_size: 14, colors: 'match', cursor: 'block', cursor_blink: true, scrollback: 5000, copy_on_select: false, screen_reader: false,
		});
		assert.deepEqual(parseTerminal({ font_size: 18 }), { ...DEFAULT_TERMINAL, font_size: 18 });
	});
	it('keeps valid values and replaces unusable ones', () => {
		const t = { font_size: 11, colors: 'dark', cursor: 'bar', cursor_blink: false, scrollback: 0, copy_on_select: true, screen_reader: true };
		assert.deepEqual(parseTerminal(t), t);
		assert.deepEqual(
			parseTerminal({ font_size: 'big', colors: 3, cursor: 'spinner', cursor_blink: 'no', scrollback: -5, copy_on_select: 1, screen_reader: 'on' }),
			DEFAULT_TERMINAL,
		);
		assert.equal(parseTerminal({ font_size: 1000 }).font_size, 14);
	});
	it('gives a new object each time', () => {
		parseTerminal(null).font_size = 99;
		assert.equal(parseTerminal(null).font_size, 14);
	});
});

describe('parseCommandHistory', () => {
	it('accepts whole numbers from 0 to 200', () => {
		assert.equal(parseCommandHistory(0), 0);
		assert.equal(parseCommandHistory('75'), 75);
		assert.equal(parseCommandHistory(200), 200);
	});
	it('refuses everything else', () => {
		for (const bad of ['', ' ', null, undefined, 201, -1, 1.5, 'x', true]) assert.equal(parseCommandHistory(bad), null);
	});
});

describe('parsePreferences', () => {
	it('reads the document, with defaults for missing and unusable keys', () => {
		assert.deepEqual(parsePreferences({}), { theme: 'auto', language: 'auto', command_history: 50, terminal: DEFAULT_TERMINAL, desktop: DEFAULT_DESKTOP, closed_sections: [] });
		assert.deepEqual(parsePreferences({ theme: 'dark', command_history: 10, terminal: { font_size: 16 }, desktop: { sound: true }, other: 1 }), {
			theme: 'dark', language: 'auto', command_history: 10, terminal: { ...DEFAULT_TERMINAL, font_size: 16 }, desktop: { ...DEFAULT_DESKTOP, sound: true }, closed_sections: [],
		});
		assert.equal(parsePreferences({ theme: 'pink' }).theme, 'auto');
		assert.equal(parsePreferences({ language: 'pt-BR' }).language, 'pt-BR');
		for (const language of ['nl', 7, null, '']) assert.equal(parsePreferences({ language }).language, 'auto');
		assert.equal(parsePreferences('nonsense').command_history, 50);
	});
});

describe('patches', () => {
	it('merge with the later one winning, terminal field by field', () => {
		assert.deepEqual(
			mergePatches({ theme: 'dark', terminal: { font_size: 12, cursor: 'bar' } }, { terminal: { font_size: 13 } }),
			{ theme: 'dark', terminal: { font_size: 13, cursor: 'bar' } },
		);
	});
	it('lie over a document without changing it', () => {
		const doc = parsePreferences({ theme: 'light' });
		assert.deepEqual(overlayPatch(doc, { terminal: { font_size: 20 } }).terminal, { ...DEFAULT_TERMINAL, font_size: 20 });
		assert.equal(doc.terminal.font_size, 14);
		assert.deepEqual(overlayPatch(doc, null), doc);
	});
});

describe('localValuesToCopy', () => {
	const local = { theme: 'dark', language: 'auto', command_history: 80, terminal: { ...DEFAULT_TERMINAL }, desktop: { ...DEFAULT_DESKTOP }, closed_sections: [] as string[] } as const;
	it('copies what this browser holds and the server does not', () => {
		assert.deepEqual(localValuesToCopy({}, local, { owner: null, username: 'ann' }), { theme: 'dark', command_history: 80 });
	});
	it('never replaces a value the server has', () => {
		assert.deepEqual(localValuesToCopy({ theme: 'light' }, { ...local, language: 'es' }, { owner: null, username: 'ann' }), { language: 'es', command_history: 80 });
		assert.deepEqual(localValuesToCopy({ theme: 'light', language: 'auto' }, { ...local, language: 'es' }, { owner: null, username: 'ann' }), { command_history: 80 });
		assert.deepEqual(localValuesToCopy({ theme: 'light' }, local, { owner: null, username: 'ann' }), { command_history: 80 });
		assert.equal(localValuesToCopy({ theme: 'light', command_history: 5, terminal: {} }, local, { owner: null, username: 'ann' }), null);
	});
	it('leaves defaults out: another browser may hold the real value', () => {
		assert.equal(localValuesToCopy({}, parsePreferences({}), { owner: null, username: 'ann' }), null);
	});
	it('does not give one person the values of another who used this browser', () => {
		assert.equal(localValuesToCopy({}, local, { owner: 'bob', username: 'ann' }), null);
		assert.deepEqual(localValuesToCopy({}, local, { owner: 'ann', username: 'ann' }), { theme: 'dark', command_history: 80 });
		assert.equal(localValuesToCopy({}, local, { owner: null, username: '' }), null);
	});
});

describe('withCurrent', () => {
	it('adds a current value that is not among the options, in order', () => {
		assert.deepEqual(withCurrent([12, 14, 16], 15), [12, 14, 15, 16]);
		assert.deepEqual(withCurrent([12, 14, 16], 14), [12, 14, 16]);
	});
});

/** A queue with hand-driven time and requests. */
const setup = () => {
	const sent: { patch: PreferencesPatch; ok: () => void; fail: (e?: unknown) => void }[] = [];
	const states: SaveState[] = [];
	const timers = new Map<number, () => void>();
	let id = 0;
	const queue = createSaveQueue({
		send: patch => new Promise<void>((ok, fail) => {
			sent.push({ patch, ok, fail: e => fail(e ?? new Error('no')) });
		}),
		delay: 400,
		onState: state => states.push(state),
		setTimer: (fn) => {
			timers.set(++id, fn);
			return id;
		},
		clearTimer: t => timers.delete(t as number),
	});
	const elapse = () => {
		const due = [...timers.values()];
		timers.clear();
		due.forEach(fn => fn());
	};
	const settle = () => new Promise(resolve => setImmediate(resolve));
	return { queue, sent, states, elapse, settle };
};

describe('createSaveQueue', () => {
	it('sends changes made quickly one after the other as one request', async () => {
		const { queue, sent, states, elapse, settle } = setup();
		const a = queue.push({ command_history: 1 });
		const b = queue.push({ command_history: 12 });
		assert.equal(sent.length, 0);
		elapse();
		assert.deepEqual(sent.map(s => s.patch), [{ command_history: 12 }]);
		sent[0]!.ok();
		assert.deepEqual(await Promise.all([a, b]), [true, true]);
		await settle();
		assert.deepEqual(states, ['saving', 'saved']);
		assert.equal(queue.pending(), null);
	});

	it('never has two requests under way, so an older one cannot land last', async () => {
		const { queue, sent, states, elapse, settle } = setup();
		void queue.push({ terminal: { font_size: 12 } });
		elapse();
		void queue.push({ terminal: { font_size: 13 } });
		elapse();
		void queue.push({ terminal: { font_size: 14 } });
		elapse();
		assert.equal(sent.length, 1);
		assert.deepEqual(queue.pending(), { terminal: { font_size: 14 } });
		sent[0]!.ok();
		await settle();
		assert.deepEqual(sent.map(s => s.patch), [{ terminal: { font_size: 12 } }, { terminal: { font_size: 14 } }]);
		assert.ok(!states.includes('saved'));
		sent[1]!.ok();
		await settle();
		assert.equal(states.at(-1), 'saved');
	});

	it('keeps a refused change and sends it again, the newer value winning', async () => {
		const { queue, sent, states, elapse, settle } = setup();
		const a = queue.push({ theme: 'dark', command_history: 5 });
		elapse();
		sent[0]!.fail();
		assert.equal(await a, false);
		await settle();
		assert.equal(states.at(-1), 'error');
		assert.deepEqual(queue.pending(), { theme: 'dark', command_history: 5 });
		void queue.push({ theme: 'light' });
		elapse();
		assert.deepEqual(sent[1]!.patch, { theme: 'light', command_history: 5 });
		sent[1]!.fail();
		await settle();
		queue.flush();
		assert.deepEqual(sent[2]!.patch, { theme: 'light', command_history: 5 });
	});

	it('flush sends without waiting', () => {
		const { queue, sent } = setup();
		queue.flush();
		assert.equal(sent.length, 0);
		void queue.push({ theme: 'dark' });
		queue.flush();
		assert.equal(sent.length, 1);
	});

	it('reset drops everything, also the answer of a request under way', async () => {
		const { queue, sent, states, elapse, settle } = setup();
		const a = queue.push({ theme: 'dark' });
		elapse();
		const b = queue.push({ theme: 'light' });
		queue.reset();
		assert.deepEqual(await Promise.all([a, b]), [false, false]);
		assert.equal(queue.pending(), null);
		sent[0]!.fail();
		elapse();
		await settle();
		assert.equal(sent.length, 1);
		assert.equal(states.at(-1), 'idle');
	});
});

describe('remote desktop preferences', () => {
	it('keep valid values and replace unusable ones', () => {
		const d = { size: '1280x720', scale: 'actual', keyboard: 'de-de-qwertz', quality: 'low', sound: true, touch: 'direct' };
		assert.deepEqual(parseDesktop(d), d);
		assert.deepEqual(parseDesktop({ size: '12', scale: 1, keyboard: 'x', quality: 'ultra', sound: 'yes', touch: null }), DEFAULT_DESKTOP);
		assert.deepEqual(parseDesktop(null), DEFAULT_DESKTOP);
	});
	it('know a fixed size', () => {
		assert.deepEqual(fixedSize('1920x1080'), { width: 1920, height: 1080 });
		assert.equal(fixedSize('window'), null);
		assert.equal(fixedSize('1x1'), null);
	});
	it('start from the fields before them, unless those hold what was never chosen', () => {
		const from = (values: Record<string, string>) => desktopFromOldFields(k => values[k] ?? null);
		assert.deepEqual(from({}), DEFAULT_DESKTOP);
		assert.deepEqual(from({ profile_rdp_width: '1024', profile_rdp_height: '768', profile_keyboard_layout: 'en-us-qwerty' }), DEFAULT_DESKTOP);
		assert.deepEqual(from({ profile_rdp_width: '1280', profile_rdp_height: '960', profile_keyboard_layout: 'tr-tr-qwerty' }), {
			...DEFAULT_DESKTOP, size: '1280x960', keyboard: 'tr-tr-qwerty',
		});
	});
	it('are merged field by field, and copied once', () => {
		assert.deepEqual(mergePatches({ desktop: { sound: true } }, { desktop: { quality: 'low' } }), { desktop: { sound: true, quality: 'low' } });
		const prefs = parsePreferences({ desktop: { sound: true } });
		assert.deepEqual(overlayPatch(prefs, { desktop: { quality: 'best' } }).desktop, { ...DEFAULT_DESKTOP, sound: true, quality: 'best' });
		assert.deepEqual(localValuesToCopy({ terminal: {} }, prefs, { owner: 'ann', username: 'ann' }), { desktop: { ...DEFAULT_DESKTOP, sound: true } });
		assert.equal(localValuesToCopy({ desktop: {} }, prefs, { owner: 'ann', username: 'ann' }), null);
	});
});

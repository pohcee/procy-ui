<template>
	<div
		class="relative min-h-0 min-w-0 flex-1 overflow-clip"
		:style="{ background: theme.background }"
	>
		<!-- The terminal fills this box exactly; the padding is outside, so that its size in cells comes out right. -->
		<div
			ref="host"
			:class="['absolute inset-x-2 bottom-1 top-1.5 touch-none select-none overflow-clip', touch ? 'inset-x-1' : '']"
			style="-webkit-touch-callout: none"
		/>
		<!-- Phone: what to do with a selection -->
		<div
			v-if="touch && selected"
			:class="['absolute left-1/2 z-10 flex -translate-x-1/2 overflow-hidden rounded-xl border border-app-border bg-app-surface text-app-text shadow-lg', selectedAbove ? 'bottom-3' : 'top-3']"
			role="toolbar"
			:aria-label="t('Selection')"
		>
			<button
				type="button"
				class="h-11 px-4 text-sm font-semibold"
				@click="copySelection"
			>
				{{ t('Copy') }}
			</button>
			<button
				type="button"
				class="h-11 border-l border-app-border px-4 text-sm font-medium"
				@click="pasteFromClipboard"
			>
				{{ t('Paste') }}
			</button>
			<button
				type="button"
				:aria-label="t('Clear the selection')"
				class="inline-flex h-11 w-11 items-center justify-center border-l border-app-border text-app-text-3"
				@click="term?.clearSelection()"
			>
				<X
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import '@xterm/xterm/css/xterm.css';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal } from '@xterm/xterm';
import { X } from 'lucide-vue-next';
import type { TerminalPreferences } from '~/utils/preferences';
import { copyText } from '~/utils/clipboard';
import { t } from '~/utils/i18n';
import { PhoneInput } from '~/utils/phoneInput';
import { guardTerminal, TerminalInput } from '~/utils/terminalGuard';
import { applySticky, isTerminalReply, keySequence, preparePaste, type KeyName, type Modifiers } from '~/utils/terminalKeys';
import { MAX_FONT, MIN_FONT, minimumContrast, terminalTheme } from '~/utils/terminalThemes';
import { LineScroller, selectionBetween, TouchGestures, wordAt, type Cell, type Point } from '~/utils/terminalTouch';

const props = defineProps<{
	settings: TerminalPreferences;
	dark: boolean;
	/** The main pointer is a finger: key bar, phone keyboard, no cell lost to the scroll bar. */
	touch: boolean;
	/** The phone's keyboard is on the screen. */
	keyboardOpen: boolean;
	modifiers: Modifiers;
}>();

const emit = defineEmits<{
	/** Input for the device. */
	(e: 'data', data: Uint8Array): void;
	/** `pasteByHand`: the clipboard can't be read from here, so the user has to paste into a field. */
	(e: 'resized' | 'stickyUsed' | 'search' | 'copied' | 'pasteByHand'): void;
	(e: 'title' | 'clipboard' | 'paste' | 'link', text: string): void;
	(e: 'fontSize', size: number): void;
}>();

const FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FALLBACK_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FONT_WAIT_MS = 400;

const host = ref<HTMLElement | null>(null);
const selected = ref(false);
/** The selection is in the upper half: its buttons go to the bottom, where they don't cover it. */
const selectedAbove = ref(false);
const searchResult = ref({ index: -1, count: 0 });
const theme = computed(() => terminalTheme(props.settings.colors, props.dark));

// Not reactive: Vue must not wrap the terminal in a proxy.
let term: Terminal | null = null;
let fitAddon: FitAddon | null = null;
let search: SearchAddon | null = null;
let phoneInput: PhoneInput | null = null;
let observer: ResizeObserver | null = null;
const cleanups: (() => void)[] = [];
/** While old output is replayed, the terminal's answers to it and its clipboard requests are dropped. */
let replaying = 0;
/** All output goes through this: sequences with huge counts would block the page (utils/terminalGuard.ts). */
const input = new TerminalInput(() => ({ cols: term?.cols ?? 80, rows: term?.rows ?? 24 }));

const encoder = new TextEncoder();
const send = (data: string) => {
	if (data) emit('data', encoder.encode(data));
};

function typed(data: string) {
	if (replaying > 0 && isTerminalReply(data)) return;
	const sticky = applySticky(data, props.modifiers);
	if (sticky.used) emit('stickyUsed');
	send(sticky.data);
}

// ---- Size ----

function fit() {
	if (!term || !host.value?.clientWidth || !host.value.clientHeight) return;
	const size = fitAddon?.proposeDimensions();
	if (!size || !Number.isFinite(size.cols) || !Number.isFinite(size.rows)) return;
	const screen = host.value.querySelector<HTMLElement>('.xterm-screen');
	const cell = screen ? screen.offsetWidth / term.cols : 0;
	// A phone's scroll bar lies over the text: no columns are kept free for it.
	const cols = props.touch && cell > 0 ? Math.floor(host.value.clientWidth / cell) : size.cols;
	term.resize(Math.max(2, cols), Math.max(1, size.rows));
}

let fitTimer: ReturnType<typeof setTimeout> | undefined;
function fitSoon() {
	clearTimeout(fitTimer);
	fitTimer = setTimeout(fit, 60);
}

// ---- Clipboard ----

async function copySelection() {
	const text = term?.getSelection() ?? '';
	if (!text) return;
	if (await copyText(text)) emit('copied');
	if (props.touch) term?.clearSelection();
}

async function pasteFromClipboard() {
	term?.clearSelection();
	try {
		const text = await navigator.clipboard.readText();
		if (text) emit('paste', text);
	}
	catch {
		emit('pasteByHand');
	}
}

function paste(text: string) {
	if (!term) return;
	send(preparePaste(text, term.modes.bracketedPasteMode));
	term.scrollToBottom();
}

// ---- Setup ----

function useWebgl(xt: Terminal) {
	let addon: WebglAddon | null = null;
	// Without the addon, xterm draws with page elements: slower, works everywhere.
	const drop = () => {
		try {
			addon?.dispose();
		}
		catch {
			// It failed while starting.
		}
		addon = null;
	};
	try {
		addon = new WebglAddon();
		addon.onContextLoss(drop);
		xt.loadAddon(addon);
	}
	catch {
		drop();
	}
}

function followFont(xt: Terminal) {
	const apply = () => {
		if (xt.options.fontFamily === FONT || ![...document.fonts].some(f => /JetBrains Mono/.test(f.family) && f.status === 'loaded')) return;
		// A changed family makes xterm measure its cells again.
		xt.options.fontFamily = FONT;
		xt.clearTextureAtlas();
		fit();
	};
	document.fonts.addEventListener('loadingdone', apply);
	cleanups.push(() => document.fonts.removeEventListener('loadingdone', apply));
	apply();
}

async function setup() {
	const load = Promise.all([document.fonts.load('14px "JetBrains Mono"'), document.fonts.load('500 14px "JetBrains Mono"')]).catch(() => {});
	await Promise.race([load, new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))]);
	const element = host.value;
	if (!element) return;

	const s = props.settings;
	const xt = new Terminal({
		allowProposedApi: true,
		cursorBlink: s.cursor_blink,
		cursorStyle: s.cursor,
		fontFamily: FALLBACK_FONT,
		fontSize: s.font_size,
		fontWeightBold: '700',
		macOptionClickForcesSelection: true,
		minimumContrastRatio: minimumContrast(theme.value),
		rightClickSelectsWord: false,
		screenReaderMode: s.screen_reader,
		scrollback: s.scrollback,
		theme: theme.value,
		// Links a program marks itself can say one thing and open another: the page shows the real address first.
		linkHandler: { activate: (_event, uri) => emit('link', uri) },
	});
	term = xt;
	guardTerminal(xt);
	fitAddon = new FitAddon();
	search = new SearchAddon();
	xt.loadAddon(fitAddon);
	xt.loadAddon(search);
	xt.loadAddon(new WebLinksAddon((_event, uri) => {
		if (/^https?:\/\//i.test(uri)) window.open(uri, '_blank', 'noopener,noreferrer');
	}));
	xt.open(element);
	useWebgl(xt);
	followFont(xt);
	fit();

	xt.onData(typed);
	xt.onBinary(data => emit('data', Uint8Array.from(data, c => c.charCodeAt(0))));
	xt.onResize(() => emit('resized'));
	xt.onTitleChange(title => emit('title', title));
	xt.onSelectionChange(() => {
		selected.value = xt.hasSelection();
		const from = xt.getSelectionPosition()?.start.y ?? 0;
		selectedAbove.value = from - xt.buffer.active.viewportY < xt.rows / 2;
		copySelectedSoon();
	});
	search.onDidChangeResults((r) => {
		searchResult.value = { index: r.resultIndex, count: r.resultCount };
	});
	xt.parser.registerOscHandler(52, (data) => {
		const body = data.slice(data.indexOf(';') + 1);
		// "?" asks for the clipboard's content, which is never given away.
		if (body && body !== '?' && replaying === 0) {
			try {
				emit('clipboard', new TextDecoder().decode(Uint8Array.from(atob(body), c => c.charCodeAt(0))));
			}
			catch {
				// Not base64.
			}
		}
		return true;
	});
	xt.attachCustomKeyEventHandler(keyEvent);

	const listen = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
		element.addEventListener(type, fn, { capture: true, ...options });
		cleanups.push(() => element.removeEventListener(type, fn, true));
	};
	// Every paste goes through the page, which asks first when there are several lines.
	listen('paste', (e) => {
		e.preventDefault();
		e.stopPropagation();
		const text = e.clipboardData?.getData('text/plain');
		if (text) emit('paste', text);
	});
	listenToTouch(xt, listen);

	if (props.touch && xt.textarea) {
		phoneInput = new PhoneInput(element, xt.textarea, {
			send: (data) => {
				xt.scrollToBottom();
				typed(data);
			},
			paste: text => emit('paste', text),
			sticky: () => !!props.modifiers.ctrl || !!props.modifiers.alt,
		});
	}

	observer = new ResizeObserver(fitSoon);
	observer.observe(element);
}

/** Shortcuts of the window itself; everything else goes to the device. */
function keyEvent(e: KeyboardEvent): boolean {
	if (e.type !== 'keydown' || !e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey) return true;
	if (e.code === 'KeyC') {
		e.preventDefault();
		copySelection();
		return false;
	}
	// The browser pastes; the paste event is handled above.
	if (e.code === 'KeyV') return false;
	if (e.code === 'KeyF') {
		e.preventDefault();
		emit('search');
		return false;
	}
	return true;
}

let copyTimer: ReturnType<typeof setTimeout> | undefined;
/** What the search has selected: that isn't copied. */
let found = '';
const selection = () => JSON.stringify(term?.getSelectionPosition() ?? null);
function copySelectedSoon() {
	if (!props.settings.copy_on_select || props.touch) return;
	clearTimeout(copyTimer);
	copyTimer = setTimeout(() => {
		const text = term?.getSelection();
		if (text && selection() !== found) navigator.clipboard?.writeText(text).then(() => emit('copied'), () => {});
	}, 250);
}

// ---- Touch ----

type Listen = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => void;

function listenToTouch(xt: Terminal, listen: Listen) {
	const screen = host.value!.querySelector<HTMLElement>('.xterm-screen')!;
	const lineHeight = () => screen.offsetHeight / xt.rows;
	const cellAt = (p: Point): Cell => {
		const box = screen.getBoundingClientRect();
		const col = Math.floor((p.x - box.left) / (box.width / xt.cols));
		const row = Math.floor((p.y - box.top) / (box.height / xt.rows));
		return {
			col: Math.min(xt.cols - 1, Math.max(0, col)),
			row: xt.buffer.active.viewportY + Math.min(xt.rows - 1, Math.max(0, row)),
		};
	};

	const lines = new LineScroller();
	const steps = new LineScroller();
	/** Full-screen programs scroll by themselves: give them what a desktop's wheel would. */
	const wheel = (count: number, at: Point) => {
		// A program that reads the mouse moves about three lines for each step of a wheel.
		const n = xt.modes.mouseTrackingMode === 'none' ? count : steps.lines(count, 3);
		for (let i = 0; i < Math.min(Math.abs(n), 12); i++) {
			xt.element?.dispatchEvent(new WheelEvent('wheel', {
				deltaY: Math.sign(n), deltaMode: WheelEvent.DOM_DELTA_LINE, clientX: at.x, clientY: at.y, cancelable: true,
			}));
		}
	};

	let startSize = 0;
	let anchor: { from: Cell; to: Cell } = { from: { col: 0, row: 0 }, to: { col: 0, row: 0 } };
	let finger: Point = { x: 0, y: 0 };
	let edgeTimer: ReturnType<typeof setInterval> | undefined;
	const extend = () => {
		const at = cellAt(finger);
		const before = at.row < anchor.from.row || (at.row === anchor.from.row && at.col < anchor.from.col);
		const s = selectionBetween(before ? anchor.to : anchor.from, at, xt.cols);
		xt.select(s.col, s.row, s.length);
	};

	const gestures = new TouchGestures({
		scroll(pixels, at) {
			const n = lines.lines(pixels, lineHeight());
			if (!n) return;
			if (xt.buffer.active.type === 'alternate' || xt.modes.mouseTrackingMode !== 'none') wheel(n, at);
			else xt.scrollLines(n);
		},
		pinchStart() {
			startSize = xt.options.fontSize ?? props.settings.font_size;
		},
		pinch(scale) {
			const size = Math.min(MAX_FONT, Math.max(MIN_FONT, Math.round(startSize * scale)));
			if (size !== xt.options.fontSize) emit('fontSize', size);
		},
		pinchEnd() {},
		selectStart(at) {
			finger = at;
			const cell = cellAt(at);
			const word = wordAt(xt.buffer.active.getLine(cell.row)?.translateToString() ?? '', cell.col);
			anchor = { from: { col: word.from, row: cell.row }, to: { col: word.to, row: cell.row } };
			xt.select(word.from, cell.row, word.to - word.from + 1);
			navigator.vibrate?.(10);
			// At the top or bottom edge the selection goes on beyond the screen.
			edgeTimer = setInterval(() => {
				const box = screen.getBoundingClientRect();
				const by = finger.y < box.top + 12 ? -1 : finger.y > box.bottom - 12 ? 1 : 0;
				if (!by || distanceFrom(at, finger) < 24) return;
				xt.scrollLines(by);
				extend();
			}, 70);
		},
		selectTo(at) {
			finger = at;
			extend();
		},
		selectEnd() {
			clearInterval(edgeTimer);
		},
		now: () => performance.now(),
		setTimeout: (fn, ms) => setTimeout(fn, ms),
		clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
		requestFrame: fn => requestAnimationFrame(fn),
		cancelFrame: id => cancelAnimationFrame(id as number),
	});

	const points = (e: TouchEvent): Point[] => [...e.touches].map(p => ({ x: p.clientX, y: p.clientY }));
	let touchedAt = -Infinity;
	const handle = (action: (points: Point[]) => boolean, stopDefault: boolean) => (e: TouchEvent) => {
		touchedAt = performance.now();
		const ours = action(points(e));
		if (e.cancelable && ours && stopDefault) e.preventDefault();
	};
	listen('touchstart', handle(p => gestures.start(p), false), { passive: true });
	listen('touchmove', handle((p) => {
		gestures.move(p);
		return true;
	}, true), { passive: false });
	listen('touchend', handle(p => gestures.end(p), true), { passive: false });
	listen('touchcancel', () => gestures.cancel());
	// A long press is ours, not the browser's menu.
	listen('contextmenu', (e) => {
		if (performance.now() - touchedAt > 1500) return;
		e.preventDefault();
		e.stopPropagation();
	});
	// The field keeps the focus when the keyboard is put away, and then a tap alone doesn't bring it back.
	listen('click', () => {
		if (!props.touch || props.keyboardOpen || document.activeElement !== xt.textarea) return;
		xt.textarea?.blur();
		xt.textarea?.focus({ preventScroll: true });
	});
	cleanups.push(() => {
		gestures.cancel();
		clearInterval(edgeTimer);
	});
}

const distanceFrom = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// ---- Settings ----

watch(() => [props.settings, theme.value] as const, ([s, colors]) => {
	if (!term) return;
	term.options.theme = colors;
	term.options.minimumContrastRatio = minimumContrast(colors);
	term.options.cursorStyle = s.cursor;
	term.options.cursorBlink = s.cursor_blink;
	term.options.scrollback = s.scrollback;
	term.options.screenReaderMode = s.screen_reader;
	if (term.options.fontSize !== s.font_size) {
		term.options.fontSize = s.font_size;
		fitSoon();
	}
}, { deep: true });

const ready = setup();
onBeforeUnmount(() => {
	clearTimeout(fitTimer);
	clearTimeout(copyTimer);
	cleanups.forEach(fn => fn());
	phoneInput?.dispose();
	observer?.disconnect();
	term?.dispose();
	term = null;
});

// ---- For the page ----

const MOUSE_OFF = '\x1b[?9l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2026l';

/** Leaves whatever mode a program had set (full screen, mouse, hidden cursor), keeping the text. */
function plain(then = '') {
	// CAN first: the output may have stopped in the middle of a sequence. The rest waits until all of it was read.
	term?.write(input.text('\x18'), () => {
		// Outside the full screen this sequence would move the cursor.
		const leave = term?.buffer.active.type === 'alternate' ? '\x1b[?1049l' : '';
		term?.write(input.text(`${leave}\x1b[!p${MOUSE_OFF}${then}`));
	});
}

/** The output as text, one line per line of the program (not of the screen). */
function text(): string {
	const buffer = term?.buffer.normal;
	if (!buffer) return '';
	const out: string[] = [];
	for (let i = 0; i < buffer.length; i++) {
		const line = buffer.getLine(i);
		if (!line) continue;
		const wraps = buffer.getLine(i + 1)?.isWrapped ?? false;
		const part = line.translateToString(!wraps);
		if (line.isWrapped && out.length) out[out.length - 1] += part;
		else out.push(part);
	}
	return `${out.join('\n').trimEnd()}\n`;
}

defineExpose({
	ready,
	size: () => ({ cols: term?.cols ?? 80, rows: term?.rows ?? 24 }),
	write(bytes: Uint8Array, done: () => void, replay = false) {
		if (!term) {
			done();
			return;
		}
		if (replay) replaying++;
		term.write(input.bytes(bytes), () => {
			if (replay) replaying--;
			done();
		});
	},
	/** Cuts off a sequence that was lost half-way, so that the output after a gap is read from its start. */
	cut: () => term?.write(input.text('\x18')),
	plain: () => plain(),
	/** A line between the output of one session and the next. */
	divide: (label: string) => plain(`\r\n\x1b[2m── ${label} ──\x1b[0m\r\n`),
	clear: () => {
		input.reset();
		term?.reset();
	},
	focus: () => term?.focus(),
	press(key: KeyName | { text: string }, mods: Modifiers = {}) {
		if (!term) return;
		if (typeof key === 'string') {
			send(keySequence(key, { ...props.modifiers, ...mods }, term.modes.applicationCursorKeysMode));
		}
		else {
			send(applySticky(key.text, { ...props.modifiers, ...mods }).data);
		}
		term.scrollToBottom();
	},
	paste,
	pasteFromClipboard,
	copySelection,
	text,
	find(query: string, direction: 'next' | 'previous', typing = false) {
		if (!query) {
			search?.clearDecorations();
			searchResult.value = { index: -1, count: 0 };
			return;
		}
		const options = {
			incremental: typing,
			decorations: {
				matchBackground: '#7A5B00', matchOverviewRuler: '#F5A524', activeMatchBackground: '#2563EB', activeMatchColorOverviewRuler: '#2563EB',
			},
		};
		if (direction === 'next') search?.findNext(query, options);
		else search?.findPrevious(query, options);
		found = selection();
	},
	endSearch() {
		search?.clearDecorations();
		term?.clearSelection();
	},
	searchResult,
});
</script>

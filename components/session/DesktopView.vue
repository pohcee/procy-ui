<!--
	The picture of a remote desktop, and the mouse, keys and touches for it. The focus is always on a text field that
	can't be seen: it opens a phone's keyboard, and takes pasted text and characters that several keys make.
-->
<template>
	<div
		ref="area"
		:class="['relative min-h-0 flex-1 select-none bg-[#0B0F14]', scrolling ? 'flex overflow-auto' : 'overflow-hidden']"
		:style="{ touchAction: 'none', cursor }"
		@mousedown.prevent
		@contextmenu.prevent
		@pointerdown="onPointer"
		@pointermove="onPointer"
		@pointerup="onPointer"
		@pointercancel="onPointer"
	>
		<div
			ref="stage"
			:class="[scrolling ? 'm-auto flex-none' : 'absolute left-0 top-0 will-change-transform', dimmed ? 'opacity-50' : '', 'transition-opacity']"
			:style="scrolling ? undefined : { transform: `translate(${view.x}px, ${view.y}px)` }"
		/>
		<textarea
			ref="field"
			:aria-label="t('Keyboard of {name}', { name })"
			:aria-describedby="`${uid}-help`"
			autocomplete="off"
			autocorrect="off"
			autocapitalize="none"
			spellcheck="false"
			class="pointer-events-none fixed left-0 top-0 h-px w-px resize-none overflow-hidden border-0 bg-transparent p-0 text-base text-transparent caret-transparent opacity-0 outline-hidden"
			@input.stop="onText"
			@compositionstart.stop="composing = true"
			@compositionend.stop="onComposed"
			@paste="onPaste"
		/>
		<p
			:id="`${uid}-help`"
			class="sr-only"
		>
			{{ t('Keys go to the remote desktop. Press Ctrl, Alt and Shift together to get back to the controls of this page.') }}
		</p>
	</div>
</template>

<script setup lang="ts">
import { useEventListener, useResizeObserver } from '@vueuse/core';
import Guacamole, { type GuacKeyboard } from 'guacamole-common-js';
import type { DesktopPreferences } from '~/utils/preferences';
import { DesktopClient, resumeSound } from '~/utils/desktopClient';
import { t } from '~/utils/i18n';
import { commandAsCtrl, isMeta, KEY, keysymOf, textChange } from '~/utils/desktopKeys';
import { DesktopGestures, Wheel } from '~/utils/desktopTouch';
import { clampView, fitScale, overflows, showPoint, toDesktop, wantedSize, zoomTo, type Size, type View } from '~/utils/desktopView';
import type { Point } from '~/utils/terminalTouch';

const props = defineProps<{
	name: string;
	settings: DesktopPreferences;
	/** A touch screen is the main way to point. */
	touch: boolean;
	keyboardOpen: boolean;
	/** There is no connection: the picture is an old one. */
	dimmed: boolean;
	/** The desktop has no clipboard: nothing is pasted to it or copied from it, Ctrl+V is only a key. */
	noClipboard?: boolean;
}>();
const emit = defineEmits<{
	(e: 'data', bytes: Uint8Array): void;
	(e: 'clipboard', text: string): void;
	/** `leave`: the focus should go to the controls. `typed`: a key that uses up Ctrl and the like of the key bar. */
	(e: 'leave' | 'typed' | 'shown' | 'cut'): void;
}>();

const uid = useId();
const area = ref<HTMLElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const field = ref<HTMLTextAreaElement | null>(null);

// ---- The picture ----

const room = ref<Size>({ width: 0, height: 0 });
/** Without a phone's keyboard, which should cover the picture and not shrink it. */
const fullRoom = ref<Size>({ width: 0, height: 0 });
const picture = ref<Size>({ width: 0, height: 0 });
const view = ref<View>({ scale: 1, x: 0, y: 0 });
const scrolling = computed(() => props.settings.scale === 'actual' && !props.touch);
/** Zoomed in or out with the fingers: kept until the picture or the window changes. */
let zoomed = false;

let client: DesktopClient | null = null;
/** The one before, shown until the new one has a picture. */
let before: DesktopClient | null = null;

const startScale = () => (props.settings.scale === 'actual' ? 1 : fitScale(fullRoom.value, picture.value));
function place(next: View) {
	view.value = clampView(room.value, picture.value, next);
	client?.display.scale(view.value.scale);
}
function refit() {
	if (!zoomed) {
		const scale = startScale();
		place({ scale, x: view.value.x, y: view.value.y });
	}
	else {
		place(view.value);
	}
	if (props.touch && props.settings.touch === 'touchpad') follow();
}
const follow = () => {
	if (overflows(room.value, picture.value, view.value)) place(showPoint(room.value, picture.value, view.value, pointer));
};

/** The connection is up: what `receive` gets from now on is a new picture. */
function begin() {
	if (client) {
		client.close();
		before?.display.getElement().remove();
		before = client;
	}
	const next: DesktopClient = new DesktopClient({
		send: bytes => emit('data', bytes),
		onShown() {
			if (client !== next) return;
			before?.display.getElement().remove();
			before = null;
			next.display.getElement().style.display = '';
			askedSize = '';
			sizeSoon();
			if (drawnPointer.value && !pointer.x && !pointer.y) {
				// Its corner is a poor place to look for it.
				const { width, height } = picture.value;
				Object.assign(pointer, { x: Math.round(width / 2), y: Math.round(Math.min(height, room.value.height / view.value.scale) / 2) });
				sendPointer();
			}
			emit('shown');
		},
		onResize(width, height) {
			if (client !== next) return;
			if (width !== picture.value.width || height !== picture.value.height) zoomed = false;
			picture.value = { width, height };
			refit();
		},
		onCursor(image, x, y) {
			if (client !== next) return;
			// A pointer that the desktop hides is an empty picture.
			remoteCursor.value = image.width && image.height ? `url(${image.toDataURL()}) ${x} ${y}, default` : 'none';
		},
		onClipboard: (text) => {
			if (!props.noClipboard) emit('clipboard', text);
		},
	});
	client = next;
	buttons = 0;
	const element = next.display.getElement();
	if (before) element.style.display = 'none';
	stage.value?.append(element);
	next.display.scale(view.value.scale);
	showPointer();
}
const receive = (bytes: Uint8Array) => client?.receive(bytes);
/** The connection is gone; the last picture stays. */
function end() {
	releaseAll();
	client?.close();
}

// ---- Its size ----

/** What to ask for; null while the window has no size. */
const size = (): Size | null => wantedSize(fullRoom.value, props.settings.size);
let askedSize = '';
let sizeTimer: ReturnType<typeof setTimeout> | undefined;
/** Waits until the window is no longer being dragged: each size makes the desktop's programs draw again. */
function sizeSoon() {
	clearTimeout(sizeTimer);
	sizeTimer = setTimeout(() => {
		const s = size();
		if (!s || !client || props.dimmed) return;
		const wanted = `${s.width}x${s.height}`;
		if (wanted === askedSize || wanted === `${picture.value.width}x${picture.value.height}`) return;
		askedSize = wanted;
		client.size(s.width, s.height);
	}, 400);
}
useResizeObserver(area, () => {
	const { clientWidth: width, clientHeight: height } = area.value!;
	if (!width || !height) return;
	if (width !== room.value.width) zoomed = false;
	room.value = { width, height };
	if (!props.keyboardOpen) {
		fullRoom.value = room.value;
		sizeSoon();
	}
	refit();
});
watch(() => [props.settings.size, props.settings.scale], () => {
	zoomed = false;
	nextTick(refit);
	sizeSoon();
});

// ---- The pointer ----

const pointer: Point = { x: 0, y: 0 };
let buttons = 0;
const LEFT = 1;
const MIDDLE = 2;
const RIGHT = 4;
const WHEEL_UP = 8;
const WHEEL_DOWN = 16;
const MOUSE_BUTTONS = [LEFT, MIDDLE, RIGHT];

const remoteCursor = ref('default');
/** Drawn into the picture where no mouse shows where the pointer is. */
const drawnPointer = ref(false);
const cursor = computed(() => (props.dimmed || drawnPointer.value ? 'default' : remoteCursor.value));
const showPointer = () => client?.display.showCursor(drawnPointer.value);
watch(drawnPointer, showPointer);

function sendPointer(extra = 0) {
	const b = buttons | extra;
	client?.mouse({ ...pointer, left: !!(b & LEFT), middle: !!(b & MIDDLE), right: !!(b & RIGHT), up: !!(b & WHEEL_UP), down: !!(b & WHEEL_DOWN) });
}
/** `at` in the coordinates of the window. */
function pointTo(at: Point) {
	const { left, top } = stage.value!.getBoundingClientRect();
	Object.assign(pointer, toDesktop(picture.value, { scale: view.value.scale, x: left, y: top }, at));
}
function turnWheel(turns: number) {
	for (let i = Math.abs(turns); i > 0; i--) {
		sendPointer(turns < 0 ? WHEEL_UP : WHEEL_DOWN);
		sendPointer();
	}
}

function onPointer(e: PointerEvent) {
	if (e.pointerType === 'touch' || !picture.value.width) return;
	drawnPointer.value = false;
	if (e.type === 'pointerdown') {
		resumeSound();
		area.value!.setPointerCapture(e.pointerId);
		focus();
	}
	// With a second button the event is a pointermove, so the state counts and not the event.
	buttons = MOUSE_BUTTONS.reduce((all, bit, i) => ((e.buttons & [1, 4, 2][i]!) ? all | bit : all), 0);
	pointTo({ x: e.clientX, y: e.clientY });
	sendPointer();
}
const wheel = new Wheel(53);
useEventListener(area, 'wheel', (e: WheelEvent) => {
	e.preventDefault();
	const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1;
	turnWheel(wheel.turns(e.deltaY * unit));
}, { passive: false });

// ---- Touch ----

const fingerWheel = new Wheel(24);
let zoomFrom = 1;
const gestures = new DesktopGestures({
	mode: () => props.settings.touch,
	moveBy(dx, dy) {
		pointer.x = Math.max(0, Math.min(picture.value.width - 1, pointer.x + dx / view.value.scale));
		pointer.y = Math.max(0, Math.min(picture.value.height - 1, pointer.y + dy / view.value.scale));
		sendPointer();
		follow();
	},
	moveTo(at) {
		pointTo(at);
		sendPointer();
	},
	press(button) {
		buttons |= button === 'left' ? LEFT : RIGHT;
		sendPointer();
	},
	release(button) {
		buttons &= ~(button === 'left' ? LEFT : RIGHT);
		sendPointer();
	},
	scroll: pixels => turnWheel(fingerWheel.turns(pixels)),
	pan(dx, dy) {
		if (!overflows(room.value, picture.value, view.value)) return false;
		place({ ...view.value, x: view.value.x + dx, y: view.value.y + dy });
		return true;
	},
	zoomStart() {
		zoomFrom = view.value.scale;
	},
	zoom(scale, at) {
		const { left, top } = area.value!.getBoundingClientRect();
		zoomed = true;
		place(zoomTo(room.value, picture.value, view.value, zoomFrom * scale, { x: at.x - left, y: at.y - top }));
	},
	held: () => navigator.vibrate?.(10),
	now: () => performance.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
});
function onTouch(e: TouchEvent) {
	if (!picture.value.width) return;
	e.preventDefault();
	const points = [...e.targetTouches].map(f => ({ x: f.clientX, y: f.clientY }));
	if (e.type === 'touchstart') {
		resumeSound();
		drawnPointer.value = props.settings.touch === 'touchpad';
		gestures.start(points);
	}
	else if (e.type === 'touchmove') {
		gestures.move(points);
	}
	else if (e.type === 'touchend') {
		gestures.end(points.length);
	}
	else {
		gestures.cancel();
	}
}
useEventListener(area, ['touchstart', 'touchmove', 'touchend', 'touchcancel'], onTouch, { passive: false });
watch(() => [props.settings.touch, props.touch], () => {
	drawnPointer.value = props.touch && props.settings.touch === 'touchpad';
	nextTick(refit);
}, { immediate: true });

// ---- Keys ----

const mac = /^mac/i.test(navigator.platform);
let keyboard: GuacKeyboard | null = null;
/** Ctrl, Alt and Shift are down and nothing else was pressed: letting go leaves the desktop. */
let leaving = false;
/** Waiting for the browser to say what is on its clipboard, before the key that pastes it goes out. */
let pasting: { keys: number[]; timer: ReturnType<typeof setTimeout> } | null = null;

/** Command on a Mac, kept back until the next key shows what it is for: alone it opens the desktop's start menu. */
let heldMeta = 0;

const tap = (keys: number[]) => {
	keys.forEach(k => client?.key(true, k));
	[...keys].reverse().forEach(k => client?.key(false, k));
};
onMounted(() => {
	keyboard = new Guacamole.Keyboard(area.value!);
	keyboard.onkeydown = (keysym) => {
		resumeSound();
		const { ctrl, alt, meta } = keyboard!.modifiers;
		if (mac && isMeta(keysym)) {
			heldMeta = keysym;
			return false;
		}
		leaving = [KEY.Ctrl, KEY.Alt, KEY.Shift].every(k => keyboard!.pressed[k] || keyboard!.pressed[k + 1])
			&& Object.keys(keyboard!.pressed).length === 3;
		const command = commandAsCtrl(mac, meta, keysym);
		if ((keysym === keysymOf('v') || keysym === keysymOf('V')) && (command || (ctrl && !alt && !meta))) {
			// The browser then pastes into the text field (onPaste). Without an answer the key goes out alone.
			if (pasting) return true;
			const keys = command || !ctrl ? [KEY.Ctrl, keysymOf('v')] : [keysym];
			if (command) heldMeta = 0;
			pasting = { keys, timer: setTimeout(finishPaste, 150) };
			return true;
		}
		if (command) {
			heldMeta = 0;
			tap([KEY.Ctrl, keysym]);
			return false;
		}
		if (heldMeta) {
			client?.key(true, heldMeta);
			heldMeta = 0;
		}
		client?.key(true, keysym);
		if (keysym < KEY.Shift || keysym === KEY.Delete) emit('typed');
		return false;
	};
	keyboard.onkeyup = (keysym) => {
		if (keysym === heldMeta) {
			heldMeta = 0;
			tap([keysym]);
			return;
		}
		client?.key(false, keysym);
		if (leaving) {
			leaving = false;
			releaseAll();
			emit('leave');
		}
	};
	resetField();
});
function finishPaste() {
	if (!pasting) return;
	clearTimeout(pasting.timer);
	const { keys } = pasting;
	pasting = null;
	tap(keys);
}
function onPaste(e: ClipboardEvent) {
	e.preventDefault();
	const text = e.clipboardData?.getData('text/plain') ?? '';
	if (pasting) {
		if (text) setClipboard(text);
		finishPaste();
	}
	else if (text) {
		paste(text);
	}
}
const setClipboard = (text: string) => {
	if (props.noClipboard) return;
	if (client && !client.clipboard(text)) emit('cut');
};
/** Puts text on the desktop's clipboard and pastes it there. */
function paste(text: string) {
	if (props.noClipboard) return;
	setClipboard(text);
	tap([KEY.Ctrl, keysymOf('v')]);
}

/** Every key and button, as when the window loses the focus: nobody would see them go up. */
function releaseAll() {
	gestures.cancel();
	heldMeta = 0;
	keyboard?.reset();
	if (buttons) {
		buttons = 0;
		sendPointer();
	}
}
useEventListener(window, 'blur', releaseAll);
useEventListener(field, 'blur', releaseAll);

// A phone's keyboard changes the text of the field, and doesn't tell about keys. Some characters are always there, so
// that there is something to erase.
const FILLER = '​'.repeat(8);
const composing = ref(false);
let text = FILLER;
function resetField() {
	if (!field.value) return;
	field.value.value = text = FILLER;
	field.value.setSelectionRange(text.length, text.length);
}
function onText() {
	const { erase, insert } = textChange(text, field.value!.value);
	text = field.value!.value;
	for (let i = 0; i < erase; i++) tap([KEY.BackSpace]);
	for (const char of insert) tap([keysymOf(char)]);
	if (insert || erase) emit('typed');
	if (!composing.value && (text.length < FILLER.length || text.length > 200)) resetField();
}
function onComposed() {
	composing.value = false;
	onText();
}

const focus = () => field.value?.focus({ preventScroll: true });
function toggleKeyboard() {
	if (props.keyboardOpen && document.activeElement === field.value) {
		field.value!.blur();
		return;
	}
	// A phone opens its keyboard for a new focus only.
	field.value?.blur();
	focus();
}

onBeforeUnmount(() => {
	clearTimeout(sizeTimer);
	clearTimeout(pasting?.timer);
	client?.close();
});

defineExpose({
	size, begin, receive, end, focus, paste, toggleKeyboard, tap,
	/** For Ctrl and the like of the key bar. */
	hold: (keysym: number, down: boolean) => client?.key(down, keysym),
});
</script>

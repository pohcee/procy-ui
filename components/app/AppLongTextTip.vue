<template>
	<!--
		The whole text of whatever is cut off with "…", anywhere in the app (mounted once, in app.vue). A place with
		long text only needs `truncate` or `line-clamp-*`; see utils/longText.ts. Hidden from screen readers, which
		read the cut-off text in full anyway. pointerdown stays here so that selecting the text doesn't count as a
		click outside an open dialog.
	-->
	<Teleport to="body">
		<div
			v-if="text"
			ref="tip"
			aria-hidden="true"
			data-long-text-tip
			:style="{ left: `${place.left}px`, top: `${place.top}px` }"
			class="pointer-events-auto fixed z-[300] max-h-[50dvh] w-max max-w-[min(480px,calc(100vw-16px))] overflow-y-auto rounded-lg border border-app-border-strong bg-app-raised px-2.5 py-1.5 text-left text-[13px] leading-snug text-app-text shadow-lg"
			@pointerdown.stop
		>
			<div :class="['whitespace-pre-line [overflow-wrap:anywhere]', mono ? 'font-mono' : '']">
				{{ text }}
			</div>
			<div
				v-if="hint"
				class="mt-0.5 whitespace-pre-line text-xs text-app-text-3 [overflow-wrap:anywhere]"
			>
				{{ hint }}
			</div>
		</div>
	</Teleport>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { extraHint, isCutOff, placeTip } from '~/utils/longText';

const SHOW_AFTER = 300;
/** Long enough to move the pointer onto the tip, to select and copy from it. */
const HIDE_AFTER = 150;
/** A tap on these does something already. */
const CONTROLS = 'a, button, input, select, textarea, label, summary, [role="button"], [role="option"], [role^="menuitem"], [role="tab"]';

const tip = ref<HTMLElement | null>(null);
const text = ref('');
const hint = ref('');
const mono = ref(false);
const place = ref({ left: 0, top: 0 });

/** The cut-off element the tip is for, or is about to be for. */
let anchor: HTMLElement | null = null;
/** Shown for the focused control: a mouse at rest elsewhere doesn't take it away. */
let focused = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** The browser's own tooltip of the element, put away so that the two don't show at once. */
let parked: { el: Element; title: string } | null = null;

const cutOff = (el: HTMLElement) => isCutOff(el, () => getComputedStyle(el));

function cutOffAround(target: EventTarget | null): HTMLElement | null {
	for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
		if (el instanceof HTMLElement && cutOff(el)) return el;
	}
	return null;
}

function hide() {
	clearTimeout(timer);
	anchor = null;
	focused = false;
	text.value = '';
	if (parked && !parked.el.hasAttribute('title')) parked.el.setAttribute('title', parked.title);
	parked = null;
}

async function show(el: HTMLElement) {
	if (!el.isConnected || !cutOff(el)) return hide();
	// A cell of a list shows on one line what it otherwise stacks (assets/css/listScroll.css). Here it gets its lines.
	el.toggleAttribute('data-whole-text', true);
	const full = el.innerText.trim().replace(/\n{2,}/g, '\n');
	el.removeAttribute('data-whole-text');
	if (!full) return hide();
	const titled = el.closest('[title]');
	const title = titled?.getAttribute('title') ?? '';
	if (titled && title) {
		parked = { el: titled, title };
		titled.removeAttribute('title');
	}
	hint.value = extraHint(full, title);
	mono.value = getComputedStyle(el).fontFamily.toLowerCase().includes('mono');
	text.value = full;
	await nextTick();
	if (anchor !== el || !tip.value) return;
	place.value = placeTip(
		el.getBoundingClientRect(),
		{ width: tip.value.offsetWidth, height: tip.value.offsetHeight },
		{ width: document.documentElement.clientWidth, height: window.innerHeight },
	);
}

function aim(el: HTMLElement | null, after: number) {
	if (el === anchor) {
		// Back on the text before the tip went away.
		if (el && text.value) clearTimeout(timer);
		return;
	}
	if (!el) {
		clearTimeout(timer);
		if (text.value) timer = setTimeout(hide, HIDE_AFTER);
		else hide();
		return;
	}
	hide();
	anchor = el;
	timer = setTimeout(() => show(el), after);
}

const onTip = (target: EventTarget | null) => target instanceof Node && !!tip.value?.contains(target);

if (import.meta.client) {
	useEventListener(document, 'pointerover', (event: PointerEvent) => {
		if (event.pointerType === 'touch' || event.buttons) return;
		if (onTip(event.target)) clearTimeout(timer);
		else {
			const el = cutOffAround(event.target);
			if (el || !focused) aim(el, SHOW_AFTER);
		}
	}, { passive: true });
	useEventListener(document.documentElement, 'pointerleave', () => aim(null, 0));

	// Keyboard: the focused control itself, or the cut-off text in it.
	useEventListener(document, 'focusin', (event: FocusEvent) => {
		const el = event.target;
		if (!(el instanceof HTMLElement) || !el.matches(CONTROLS) || !el.matches(':focus-visible')) return;
		aim(cutOff(el) ? el : [...el.querySelectorAll<HTMLElement>('*')].find(child => child instanceof HTMLElement && cutOff(child)) ?? cutOffAround(el.closest('td, [data-line]')), SHOW_AFTER);
		focused = !!anchor;
	});
	useEventListener(document, 'focusout', () => {
		if (focused) hide();
	});

	// Touch: a tap on cut-off text that isn't part of a link or button.
	useEventListener(document, 'click', (event: MouseEvent) => {
		if ((event as PointerEvent).pointerType !== 'touch' || onTip(event.target)) return;
		if (event.target instanceof Element && event.target.closest(CONTROLS)) return;
		// A tap opens the entry of a list instead (utils/listFold.ts), which shows the whole text too.
		if (event.target instanceof Element && event.target.closest('[data-list-scroll] > li, [data-phone] tr')?.querySelector(':scope > [data-fold-toggle]')) return;
		const el = cutOffAround(event.target);
		if (el) aim(el, 0);
	});

	useEventListener(document, 'pointerdown', (event: PointerEvent) => {
		if (!onTip(event.target)) hide();
	}, { capture: true, passive: true });
	useEventListener(document, 'keydown', (event: KeyboardEvent) => {
		// Not on Ctrl/⌘+C: the text in the tip can be copied.
		if (!event.ctrlKey && !event.metaKey) hide();
	}, { capture: true });
	useEventListener(document, 'scroll', (event: Event) => {
		// Not while one is about to show: focusing a control often scrolls it into view.
		if (text.value && !onTip(event.target)) hide();
	}, { capture: true, passive: true });
	useEventListener(window, 'resize', hide);
}
onBeforeUnmount(hide);
</script>

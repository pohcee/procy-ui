<!-- Below a remote desktop on a phone: its keyboard, the way to point, and the keys a phone doesn't have. -->
<template>
	<div
		class="shrink-0 touch-manipulation select-none border-t border-app-border bg-app-surface text-app-text"
		:style="{ paddingBottom: keyboardOpen ? undefined : 'env(safe-area-inset-bottom)' }"
		@mousedown.prevent
	>
		<div
			v-if="more"
			class="scrollbar-hide flex overflow-x-auto border-b border-app-border-subtle"
		>
			<button
				v-for="k in KEYS"
				:key="k.label"
				type="button"
				tabindex="-1"
				:aria-label="k.name ?? k.label"
				:aria-pressed="k.sticky ? held.includes(k.key) : undefined"
				:class="[
					'h-11 min-w-11 flex-none px-2.5 text-[13px] font-medium',
					k.sticky && held.includes(k.key) ? 'bg-app-accent text-white' : 'active:bg-app-hover',
				]"
				@click="k.sticky ? emit('toggle', k.key) : emit('keys', [k.key])"
			>
				{{ k.label }}
			</button>
		</div>
		<div class="grid grid-cols-6">
			<button
				v-for="b in buttons"
				:key="b.label"
				type="button"
				tabindex="-1"
				:aria-label="b.label"
				:aria-expanded="b.expanded"
				class="flex h-11 min-w-0 items-center justify-center active:bg-app-hover"
				@click="b.click"
			>
				<component
					:is="b.icon"
					v-if="b.icon"
					:class="['h-5 w-5', b.expanded ? 'text-app-link' : '']"
					aria-hidden="true"
				/>
				<span
					v-else
					class="text-[13px] font-medium"
				>C‑A‑D</span>
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import { ClipboardPaste, Ellipsis, Grid2x2, Keyboard, MousePointer2, PanelTop, Pointer } from 'lucide-vue-next';
import { CTRL_ALT_DEL, functionKey, KEY, WINDOWS_KEY } from '~/utils/desktopKeys';
import { t } from '~/utils/i18n';

const props = defineProps<{
	keyboardOpen: boolean;
	touchMode: 'touchpad' | 'direct';
	/** Keys that stay down until the next one. */
	held: number[];
	/** The header is hidden to leave more room: offer it here. */
	headerHidden: boolean;
	/** The desktop has no clipboard: no Paste. */
	noClipboard?: boolean;
}>();
const emit = defineEmits<{
	(e: 'keyboard' | 'touch-mode' | 'paste' | 'header'): void;
	(e: 'keys', keys: number[]): void;
	(e: 'toggle', key: number): void;
}>();

const more = ref(false);
const buttons = computed<{ label: string; icon?: Component; expanded?: boolean; click: () => void }[]>(() => [
	{ label: t('Keyboard'), icon: Keyboard, click: () => emit('keyboard') },
	props.touchMode === 'touchpad'
		? { label: t('Fingers move the pointer. Switch to direct touch'), icon: MousePointer2, click: () => emit('touch-mode') }
		: { label: t('Direct touch. Switch to moving the pointer'), icon: Pointer, click: () => emit('touch-mode') },
	{ label: WINDOWS_KEY.label, icon: Grid2x2, click: () => emit('keys', WINDOWS_KEY.keys) },
	{ label: 'Ctrl+Alt+Del', click: () => emit('keys', CTRL_ALT_DEL.keys) },
	...props.headerHidden
		? [{ label: t('Show the header'), icon: PanelTop, click: () => emit('header') }]
		: props.noClipboard ? [] : [{ label: t('Paste'), icon: ClipboardPaste, click: () => emit('paste') }],
	{ label: t('More keys'), icon: Ellipsis, expanded: more.value, click: () => {
		more.value = !more.value;
	} },
]);

// Key labels stay as on a keyboard; the names are for screen readers.
const KEYS = computed((): { label: string; name?: string; key: number; sticky?: boolean }[] => [
	{ label: 'Esc', key: KEY.Escape }, { label: 'Tab', key: KEY.Tab },
	{ label: 'Ctrl', key: KEY.Ctrl, sticky: true }, { label: 'Alt', key: KEY.Alt, sticky: true }, { label: 'Shift', key: KEY.Shift, sticky: true },
	{ label: '←', name: t('Left'), key: KEY.Left }, { label: '↓', name: t('Down'), key: KEY.Down },
	{ label: '↑', name: t('Up'), key: KEY.Up }, { label: '→', name: t('Right'), key: KEY.Right },
	{ label: 'Del', name: t('Delete'), key: KEY.Delete }, { label: 'Home', key: KEY.Home }, { label: 'End', key: KEY.End },
	{ label: 'PgUp', name: t('Page up'), key: KEY.PageUp }, { label: 'PgDn', name: t('Page down'), key: KEY.PageDown },
	...Array.from({ length: 12 }, (_, i) => ({ label: `F${i + 1}`, key: functionKey(i + 1) })),
]);
</script>

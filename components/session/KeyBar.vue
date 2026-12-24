<!-- The keys a phone's keyboard doesn't have. Pressing one must not take the focus, or the keyboard would close. -->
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
				v-for="k in extra"
				:key="k.label"
				type="button"
				tabindex="-1"
				:aria-label="k.name ?? k.label"
				class="h-11 min-w-11 flex-none px-2.5 font-mono text-[13px] font-medium active:bg-app-hover"
				@click="press(k)"
			>
				{{ k.label }}
			</button>
		</div>
		<div class="grid grid-cols-10">
			<button
				v-for="k in main"
				:key="k.label"
				type="button"
				tabindex="-1"
				:aria-label="k.name ?? k.label"
				:aria-pressed="k.mod ? sticky(k.mod) !== 'off' : undefined"
				:class="[
					'flex h-11 min-w-0 items-center justify-center text-[13px] font-medium',
					k.mod && sticky(k.mod) !== 'off' ? 'bg-app-accent text-white' : 'active:bg-app-hover',
					k.mod && sticky(k.mod) === 'locked' ? 'underline decoration-2 underline-offset-4' : '',
				]"
				@click="click(k)"
				@pointerdown="k.repeat ? hold(k) : undefined"
				@pointerup="release"
				@pointercancel="release"
				@pointerleave="release"
				@contextmenu.prevent
			>
				<component
					:is="k.icon"
					v-if="k.icon"
					class="h-[18px] w-[18px]"
					aria-hidden="true"
				/>
				<template v-else>
					{{ k.label }}
				</template>
			</button>
			<button
				type="button"
				tabindex="-1"
				:aria-label="t('Paste')"
				class="flex h-11 min-w-0 items-center justify-center active:bg-app-hover"
				@click="emit('paste')"
			>
				<ClipboardPaste
					class="h-[18px] w-[18px]"
					aria-hidden="true"
				/>
			</button>
			<button
				type="button"
				tabindex="-1"
				:aria-label="t('More keys')"
				:aria-expanded="more"
				:class="['flex h-11 min-w-0 items-center justify-center active:bg-app-hover', more ? 'text-app-link' : '']"
				@click="more = !more"
			>
				<Ellipsis
					class="h-[18px] w-[18px]"
					aria-hidden="true"
				/>
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ClipboardPaste, Ellipsis } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import type { KeyName, Modifiers } from '~/utils/terminalKeys';

type Sticky = 'off' | 'once' | 'locked';
type Mod = 'ctrl' | 'alt';
export interface BarKey {
	label: string;
	name?: string;
	icon?: Component;
	key?: KeyName;
	text?: string;
	mods?: Modifiers;
	mod?: Mod;
	repeat?: boolean;
}

const props = defineProps<{ ctrl: Sticky; alt: Sticky; keyboardOpen: boolean }>();
const emit = defineEmits<{
	(e: 'press', key: KeyName | { text: string }, mods: Modifiers): void;
	(e: 'toggle', mod: Mod): void;
	(e: 'paste'): void;
}>();

const more = ref(false);
const sticky = (mod: Mod): Sticky => (mod === 'ctrl' ? props.ctrl : props.alt);

// Key labels stay as on a keyboard; the names are for screen readers.
const main = computed((): BarKey[] => [
	{ label: 'Esc', key: 'Escape' },
	{ label: 'Tab', key: 'Tab' },
	{ label: 'Ctrl', mod: 'ctrl' },
	{ label: 'Alt', mod: 'alt' },
	{ label: '←', name: t('Left'), icon: ArrowLeft, key: 'ArrowLeft', repeat: true },
	{ label: '↓', name: t('Down'), icon: ArrowDown, key: 'ArrowDown', repeat: true },
	{ label: '↑', name: t('Up'), icon: ArrowUp, key: 'ArrowUp', repeat: true },
	{ label: '→', name: t('Right'), icon: ArrowRight, key: 'ArrowRight', repeat: true },
]);

const ctrlKey = (letter: string): BarKey => ({ label: `^${letter}`, name: `Ctrl ${letter}`, text: letter, mods: { ctrl: true } });
const extra = computed((): BarKey[] => [
	ctrlKey('C'), ctrlKey('D'), ctrlKey('Z'), ctrlKey('R'), ctrlKey('L'),
	...['|', '/', '-', '~', '_', '*', '&', '$'].map(c => ({ label: c, text: c })),
	{ label: 'Home', key: 'Home' }, { label: 'End', key: 'End' },
	{ label: 'PgUp', name: t('Page up'), key: 'PageUp' }, { label: 'PgDn', name: t('Page down'), key: 'PageDown' },
	{ label: 'Del', name: t('Delete'), key: 'Delete' }, { label: 'Ins', name: t('Insert'), key: 'Insert' },
	...([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const).map(n => ({ label: `F${n}`, key: `F${n}` as KeyName })),
]);

const press = (k: BarKey) => emit('press', k.key ?? { text: k.text ?? '' }, k.mods ?? {});

// Holding an arrow repeats it, as on a keyboard.
let timer: ReturnType<typeof setTimeout> | undefined;
let repeated = false;
function hold(k: BarKey) {
	release();
	repeated = false;
	const again = () => {
		repeated = true;
		press(k);
		timer = setTimeout(again, 60);
	};
	timer = setTimeout(again, 400);
}
function release() {
	clearTimeout(timer);
}
function click(k: BarKey) {
	release();
	if (k.mod) emit('toggle', k.mod);
	else if (!(k.repeat && repeated)) press(k);
	repeated = false;
}
onBeforeUnmount(release);
</script>

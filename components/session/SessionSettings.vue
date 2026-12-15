<!-- Settings of this window. They become the user's own with "Save as my default". -->
<template>
	<section
		aria-label="Terminal settings"
		class="absolute right-2 top-2 z-30 w-[calc(100%-1rem)] max-w-[320px] rounded-2xl border border-app-border bg-app-surface p-4 text-app-text shadow-lg"
		@keydown.esc="emit('close')"
	>
		<div class="-mr-2 -mt-2 flex items-center justify-between">
			<h2 class="text-sm font-semibold">
				This window
			</h2>
			<button
				type="button"
				aria-label="Close settings"
				class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-app-text-3 hover:text-app-text"
				@click="emit('close')"
			>
				<X
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</div>
		<div class="flex flex-col gap-3.5">
			<div class="flex items-center justify-between">
				<span class="text-sm">Font size</span>
				<div class="flex items-center">
					<button
						type="button"
						aria-label="Smaller"
						class="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-app-hover disabled:opacity-40"
						:disabled="settings.font_size <= MIN_FONT"
						@click="change({ font_size: settings.font_size - 1 })"
					>
						<Minus
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
					<span class="w-8 text-center font-mono text-sm">{{ settings.font_size }}</span>
					<button
						type="button"
						aria-label="Larger"
						class="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-app-hover disabled:opacity-40"
						:disabled="settings.font_size >= MAX_FONT"
						@click="change({ font_size: settings.font_size + 1 })"
					>
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
				</div>
			</div>
			<ThemedSelect
				id="terminal-colors"
				:model-value="settings.colors"
				label="Colors"
				:options="colors"
				@update:model-value="change({ colors: String($event) })"
			/>
			<ThemedSelect
				id="terminal-cursor"
				:model-value="settings.cursor"
				label="Cursor"
				:options="cursors"
				@update:model-value="change({ cursor: $event })"
			/>
			<ThemedSelect
				id="terminal-scrollback"
				:model-value="settings.scrollback"
				label="Lines kept"
				:options="scrollbacks"
				@update:model-value="change({ scrollback: Number($event) })"
			/>
			<div>
				<label class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
					<input
						type="checkbox"
						class="h-[18px] w-[18px] rounded accent-app-accent"
						:checked="settings.cursor_blink"
						@change="change({ cursor_blink: !settings.cursor_blink })"
					>
					Blinking cursor
				</label>
				<label
					v-if="!touch"
					class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm"
				>
					<input
						type="checkbox"
						class="h-[18px] w-[18px] rounded accent-app-accent"
						:checked="settings.copy_on_select"
						@change="change({ copy_on_select: !settings.copy_on_select })"
					>
					Copy when text is selected
				</label>
				<label class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
					<input
						type="checkbox"
						class="h-[18px] w-[18px] rounded accent-app-accent"
						:checked="settings.screen_reader"
						@change="change({ screen_reader: !settings.screen_reader })"
					>
					Screen reader support
				</label>
			</div>
			<AppButton
				v-if="changed"
				variant="secondary"
				@click="emit('saveDefault')"
			>
				Save as my default
			</AppButton>
		</div>
	</section>
</template>

<script setup lang="ts">
import { Minus, Plus, X } from 'lucide-vue-next';
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import type { TerminalPreferences } from '~/utils/preferences';
import { MAX_FONT, MIN_FONT, TERMINAL_COLORS } from '~/utils/terminalThemes';

const props = defineProps<{ settings: TerminalPreferences; changed: boolean; touch: boolean }>();
const emit = defineEmits<{
	(e: 'change', patch: Partial<TerminalPreferences>): void;
	(e: 'saveDefault' | 'close'): void;
}>();
const change = (patch: Partial<TerminalPreferences>) => emit('change', patch);

const colors = TERMINAL_COLORS.map(c => ({ value: c.id as string, label: c.label }));
const cursors: { value: TerminalPreferences['cursor']; label: string }[] = [
	{ value: 'block', label: 'Block' }, { value: 'underline', label: 'Underline' }, { value: 'bar', label: 'Bar' },
];
const scrollbacks = computed(() => [...new Set([1000, 5000, 20000, 100000, props.settings.scrollback])]
	.sort((a, b) => a - b)
	.map(n => ({ value: n, label: n.toLocaleString() })));
</script>

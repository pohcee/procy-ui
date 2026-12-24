<template>
	<!-- Terminal group of Settings → Profile → Preferences. Every change is saved at once. -->
	<div class="flex flex-col gap-4">
		<div class="st-grid2">
			<div class="st-field">
				<label
					class="st-label"
					for="pref-term-font"
				>{{ t('Font size') }}</label>
				<select
					id="pref-term-font"
					:value="terminal.font_size"
					class="st-ctl"
					@change="save({ font_size: Number(valueOf($event)) })"
				>
					<option
						v-for="size in withCurrent(FONT_SIZES, terminal.font_size)"
						:key="size"
						:value="size"
					>
						{{ size }}
					</option>
				</select>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					for="pref-term-colors"
				>{{ t('Colors') }}</label>
				<select
					id="pref-term-colors"
					:value="terminal.colors"
					class="st-ctl"
					@change="save({ colors: valueOf($event) })"
				>
					<option
						v-for="option in colorOptions"
						:key="option.value"
						:value="option.value"
					>
						{{ option.label }}
					</option>
				</select>
			</div>
		</div>

		<details class="group">
			<summary class="inline-flex min-h-[36px] cursor-pointer list-none items-center gap-1.5 rounded-lg text-[13px] font-medium text-app-text-2 hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent [&::-webkit-details-marker]:hidden">
				<ChevronRight
					class="h-4 w-4 transition-transform group-open:rotate-90"
					aria-hidden="true"
				/>
				{{ t('More: cursor, scrollback, copy on select') }}
			</summary>
			<div class="mt-3 flex flex-col gap-4">
				<div class="st-grid2">
					<div class="st-field">
						<label
							class="st-label"
							for="pref-term-cursor"
						>{{ t('Cursor') }}</label>
						<select
							id="pref-term-cursor"
							:value="terminal.cursor"
							class="st-ctl"
							@change="save({ cursor: valueOf($event) as TerminalPreferences['cursor'] })"
						>
							<option value="block">
								{{ t('Block') }}
							</option>
							<option value="bar">
								{{ t('Bar') }}
							</option>
							<option value="underline">
								{{ t('Underline') }}
							</option>
						</select>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							for="pref-term-scrollback"
						>{{ t('Scrollback') }}</label>
						<select
							id="pref-term-scrollback"
							:value="terminal.scrollback"
							class="st-ctl"
							@change="save({ scrollback: Number(valueOf($event)) })"
						>
							<option
								v-for="lines in withCurrent(SCROLLBACK_LINES, terminal.scrollback)"
								:key="lines"
								:value="lines"
							>
								{{ tn('{n} line', '{n} lines', lines) }}
							</option>
						</select>
					</div>
				</div>
				<div class="flex flex-col gap-1">
					<label class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
						<input
							:checked="terminal.cursor_blink"
							type="checkbox"
							class="st-check"
							@change="save({ cursor_blink: ($event.target as HTMLInputElement).checked })"
						>
						{{ t('Blinking cursor') }}
					</label>
					<label class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
						<input
							:checked="terminal.copy_on_select"
							type="checkbox"
							class="st-check"
							@change="save({ copy_on_select: ($event.target as HTMLInputElement).checked })"
						>
						{{ t('Copy text when it is selected') }}
					</label>
					<label class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
						<input
							:checked="terminal.screen_reader"
							type="checkbox"
							class="st-check"
							@change="save({ screen_reader: ($event.target as HTMLInputElement).checked })"
						>
						{{ t('Screen reader support') }}
					</label>
				</div>
			</div>
		</details>
	</div>
</template>

<script setup lang="ts">
import { t, tn } from '~/utils/i18n';
import { ChevronRight } from 'lucide-vue-next';
import { withCurrent, type TerminalPreferences } from '~/utils/preferences';
import { TERMINAL_COLORS } from '~/utils/terminalThemes';

const FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 24];
const SCROLLBACK_LINES = [1000, 5000, 10_000, 50_000];
const colors = computed<{ value: string; label: string }[]>(() => TERMINAL_COLORS.map(c => ({ value: c.id, label: c.label })));

const preferences = usePreferencesStore();
const { terminal } = preferences;
const save = (patch: Partial<TerminalPreferences>) => preferences.saveTerminal(patch);
const valueOf = (event: Event) => (event.target as HTMLSelectElement).value;

// A colour scheme chosen in the terminal itself that isn't listed here stays selectable.
const colorOptions = computed(() => (colors.value.some(c => c.value === terminal.colors)
	? colors.value
	: [...colors.value, { value: terminal.colors, label: terminal.colors }]));
</script>

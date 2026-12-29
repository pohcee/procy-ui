<template>
	<!--
		A filter field with its choices: the arrow or a click shows them all, typing narrows them down. Empty is no
		filter. Extra attrs (aria-*…) go to the input. The list is on top of the page, so no card cuts it off.
	-->
	<div
		ref="box"
		class="relative w-full min-w-0"
	>
		<input
			:id="id"
			ref="input"
			v-bind="$attrs"
			:value="text"
			type="text"
			role="combobox"
			aria-autocomplete="list"
			:aria-expanded="open"
			:aria-controls="open ? listId : undefined"
			:aria-activedescendant="open && active >= 0 ? `${listId}-${active}` : undefined"
			:placeholder="placeholder"
			autocomplete="off"
			autocapitalize="none"
			spellcheck="false"
			:class="[
				'h-11 w-full min-w-0 rounded-[10px] border border-app-border-strong bg-app-surface-2 pl-3 text-app-text placeholder:text-app-text-4',
				'focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25',
				text ? 'pr-16' : 'pr-9',
				mono && text ? 'font-mono text-[13px]' : 'text-sm',
			]"
			@input="onInput"
			@click="show"
			@blur="onBlur"
			@keydown.down.prevent="move(1)"
			@keydown.up.prevent="move(-1)"
			@keydown.enter="onEnter"
			@keydown.esc="onEscape"
		>
		<button
			v-if="text"
			type="button"
			tabindex="-1"
			:aria-label="t('Clear {field}', { field: label })"
			class="absolute right-8 top-1/2 inline-flex h-8 w-7 -translate-y-1/2 items-center justify-center rounded-md text-app-text-3 hover:bg-app-hover hover:text-app-text"
			@mousedown.prevent
			@click="clear"
		>
			<X
				class="h-3.5 w-3.5"
				aria-hidden="true"
			/>
		</button>
		<button
			type="button"
			tabindex="-1"
			aria-hidden="true"
			class="absolute right-1 top-1/2 inline-flex h-8 w-7 -translate-y-1/2 items-center justify-center rounded-md text-app-text-3 hover:text-app-text"
			@mousedown.prevent
			@click="toggle"
		>
			<ChevronDown :class="['h-4 w-4 transition-transform', open ? 'rotate-180' : '']" />
		</button>

		<Teleport to="body">
			<ul
				v-if="open"
				:id="listId"
				ref="listbox"
				role="listbox"
				:aria-label="label"
				:style="place"
				class="fixed z-[210] overflow-y-auto overscroll-contain rounded-[10px] border border-app-border bg-app-surface p-1 shadow-lg"
				@mousedown.prevent
			>
				<li
					v-for="(item, index) in shown"
					:id="`${listId}-${index}`"
					:key="item.value"
					role="option"
					:aria-selected="item.value === model"
					:class="[
						'flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-app-text hover:bg-app-hover',
						index === active ? 'bg-app-hover' : '',
					]"
					@click="pick(item)"
				>
					<span class="min-w-0 flex-1">
						<span :class="['block [overflow-wrap:anywhere]', mono ? 'font-mono text-[13px]' : 'text-sm']">{{ item.label }}</span>
						<span
							v-if="item.meta"
							class="block truncate font-mono text-xs text-app-text-3"
						>{{ item.meta }}</span>
					</span>
					<Check
						v-if="item.value === model"
						class="h-4 w-4 flex-none text-app-accent"
						aria-hidden="true"
					/>
				</li>
				<li
					v-if="!shown.length"
					role="presentation"
					class="px-2.5 py-2 text-[13px] text-app-text-3"
				>
					{{ loading ? t('Loading…') : typed && text.trim() ? t('No matches') : t('Nothing to choose from yet') }}
				</li>
			</ul>
		</Teleport>
	</div>
</template>

<script setup lang="ts">
import { useElementBounding, useRafFn, useWindowSize } from '@vueuse/core';
import { Check, ChevronDown, X } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import { matchSuggestions, settleSuggestion, type Suggestion } from '~/utils/suggest';

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{
	id: string;
	/** The name of the field, for screen readers; the visible label is OpField's. */
	label: string;
	options: readonly Suggestion[];
	placeholder?: string;
	mono?: boolean;
	loading?: boolean;
	/** The options are all there is: a typed text takes the best match. Without it, any text counts. */
	strict?: boolean;
	/** A text with * counts as it is, also with `strict`. */
	wildcards?: boolean;
}>(), { placeholder: undefined, mono: false, loading: false, strict: false, wildcards: false });
/** The value of the choice, or the typed text; '' for none. */
const model = defineModel<string>({ required: true });

const MAX_HEIGHT = 288;
const box = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const listbox = ref<HTMLElement | null>(null);
const listId = useId();

const text = ref('');
/** The text was changed since the last choice: it narrows the list. */
const typed = ref(false);
const open = ref(false);
const active = ref(-1);

const labelOf = (value: string) => props.options.find(o => o.value === value)?.label ?? value;
const reset = () => {
	typed.value = false;
	text.value = labelOf(model.value);
};
watch([model, () => props.options], () => {
	if (!typed.value) reset();
}, { immediate: true });
// Set from outside while typing (Clear, a link): what was typed is gone.
watch(model, () => {
	if (typed.value) reset();
}, { flush: 'sync' });

const shown = computed(() => (typed.value ? matchSuggestions(props.options, text.value) : [...props.options]));
const settled = () => settleSuggestion(props.options, text.value, model.value, props);
const highlight = () => {
	// What Enter takes: the best match, unless the text itself would count.
	active.value = typed.value && text.value.trim() && shown.value[0]?.value === settled() ? 0 : -1;
};
watch(() => props.options, () => {
	if (open.value) highlight();
});

const show = () => {
	if (open.value) return;
	open.value = true;
	active.value = typed.value ? active.value : shown.value.findIndex(o => o.value === model.value);
	void scrollToActive();
};
const toggle = () => {
	if (open.value) open.value = false;
	else {
		input.value?.focus();
		show();
	}
};
const scrollToActive = async () => {
	await nextTick();
	if (active.value >= 0) listbox.value?.children[active.value]?.scrollIntoView({ block: 'nearest' });
};

const pick = (item: Suggestion) => {
	typed.value = false;
	model.value = item.value;
	text.value = item.label;
	open.value = false;
};
const clear = () => {
	typed.value = false;
	model.value = '';
	text.value = '';
	open.value = false;
	input.value?.focus();
};
/** Makes the typed text the value. */
const settle = () => {
	if (!typed.value) return;
	const value = settled();
	typed.value = false;
	model.value = value;
	text.value = labelOf(value);
};

const onInput = (e: Event) => {
	typed.value = true;
	text.value = (e.target as HTMLInputElement).value;
	open.value = true;
	highlight();
	void nextTick(() => listbox.value?.scrollTo({ top: 0 }));
};
const onBlur = () => {
	settle();
	open.value = false;
};
const move = (delta: number) => {
	if (!open.value) return show();
	const n = shown.value.length;
	if (!n) return;
	active.value = active.value < 0 ? (delta > 0 ? 0 : n - 1) : (active.value + delta + n) % n;
	void scrollToActive();
};
/** Takes the highlighted choice; with the list closed, Enter submits the form. */
const onEnter = (e: KeyboardEvent) => {
	if (e.isComposing) return;
	const item = open.value ? shown.value[active.value] : undefined;
	if (item) {
		e.preventDefault();
		pick(item);
		return;
	}
	settle();
	open.value = false;
};
const onEscape = (e: KeyboardEvent) => {
	if (!open.value && !typed.value) return;
	// Not also the dialog around it.
	e.stopPropagation();
	open.value = false;
	reset();
};

// ---- where the list goes: under the field, or above it where there is more room ----

const { left, top, bottom, width, update } = useElementBounding(box);
// What loads above the field moves it, which nothing reports: look while the list is open.
const follow = useRafFn(update, { immediate: false });
watch(open, (on) => {
	if (!on) return follow.pause();
	update();
	follow.resume();
}, { flush: 'sync' });
const { width: windowWidth, height: windowHeight } = useWindowSize();
const place = computed(() => {
	const below = windowHeight.value - bottom.value - 12;
	const above = top.value - 12;
	const up = below < 180 && above > below;
	const w = Math.min(Math.max(width.value, 240), windowWidth.value - 16);
	return {
		left: `${Math.max(8, Math.min(left.value, windowWidth.value - w - 8))}px`,
		width: `${w}px`,
		maxHeight: `${Math.min(MAX_HEIGHT, up ? above : below)}px`,
		...(up ? { bottom: `${windowHeight.value - top.value + 4}px` } : { top: `${bottom.value + 4}px` }),
	};
});
</script>

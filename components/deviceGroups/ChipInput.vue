<!--
	A list of values typed as chips: Enter, comma or leaving the field adds what was typed; Backspace in the empty field
	removes the last chip. Suggestions come from a datalist. `*` is a wildcard where the values are patterns.
-->
<template>
	<div
		:class="[
			'flex min-h-11 w-full flex-wrap items-center gap-1.5 rounded-[10px] border bg-app-surface-2 px-2 py-1.5 text-sm',
			'focus-within:border-app-accent focus-within:ring-2 focus-within:ring-app-accent/25',
			invalid ? 'border-app-danger' : 'border-app-border-strong',
			disabled ? 'opacity-60' : '',
		]"
		@click="input?.focus()"
	>
		<span
			v-for="(value, i) in modelValue"
			:key="`${i}-${value}`"
			class="inline-flex max-w-full items-center gap-1 rounded-md bg-app-chip py-0.5 pl-2 pr-0.5 font-mono text-xs font-medium text-app-text"
		>
			<span class="truncate">{{ value }}</span>
			<button
				type="button"
				:aria-label="t('Remove {value}', { value })"
				:disabled="disabled"
				class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-app-text-3 hover:bg-app-hover hover:text-app-text"
				@click.stop="remove(i)"
			>
				<X
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
			</button>
		</span>
		<input
			:id="id"
			ref="input"
			v-model="draft"
			type="text"
			:list="suggestions?.length ? listId : undefined"
			:placeholder="modelValue.length ? '' : placeholder"
			:aria-label="ariaLabel"
			:aria-describedby="describedby"
			:disabled="disabled"
			autocomplete="off"
			class="h-8 min-w-[8rem] flex-1 border-0 bg-transparent px-1 shadow-none ring-0 focus:border-0 focus:shadow-none focus:ring-0 focus:outline-none font-mono text-[13px] text-app-text outline-hidden placeholder:font-sans placeholder:text-app-text-4"
			@keydown.enter.prevent="commit"
			@keydown="onKey"
			@blur="commit"
			@input="onInput"
		>
		<datalist
			v-if="suggestions?.length"
			:id="listId"
		>
			<option
				v-for="s in remaining"
				:key="s"
				:value="s"
			/>
		</datalist>
	</div>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next';
import { t } from '~/utils/i18n';

const props = withDefaults(defineProps<{
	modelValue: string[];
	suggestions?: string[];
	placeholder?: string;
	id?: string;
	ariaLabel?: string;
	describedby?: string;
	disabled?: boolean;
	invalid?: boolean;
}>(), { suggestions: () => [], placeholder: '', id: undefined, ariaLabel: undefined, describedby: undefined });

const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void }>();

const input = ref<HTMLInputElement | null>(null);
const draft = ref('');
const listId = useId();
const remaining = computed(() => props.suggestions.filter(s => !props.modelValue.includes(s)).slice(0, 200));

const add = (text: string) => {
	const values = text.split(',').map(v => v.trim()).filter(v => v && !props.modelValue.includes(v));
	if (values.length) emit('update:modelValue', [...props.modelValue, ...new Set(values)]);
};

const commit = () => {
	add(draft.value);
	draft.value = '';
};

const remove = (i: number) => {
	emit('update:modelValue', props.modelValue.filter((_, j) => j !== i));
};

const onKey = (e: KeyboardEvent) => {
	if (e.key === ',') {
		e.preventDefault();
		commit();
	}
	else if (e.key === 'Backspace' && !draft.value && props.modelValue.length) {
		remove(props.modelValue.length - 1);
	}
};

// Picking a suggestion from the datalist fills the field at once: take it as a chip.
const onInput = (e: Event) => {
	if ((e as InputEvent).inputType === 'insertReplacementText' || (!(e as InputEvent).inputType && props.suggestions.includes(draft.value))) commit();
};
</script>

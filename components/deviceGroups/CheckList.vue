<!--
	A searchable list of checkboxes (users, device groups). Chosen values that aren't in the list stay shown so they can
	be removed.
-->
<template>
	<div class="flex flex-col gap-2">
		<div
			v-if="items.length > 8"
			class="relative"
		>
			<label
				:for="searchId"
				class="sr-only"
			>{{ searchLabel ?? t('Search') }}</label>
			<Search
				class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-text-3"
				aria-hidden="true"
			/>
			<input
				:id="searchId"
				v-model="search"
				type="search"
				class="st-ctl !pl-9"
				:placeholder="searchLabel ?? t('Search')"
				autocomplete="off"
				@keydown.enter.prevent
			>
		</div>
		<ul
			class="max-h-80 divide-y divide-app-border-subtle overflow-y-auto rounded-[10px] border border-app-border"
			:aria-label="ariaLabel"
		>
			<li
				v-for="item in shown"
				:key="item.value"
			>
				<label :class="['flex min-h-11 items-center gap-3 px-3 py-2', disabled ? 'cursor-default opacity-60' : 'cursor-pointer hover:bg-app-hover']">
					<input
						type="checkbox"
						class="st-check"
						:checked="chosen.has(item.value)"
						:disabled="disabled"
						@change="toggle(item.value)"
					>
					<span class="min-w-0 flex-1">
						<span :class="['block truncate text-sm text-app-text', mono ? 'font-mono text-[13px]' : '']">{{ item.label }}</span>
						<span
							v-if="item.sublabel"
							:class="['block truncate text-xs', item.warn ? 'text-app-warn' : 'text-app-text-3']"
						>{{ item.sublabel }}</span>
					</span>
				</label>
			</li>
			<li
				v-if="!shown.length"
				class="px-3 py-5 text-center text-[13px] text-app-text-3"
			>
				{{ items.length ? t('Nothing matches the search.') : (empty ?? t('Nothing to choose from yet.')) }}
			</li>
		</ul>
	</div>
</template>

<script setup lang="ts">
import { Search } from 'lucide-vue-next';
import { t } from '~/utils/i18n';

export interface CheckItem { value: string; label: string; sublabel?: string; warn?: boolean }

const props = withDefaults(defineProps<{
	modelValue: string[];
	items: CheckItem[];
	searchLabel?: string;
	ariaLabel?: string;
	empty?: string;
	mono?: boolean;
	disabled?: boolean;
}>(), { searchLabel: undefined, ariaLabel: undefined, empty: undefined, mono: false, disabled: false });
const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void }>();

const searchId = useId();
const search = ref('');
const chosen = computed(() => new Set(props.modelValue));
const all = computed<CheckItem[]>(() => {
	const known = new Set(props.items.map(i => i.value));
	return [...props.items, ...props.modelValue.filter(v => !known.has(v)).map(v => ({ value: v, label: v, sublabel: t('No longer exists'), warn: true }))];
});
const shown = computed(() => {
	const q = search.value.trim().toLowerCase();
	return q ? all.value.filter(i => `${i.label} ${i.sublabel ?? ''}`.toLowerCase().includes(q)) : all.value;
});
const toggle = (value: string) => {
	emit('update:modelValue', chosen.value.has(value) ? props.modelValue.filter(v => v !== value) : [...props.modelValue, value]);
};
</script>

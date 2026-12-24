<template>
	<form
		role="search"
		class="absolute right-2 top-2 z-20 flex max-w-[calc(100%-1rem)] items-center rounded-xl border border-app-border bg-app-surface text-app-text shadow-lg"
		@submit.prevent="emit('find', query, 'previous', false)"
		@keydown.esc.prevent="emit('close')"
	>
		<input
			ref="input"
			v-model="query"
			type="text"
			:aria-label="t('Search the output')"
			:placeholder="t('Search')"
			autocomplete="off"
			autocapitalize="none"
			spellcheck="false"
			class="h-11 w-40 min-w-0 flex-1 border-0 bg-transparent pl-3 text-base focus:shadow-none focus:outline-hidden focus:ring-0 sm:w-52 sm:text-sm"
			@input="emit('find', query, 'previous', true)"
			@keydown.shift.enter.prevent="emit('find', query, 'next', false)"
		>
		<span
			class="min-w-14 flex-none text-center text-xs text-app-text-3"
			aria-live="polite"
		>{{ !query ? '' : count ? t('{index} of {count}', { index: index < 0 ? '–' : index + 1, count }) : t('None') }}</span>
		<button
			type="submit"
			:aria-label="t('Previous match')"
			class="inline-flex h-11 w-10 flex-none items-center justify-center text-app-text-2 hover:text-app-text"
		>
			<ChevronUp
				class="h-4 w-4"
				aria-hidden="true"
			/>
		</button>
		<button
			type="button"
			:aria-label="t('Next match')"
			class="inline-flex h-11 w-10 flex-none items-center justify-center text-app-text-2 hover:text-app-text"
			@click="emit('find', query, 'next', false)"
		>
			<ChevronDown
				class="h-4 w-4"
				aria-hidden="true"
			/>
		</button>
		<button
			type="button"
			:aria-label="t('Close search')"
			class="inline-flex h-11 w-11 flex-none items-center justify-center text-app-text-2 hover:text-app-text"
			@click="emit('close')"
		>
			<X
				class="h-4 w-4"
				aria-hidden="true"
			/>
		</button>
	</form>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronUp, X } from 'lucide-vue-next';
import { t } from '~/utils/i18n';

defineProps<{ index: number; count: number }>();
const emit = defineEmits<{
	(e: 'find', query: string, direction: 'next' | 'previous', typing: boolean): void;
	(e: 'close'): void;
}>();
const query = ref('');
const input = ref<HTMLInputElement | null>(null);
onMounted(() => input.value?.focus());
defineExpose({ focus: () => input.value?.select() });
</script>

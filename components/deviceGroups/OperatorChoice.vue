<!-- Any / all of a tag rule's tags. -->
<template>
	<div
		role="radiogroup"
		:aria-label="t('Which tags a device needs')"
		class="inline-flex w-fit rounded-[10px] border border-app-border-strong p-0.5"
	>
		<label
			v-for="o in OPTIONS"
			:key="o.value"
			:class="[
				'inline-flex h-9 cursor-pointer items-center rounded-lg px-3 text-[13px] font-medium transition-colors',
				modelValue === o.value ? 'bg-app-raised text-app-text shadow-[inset_0_0_0_1px_rgb(var(--app-border))]' : 'text-app-text-3 hover:text-app-text',
			]"
		>
			<input
				type="radio"
				class="sr-only"
				:name="name"
				:value="o.value"
				:checked="modelValue === o.value"
				:disabled="disabled"
				@change="emit('update:modelValue', o.value)"
			>
			{{ o.label() }}
		</label>
	</div>
</template>

<script setup lang="ts">
import type { TagOperator } from '~/utils/clientGroup';
import { t } from '~/utils/i18n';

defineProps<{ modelValue: TagOperator; name: string; disabled?: boolean }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: TagOperator): void }>();
const OPTIONS: { value: TagOperator; label: () => string }[] = [
	{ value: 'or', label: () => t('Any of these tags') },
	{ value: 'and', label: () => t('All of these tags') },
];
</script>

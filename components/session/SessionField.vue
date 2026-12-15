<!-- A labelled input of the session window. 16 px text: iPhones zoom into anything smaller. -->
<template>
	<label class="block">
		<span class="mb-1.5 block text-[13px] font-medium text-app-text-2">{{ label }}</span>
		<input
			ref="input"
			v-model="model"
			:type="secret ? 'password' : 'text'"
			:inputmode="numeric ? 'numeric' : undefined"
			:placeholder="placeholder"
			autocomplete="off"
			autocorrect="off"
			autocapitalize="none"
			spellcheck="false"
			class="h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 text-base text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25"
		>
	</label>
</template>

<script setup lang="ts">
defineProps<{ label: string; secret?: boolean; numeric?: boolean; placeholder?: string }>();
const model = defineModel<string>({ required: true });
const input = ref<HTMLInputElement | null>(null);
defineExpose({ focus: () => input.value?.focus() });
</script>

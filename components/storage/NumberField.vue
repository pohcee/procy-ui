<template>
	<!-- A number with its unit inside the field. -->
	<div class="st-field">
		<label
			class="st-label"
			:for="id"
		>{{ label }}</label>
		<div class="relative">
			<input
				:id="id"
				v-model="model"
				type="text"
				inputmode="decimal"
				autocomplete="off"
				:class="['st-ctl !pr-14', { 'st-invalid': error }]"
				:aria-invalid="!!error || undefined"
				:aria-describedby="error || help ? `${id}-note` : undefined"
			>
			<span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-app-text-3">{{ unit }}</span>
		</div>
		<span
			v-if="error || help"
			:id="`${id}-note`"
			:class="error ? 'st-error' : 'st-help'"
		>{{ error || help }}</span>
	</div>
</template>

<script setup lang="ts">
defineProps<{ id: string; label: string; unit: string; error?: string; help?: string }>();
const model = defineModel<string>({ required: true });
</script>

<template>
	<!-- How connections go: through the Procy server, directly when possible, or only directly. -->
	<div
		role="radiogroup"
		:aria-label="label"
		class="flex flex-col gap-2"
	>
		<label
			v-for="p in PATHS"
			:key="p"
			:class="[
				'flex min-h-[44px] items-start gap-3 rounded-[10px] border px-3 py-2.5 transition-colors',
				model === p ? 'border-app-accent bg-app-accent/5 shadow-[inset_0_0_0_1px_rgb(var(--app-accent))]' : 'border-app-border-strong',
				disabled ? 'cursor-default' : 'cursor-pointer hover:bg-app-hover',
			]"
		>
			<input
				v-model="model"
				type="radio"
				:name="`${uid}-path`"
				:value="p"
				:disabled="disabled"
				class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
			>
			<span class="min-w-0">
				<span class="block text-sm font-medium text-app-text">{{ pathLabel(p) }}</span>
				<span class="block text-[13px] text-app-text-3">{{ pathHelp(p) }}</span>
			</span>
		</label>
	</div>
</template>

<script setup lang="ts">
import { pathHelp, pathLabel, PATHS, type Path } from '~/utils/direct';

defineProps<{ label: string; disabled?: boolean }>();
const model = defineModel<Path>({ required: true });
const uid = useId();
</script>

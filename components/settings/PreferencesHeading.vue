<template>
	<!-- Title of a group of preferences that save as they are changed, and how that went. -->
	<div class="flex min-h-[20px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
		<h3 class="st-group-title">
			{{ title }}
		</h3>
		<div
			class="flex min-w-0 items-center gap-2 text-[13px] leading-5"
			role="status"
		>
			<span
				v-if="state === 'saving'"
				class="text-app-text-3"
			>{{ t('Saving…') }}</span>
			<span
				v-else-if="state === 'saved'"
				class="inline-flex items-center gap-1.5 font-medium text-app-ok"
			>
				<Check
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Saved') }}
			</span>
			<template v-else-if="state === 'error'">
				<span class="min-w-0 text-app-danger">{{ t('Couldn’t save: {error}', { error: error ?? '' }) }}</span>
				<AppButton
					variant="secondary"
					size="sm"
					@click="emit('retry')"
				>
					{{ t('Try again') }}
				</AppButton>
			</template>
		</div>
	</div>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { Check } from 'lucide-vue-next';
import type { SaveState } from '~/utils/preferences';

defineProps<{
	title: string;
	state: SaveState;
	error?: string;
}>();
const emit = defineEmits<{ (e: 'retry'): void }>();
</script>

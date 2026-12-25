<template>
	<!-- How a row of the Drives list is doing. -->
	<div class="flex min-w-0 flex-col items-start gap-1 text-xs text-app-text-3">
		<template v-if="row.kind === 'mapped'">
			<span class="inline-flex items-center gap-1.5 rounded-md bg-app-teal-bg px-2 py-[3px] font-semibold text-app-teal">
				<span class="sr-only">{{ t('Status:') }}</span>
				{{ t('Connected') }}
			</span>
			<span>{{ since }}</span>
			<span
				v-if="!saved.saved"
				class="font-semibold text-app-warn"
			>{{ saved.text }}</span>
		</template>
		<template v-else>
			<StateChip :state="row.state" />
			<span
				v-if="row.state.detail"
				:class="['line-clamp-3 [overflow-wrap:anywhere]', row.state.tone === 'danger' ? 'text-app-danger' : 'text-app-text-2']"
			>{{ row.state.detail }}</span>
			<span v-if="row.kind === 'copy'">{{ lastRunText(row.copy) }}</span>
		</template>
	</div>
</template>

<script setup lang="ts">
import StateChip from '~/components/storage/StateChip.vue';
import { savedState, sinceText } from '~/utils/drives';
import { intlLocale, t } from '~/utils/i18n';
import { lastRunText, type StorageListRow } from '~/utils/storage';

const props = defineProps<{ row: StorageListRow }>();
const since = computed(() => {
	if (props.row.kind !== 'mapped') return '';
	const time = sinceText(props.row.drive.started_at, new Date(), intlLocale('en-US'));
	return time ? t('since {time}', { time }) : '';
});
const saved = computed(() => (props.row.kind === 'mapped' ? savedState(props.row.drive) : { saved: true, text: '' }));
</script>

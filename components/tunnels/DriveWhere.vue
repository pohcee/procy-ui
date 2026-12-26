<template>
	<!-- Where a row of the Drives list is: the folder and, for cloud storage, the location. -->
	<div class="flex min-w-0 flex-col gap-0.5">
		<template v-if="row.kind === 'mapped'">
			<span class="font-mono text-app-text [overflow-wrap:anywhere]">{{ driveTitle(row.drive) }}</span>
			<span
				v-if="row.drive.mounted_as"
				class="text-xs text-app-text-3 [overflow-wrap:anywhere]"
			>{{ t('as {folder}', { folder: row.drive.mounted_as }) }}</span>
		</template>
		<template v-else-if="row.kind === 'shared'">
			<span class="font-mono text-app-text [overflow-wrap:anywhere]">{{ row.session.mount }}</span>
			<span class="flex min-w-0 items-start gap-1 text-xs text-app-text-2">
				<ArrowLeft
					class="mt-px h-3.5 w-3.5 shrink-0 text-app-sky"
					aria-hidden="true"
				/>
				<span class="sr-only">{{ t('appears as') }}</span>
				<span class="[overflow-wrap:anywhere]">{{ row.name }}</span>
			</span>
		</template>
		<template v-else>
			<span class="font-mono text-app-text [overflow-wrap:anywhere]">{{ row.kind === 'copy' ? row.source : row.drive.mount }}</span>
			<span class="flex min-w-0 items-start gap-1 font-mono text-xs text-app-text-2">
				<component
					:is="arrow"
					class="mt-px h-3.5 w-3.5 shrink-0 text-app-sky"
					aria-hidden="true"
				/>
				<span class="sr-only">{{ row.kind === 'copy' ? directionLabel(row.copy.direction) : t('appears as') }}</span>
				<span class="[overflow-wrap:anywhere]">{{ locationText(row.location, row.kind === 'copy' ? row.copy.prefix : row.drive.prefix) }}</span>
			</span>
		</template>
	</div>
</template>

<script setup lang="ts">
import { ArrowLeft, ArrowLeftRight, ArrowRight } from 'lucide-vue-next';
import { driveTitle } from '~/utils/drives';
import { t } from '~/utils/i18n';
import { directionLabel, locationText, type StorageListRow } from '~/utils/storage';

const props = defineProps<{ row: StorageListRow }>();
const arrow = computed(() => {
	if (props.row.kind !== 'copy') return ArrowLeft;
	return { upload: ArrowRight, download: ArrowLeft, both: ArrowLeftRight }[props.row.copy.direction];
});
</script>

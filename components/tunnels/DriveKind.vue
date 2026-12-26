<template>
	<!-- What a row of the Drives list is: a mapped drive, a cloud drive, a copy or an open shared storage drive. -->
	<div class="flex min-w-0 flex-col items-start gap-1">
		<span
			v-if="row.kind === 'mapped'"
			class="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-app-teal-bg px-2 py-[3px] text-xs font-semibold text-app-teal"
		>
			<HardDrive
				class="h-3 w-3"
				aria-hidden="true"
			/>
			{{ t('Drive') }}
		</span>
		<span
			v-else-if="row.kind === 'shared'"
			class="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-app-sky-bg px-2 py-[3px] text-xs font-semibold text-app-sky"
		>
			<Users
				class="h-3 w-3"
				aria-hidden="true"
			/>
			{{ t('Shared storage') }}
		</span>
		<span
			v-else
			class="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-app-sky-bg px-2 py-[3px] text-xs font-semibold text-app-sky"
		>
			<component
				:is="row.kind === 'copy' ? CloudUpload : Cloud"
				class="h-3 w-3"
				aria-hidden="true"
			/>
			{{ row.kind === 'copy' ? t('Copy') : t('Cloud drive') }}
		</span>
		<span class="text-xs text-app-text-3">{{ description }}</span>
	</div>
</template>

<script setup lang="ts">
import { Cloud, CloudUpload, HardDrive, Users } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import { directionLabel, type StorageListRow } from '~/utils/storage';

const props = defineProps<{ row: StorageListRow }>();
const description = computed(() => {
	if (props.row.kind === 'mapped') return props.row.drive.read_only ? t('Mapped, read only') : t('Mapped on a computer');
	if (props.row.kind === 'shared') return props.row.session.read_only ? t('Open on a computer, read only') : t('Open on a computer');
	if (props.row.kind === 'cloud_drive') return props.row.drive.read_only ? t('Bucket as a drive, read only') : t('Bucket as a drive');
	return directionLabel(props.row.copy.direction);
});
</script>

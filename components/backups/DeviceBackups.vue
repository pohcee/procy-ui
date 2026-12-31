<template>
	<!-- The backups of a device, on its Cloud storage tab: a short list that links to the Backups pages. -->
	<section
		aria-labelledby="storage-backups"
		class="flex flex-col gap-3.5"
	>
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div class="min-w-0">
				<h2
					id="storage-backups"
					class="text-[17px] font-semibold text-app-text"
				>
					<SectionToggle id="storage-backups">
						{{ t('Backups') }}
					</SectionToggle>
				</h2>
				<p class="mt-1 text-[13px] text-app-text-3">
					{{ t('Copy the newest backup this device makes to your bucket on a schedule, and keep one per week.') }}
				</p>
			</div>
			<AppButton
				v-if="canManage"
				variant="sky"
				:to="`${BACKUPS_PAGE}?add=${encodeURIComponent(deviceId)}`"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add backup') }}
			</AppButton>
		</div>
		<p
			v-if="error"
			class="rounded-[14px] border border-app-border bg-app-surface px-[18px] py-5 text-[13px] text-app-text-2 [overflow-wrap:anywhere]"
		>
			{{ t('Couldn’t load the backups: {reason}', { reason: error }) }}
		</p>
		<p
			v-else-if="loaded && !mine.length"
			class="rounded-[14px] border border-app-border bg-app-surface px-[18px] py-5 text-[13px] text-app-text-3"
		>
			{{ t('No backups yet.') }}
		</p>
		<ul
			v-else-if="mine.length"
			v-list-scroll
			class="flex flex-col divide-y divide-app-border-subtle rounded-[14px] border border-app-border bg-app-surface"
		>
			<li
				v-for="b in mine"
				:key="b.id"
			>
				<NuxtLink
					:to="backupPage(b.id)"
					class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3 hover:bg-app-hover"
				>
					<span class="min-w-0">
						<span class="block text-sm font-medium text-app-text">{{ b.name }}</span>
						<span class="block font-mono text-xs text-app-text-3 [overflow-wrap:anywhere]">{{ patternExample(b.source_path, b.pattern, windows) }}</span>
					</span>
					<span class="flex items-center gap-3 text-xs text-app-text-3">
						<span>{{ t('Last backup {age}', { age: lastBackupText(b) }) }}</span>
						<StateChip :state="backupState(b)" />
					</span>
				</NuxtLink>
			</li>
		</ul>
	</section>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { Plus } from 'lucide-vue-next';
import StateChip from '~/components/storage/StateChip.vue';
import type { Backup } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { BACKUPS_PAGE, backupPage, backupState, lastBackupText, patternExample, sortBackups } from '~/utils/backups';
import { t } from '~/utils/i18n';

const props = defineProps<{ deviceId: string; windows: boolean; canManage: boolean }>();

const { $api } = useNuxtApp();
const all = ref<Backup[]>([]);
const loaded = ref(false);
const error = ref('');
const mine = computed(() => sortBackups(all.value.filter(b => b.client_id === props.deviceId)));
onMounted(async () => {
	try {
		all.value = await $api.backups.list();
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		loaded.value = true;
	}
});
</script>

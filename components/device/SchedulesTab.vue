<template>
	<div class="flex flex-col gap-4">
		<AppCard
			:title="t('Schedules')"
			:description="t('Scheduled commands, scripts and backups that run on this device, also through a group, tags or a device profile.')"
			flush
		>
			<template #actions>
				<AppButton
					size="sm"
					@click="formModal?.openForCreate()"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('New schedule') }}
				</AppButton>
			</template>
			<p
				v-if="!pending && incomplete"
				role="status"
				class="border-b border-app-border-subtle px-4 py-3 text-sm text-app-warn"
			>
				{{ t('Not everything could be loaded, so schedules may be missing here.') }}
			</p>
			<div
				v-if="pending"
				class="py-12 text-center text-sm text-app-text-3"
			>
				{{ t('Loading schedules…') }}
			</div>
			<div
				v-else-if="clientSchedules.length === 0"
				class="py-12 text-center text-sm text-app-text-3"
			>
				{{ t('No schedules run on this device.') }}
			</div>
			<div
				v-else
				v-list-scroll
				class="relative overflow-x-auto"
			>
				<table class="w-full min-w-[560px] border-collapse text-sm">
					<thead>
						<tr class="bg-app-surface-2">
							<th
								v-for="col in [{ id: 'name', label: t('Name') }, { id: 'type', label: t('Type') }, { id: 'cron', label: t('Cron') }]"
								:key="col.id"
								scope="col"
								class="border-b border-app-border whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3"
							>
								{{ col.label }}
							</th>
							<th
								scope="col"
								class="border-b border-app-border px-3 py-2.5"
							>
								<span class="sr-only">{{ t('Actions') }}</span>
							</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="schedule in clientSchedules"
							:key="schedule.id"
							class="hover:bg-app-hover"
						>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 font-medium text-app-text">
								<span class="block max-w-[320px] truncate">{{ schedule.name }}</span>
							</td>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3">
								<span class="rounded-md bg-app-chip px-2 py-0.5 text-xs font-medium text-app-text-2">{{ typeLabel(schedule) }}</span>
							</td>
							<td class="border-b border-app-border-subtle px-3 py-3">
								<span class="block whitespace-nowrap font-mono text-[13px] text-app-text-2">{{ schedule.schedule }}</span>
								<span
									v-if="describeCron(schedule.schedule)"
									class="mt-0.5 block text-xs text-app-text-3"
								>{{ describeCron(schedule.schedule) }}</span>
							</td>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2 text-right">
								<AppButton
									variant="ghost"
									size="sm"
									@click="formModal?.openForEdit(schedule)"
								>
									<Pencil
										class="h-4 w-4"
										aria-hidden="true"
									/>
									{{ t('Edit') }}
								</AppButton>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</AppCard>
		<ScheduleFormModal
			ref="formModal"
			@saved="refresh"
		/>
	</div>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { describeCron } from '~/utils/cronText';
import { schedulesOfDevice } from '~/utils/deviceSchedules';
import { scheduleKind } from '~/utils/runHistory';
import type { Schedule } from '~/types';
import { Pencil, Plus } from 'lucide-vue-next';
import ScheduleFormModal from '~/components/schedules/ScheduleFormModal.vue';

const props = defineProps({
	device: {
		type: Object,
	},
	id: {
		type: String,
		default: '',
	},
});

const formModal = ref<InstanceType<typeof ScheduleFormModal> | null>(null);

const { $api } = useNuxtApp();
const { backups: hasBackups } = useCapabilities();

const deviceId = computed(() => props.id || props.device?.id || '');

const { data, pending, refresh } = useLazyAsyncData('device-schedules', async () => {
	const [schedules, groups, backups] = await Promise.allSettled([
		$api.schedules.list().then(r => r.data ?? []),
		$api.groups.listWithMembers().then(r => r.data ?? []),
		hasBackups.value ? $api.backups.list() : Promise.resolve([]),
	]);
	return {
		schedules: schedules.status === 'fulfilled' ? schedules.value : [],
		groups: groups.status === 'fulfilled' ? groups.value : [],
		backups: backups.status === 'fulfilled' ? backups.value : [],
		incomplete: [schedules, groups, backups].some(r => r.status === 'rejected'),
	};
}, { watch: [hasBackups] });
const incomplete = computed(() => !!data.value?.incomplete);
const clientSchedules = computed(() => (data.value
	? schedulesOfDevice(data.value.schedules, deviceId.value, { tags: props.device?.tags, groups: data.value.groups, backups: data.value.backups })
	: []));

const typeLabel = (schedule: Schedule) => ({ library: t('Library'), backup: t('Backup'), code: t('Code') })[scheduleKind(schedule.type)];
</script>

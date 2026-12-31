<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Schedules')"
			:description="t('Run commands and scripts automatically on a cron schedule.')"
		>
			<template #actions>
				<AppButton @click="formModal?.openForCreate()">
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('New schedule') }}
				</AppButton>
			</template>

			<div class="flex flex-wrap items-center gap-3">
				<div class="relative w-full min-w-0 sm:w-auto sm:max-w-sm sm:flex-1">
					<Search
						class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-text-3"
						aria-hidden="true"
					/>
					<input
						v-model="search"
						type="search"
						:aria-label="t('Search schedules')"
						:placeholder="t('Search by name or command…')"
						class="h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface pl-9 pr-3 text-sm text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25"
					>
				</div>
				<OpSegmented
					v-model="typeFilter"
					:options="typeOptions"
					:label="t('Filter by type')"
				/>
			</div>

			<section class="overflow-hidden rounded-xl border border-app-border bg-app-surface">
				<OpEmpty
					v-if="pending && !schedules.length"
					loading
					:title="t('Loading schedules…')"
				/>
				<OpEmpty
					v-else-if="schedules.length === 0"
					:icon="CalendarClock"
					:title="t('No schedules yet')"
					:description="t('Schedules run a command or script on a cron expression, on devices, groups or tags.')"
				>
					<AppButton @click="formModal?.openForCreate()">
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('New schedule') }}
					</AppButton>
				</OpEmpty>
				<OpEmpty
					v-else-if="filtered.length === 0"
					:icon="Search"
					:title="t('No matching schedules')"
					:description="t('Try a different search or type filter.')"
				/>
				<template v-else>
					<div
						v-list-scroll
						class="relative hidden overflow-x-auto md:block"
					>
						<table class="w-full border-collapse">
							<thead>
								<tr class="bg-app-surface-2">
									<th
										v-for="col in columns"
										:key="col.key"
										scope="col"
										class="whitespace-nowrap border-b border-app-border px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4"
									>
										{{ col.label }}
									</th>
									<th
										scope="col"
										class="border-b border-app-border px-3 py-2.5 pr-4"
									>
										<span class="sr-only">{{ t('Actions') }}</span>
									</th>
								</tr>
							</thead>
							<tbody>
								<tr
									v-for="schedule in filtered"
									:key="schedule.id"
									class="hover:bg-app-hover"
								>
									<td class="border-b border-app-border-subtle py-3.5 pl-4 pr-3 align-middle text-[13px]">
										<div class="max-w-[240px] truncate font-medium text-app-text lg:max-w-[320px]">
											{{ schedule.name }}
										</div>
										<div
											class="mt-0.5 max-w-[240px] truncate font-mono lg:max-w-[320px] text-xs text-app-text-3"
										>
											{{ preview(schedule) }}
										</div>
									</td>
									<td class="border-b border-app-border-subtle px-3 py-3.5 align-middle">
										<span :class="['rounded-md px-2 py-[3px] text-xs font-semibold', typeClass(schedule)]">
											{{ typeLabel(schedule) }}
										</span>
									</td>
									<td
										data-wide
										class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3.5 align-middle text-[13px]"
									>
										<div class="text-app-text">
											{{ describeCron(schedule.schedule) || schedule.schedule }}
										</div>
										<div
											v-if="describeCron(schedule.schedule)"
											class="font-mono text-xs text-app-text-3"
										>
											{{ schedule.schedule }}
										</div>
									</td>
									<td class="border-b border-app-border-subtle px-3 py-3.5 align-middle text-[13px] text-app-text-2">
										<span class="block max-w-[240px] truncate">{{ targetSummary(schedule) }}</span>
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3.5 align-middle text-[13px]">
										<button
											type="button"
											class="-mx-1.5 rounded-md px-1.5 py-1 text-left hover:bg-app-hover focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-app-accent"
											:aria-label="t('Run history of {name}', { name: schedule.name })"
											:title="t('Show run history')"
											@click="openHistory(schedule)"
										>
											<LastRun :schedule="schedule" />
										</button>
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle py-3.5 pl-3 pr-4 text-right align-middle">
										<AppButton
											variant="ghost"
											size="sm"
											:aria-label="t('Run history of {name}', { name: schedule.name })"
											:title="t('History')"
											@click="openHistory(schedule)"
										>
											<History
												class="h-4 w-4"
												aria-hidden="true"
											/>
										</AppButton>
										<AppButton
											variant="ghost"
											size="sm"
											:aria-label="t('Edit {name}', { name: schedule.name })"
											:title="t('Edit')"
											@click="formModal?.openForEdit(schedule)"
										>
											<Pencil
												class="h-4 w-4"
												aria-hidden="true"
											/>
										</AppButton>
										<AppButton
											variant="danger"
											size="sm"
											:aria-label="t('Delete {name}', { name: schedule.name })"
											@click="triggerDelete(schedule)"
										>
											<Trash2
												class="h-4 w-4"
												aria-hidden="true"
											/>
										</AppButton>
									</td>
								</tr>
							</tbody>
						</table>
					</div>

					<ul
						v-list-scroll
						class="divide-y divide-app-border-subtle md:hidden"
					>
						<li
							v-for="schedule in filtered"
							:key="schedule.id"
							class="flex flex-col gap-2 px-4 py-3.5"
						>
							<div class="flex items-start justify-between gap-3">
								<div class="min-w-0">
									<p class="truncate text-sm font-medium text-app-text">
										{{ schedule.name }}
									</p>
									<p class="mt-0.5 text-xs text-app-text-2">
										{{ describeCron(schedule.schedule) || schedule.schedule }}
									</p>
									<p
										v-if="describeCron(schedule.schedule)"
										class="mt-0.5 font-mono text-xs text-app-text-3"
									>
										{{ schedule.schedule }}
									</p>
								</div>
								<LastRun
									:schedule="schedule"
									short
									class="shrink-0 text-xs"
								/>
							</div>
							<p class="truncate text-[13px] text-app-text-2">
								<span :class="['mr-1.5 rounded-md px-2 py-[3px] text-xs font-semibold', typeClass(schedule)]">{{ typeLabel(schedule) }}</span>
								{{ targetSummary(schedule) }}
							</p>
							<div class="flex flex-wrap items-center justify-between gap-2 text-[13px]">
								<button
									type="button"
									class="-mx-1.5 rounded-md px-1.5 py-1 text-left hover:bg-app-hover"
									:aria-label="t('Run history of {name}', { name: schedule.name })"
									@click="openHistory(schedule)"
								>
									<LastRun :schedule="schedule" />
								</button>
								<div class="flex gap-1">
									<AppButton
										variant="secondary"
										size="sm"
										:aria-label="t('Run history of {name}', { name: schedule.name })"
										@click="openHistory(schedule)"
									>
										{{ t('History') }}
									</AppButton>
									<AppButton
										variant="secondary"
										size="sm"
										:aria-label="t('Edit {name}', { name: schedule.name })"
										@click="formModal?.openForEdit(schedule)"
									>
										{{ t('Edit') }}
									</AppButton>
									<AppButton
										variant="danger"
										size="sm"
										:aria-label="t('Delete {name}', { name: schedule.name })"
										@click="triggerDelete(schedule)"
									>
										{{ t('Delete') }}
									</AppButton>
								</div>
							</div>
						</li>
					</ul>
				</template>
			</section>
		</AppPage>
		<ScheduleFormModal
			ref="formModal"
			@saved="onSaved"
		/>
		<OpDialog
			:model-value="!!historySchedule"
			:title="historySchedule ? t('Run history: {name}', { name: historySchedule.name }) : t('Run history')"
			:description="historySchedule ? `${typeLabel(historySchedule)} · ${historySchedule.schedule} · ${targetSummary(historySchedule)}` : undefined"
			size="xl"
			@update:model-value="value => !value && closeHistory()"
		>
			<RunHistory
				v-if="historySchedule"
				:schedule-id="historySchedule.id"
				:latest-run-error="historySchedule.last_execution?.error ?? ''"
				:title="t('Runs')"
				:description="t('Every run of this schedule, newest first. Open one for the result and output of each device.')"
				:per-page="10"
			/>
			<template #footer>
				<AppButton
					variant="secondary"
					class="ml-auto"
					@click="closeHistory"
				>
					{{ t('Close') }}
				</AppButton>
			</template>
		</OpDialog>
		<Modal
			v-model="deleteConfirmOpen"
			:title="t('Delete schedule?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('“{name}” will be deleted and stop running.')">
					<template #name>
						<span class="font-medium text-app-text">{{ activeSchedule?.name }}</span>
					</template>
				</AppRich>
			</p>
		</Modal>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { CalendarClock, History, Pencil, Plus, Search, Trash2 } from 'lucide-vue-next';
import ScheduleFormModal, { decodeScript } from '~/components/schedules/ScheduleFormModal.vue';
import LastRun from '~/components/schedules/ScheduleLastRun.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import OpDialog from '~/components/operate/OpDialog.vue';
import RunHistory from '~/components/run/RunHistory.vue';
import { codeExcerpt, scheduleKind, type ScheduleKind } from '~/utils/runHistory';
import { useRunLibrary } from '~/composables/useRunLibrary';
import type { Schedule } from '~/types';
import { intlLocale, language, t, tn } from '~/utils/i18n';
import { describeCron } from '~/utils/cronText';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const library = useRunLibrary();

const formModal = ref<InstanceType<typeof ScheduleFormModal> | null>(null);
const deleteConfirmOpen = ref(false);
const activeSchedule = ref<Schedule | null>(null);
const search = ref('');
const typeFilter = ref<'all' | ScheduleKind>('all');

const { data: response, pending, refresh } = useLazyAsyncData('schedules', () => $api.schedules.list());
const schedules = computed(() => response.value?.data ?? []);

// Matches the editor: a schedule runs code (a command or a script) or a library entry.
const { backups } = useCapabilities();
const typeOptions = computed(() => [
	{ value: 'all' as const, label: t('All') },
	{ value: 'code' as const, label: t('Code') },
	{ value: 'library' as const, label: t('Library') },
	...(backups.value || schedules.value.some(s => s.type === 'backup') ? [{ value: 'backup' as const, label: t('Backup') }] : []),
]);
const columns = computed(() => [
	{ key: 'name', label: t('Name') },
	{ key: 'type', label: t('Type') },
	{ key: 'cron', label: t('Cron') },
	{ key: 'targets', label: t('Targets') },
	{ key: 'last', label: t('Last run') },
]);

const { data: entryList, refresh: refreshEntries } = useLazyAsyncData('schedules-library-entries', async () => {
	try {
		return await library.listAll();
	}
	catch {
		return [];
	}
});
const entryNames = computed(() => new Map((entryList.value ?? []).map(e => [e.id, e.name])));

const onSaved = async () => {
	await Promise.all([refresh(), refreshEntries()]);
};

const typeLabel = (schedule: Schedule) => ({ library: t('Library'), backup: t('Backup'), code: t('Code') })[scheduleKind(schedule.type)];
const typeClass = (schedule: Schedule) => ({
	library: 'bg-app-accent/15 text-app-accent',
	backup: 'bg-app-sky-bg text-app-sky',
	code: 'bg-app-blue-bg text-app-blue',
})[scheduleKind(schedule.type)];

// The backups that schedules of type backup run, for their names.
const { data: backupList } = useLazyAsyncData('schedules-backups', async () => {
	if (!backups.value) return [];
	try {
		return await $api.backups.list();
	}
	catch {
		return [];
	}
}, { watch: [backups] });
const backupNames = computed(() => new Map((backupList.value ?? []).map(b => [b.id, t('{backup} on {device}', { backup: b.name, device: b.client_name || b.client_id })])));
const backupPreview = (schedule: Schedule) => {
	const id = schedule.backup_id || schedule.details?.backup_id;
	if (id) return t('Backup: {name}', { name: backupNames.value.get(id) ?? t('unknown backup') });
	return t('Backup on all devices of a device profile');
};

const preview = (schedule: Schedule) => schedule.type === 'backup'
	? backupPreview(schedule)
	: schedule.type === 'library'
		? t('Library: {name}', { name: entryNames.value.get(schedule.library_entry_id ?? '') ?? t('unknown entry') })
		: codeExcerpt((schedule.type === 'script' ? decodeScript(schedule.script ?? '') : schedule.command) ?? '', 200);

const filtered = computed(() => {
	const term = search.value.trim().toLowerCase();
	return schedules.value.filter((schedule) => {
		if (typeFilter.value !== 'all' && scheduleKind(schedule.type) !== typeFilter.value) return false;
		if (!term) return true;
		return schedule.name.toLowerCase().includes(term) || preview(schedule).toLowerCase().includes(term);
	});
});

const targetSummary = (schedule: Schedule) => {
	if (schedule.type === 'backup') return schedule.profile_backup_id || schedule.details?.profile_backup_id ? t('The devices of the profile') : t('The backup’s device');
	const parts = [];
	if (schedule.client_ids?.length) parts.push(tn('{n} device', '{n} devices', schedule.client_ids.length));
	if (schedule.group_ids?.length) parts.push(tn('{n} group', '{n} groups', schedule.group_ids.length));
	if (schedule.tags?.tags?.length) {
		const or = schedule.tags.operator === 'OR';
		const list = language() === 'en'
			? schedule.tags.tags.join(or ? ' or ' : ' and ') // i18n-ignore
			: new Intl.ListFormat(intlLocale(), { type: or ? 'disjunction' : 'conjunction' }).format(schedule.tags.tags);
		parts.push(t('tags: {list}', { list }));
	}
	return parts.join(', ') || '—';
};

// ?history=<schedule id> opens its run history (linked from run rows that came from a schedule).
const route = useRoute();
const router = useRouter();
const historySchedule = computed(() => {
	const id = String(route.query.history ?? '');
	return id ? schedules.value.find(s => s.id === id) ?? null : null;
});
const openHistory = (schedule: Schedule) => {
	router.push({ query: { ...route.query, history: schedule.id } });
};
const closeHistory = () => {
	const { history: _history, ...rest } = route.query;
	router.replace({ query: rest });
};

const triggerDelete = (schedule: Schedule) => {
	activeSchedule.value = schedule;
	deleteConfirmOpen.value = true;
};

const confirmDelete = async () => {
	if (!activeSchedule.value) return;
	await $api.schedules.delete(activeSchedule.value.id);
	snackbar.add({ type: 'success', text: t('Schedule deleted') });
	deleteConfirmOpen.value = false;
	await refresh();
};
</script>

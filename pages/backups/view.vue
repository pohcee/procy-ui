<!--
	One backup: how it is doing, what was copied and when (its sets), its settings, the schedules that run it and its
	recent runs. Administrators run, pause, accept a smaller backup, change and delete it.
-->
<template>
	<new-page-wrapper>
		<AppPage>
			<template #header>
				<div class="min-w-0">
					<NuxtLink
						:to="BACKUPS_PAGE"
						class="mb-2 inline-flex min-h-[32px] items-center gap-1 rounded text-[13px] font-medium text-app-link hover:underline"
					>
						<ChevronLeft
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('All backups') }}
					</NuxtLink>
					<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
						<h1 class="text-2xl font-bold tracking-tight text-app-text [overflow-wrap:anywhere] sm:text-[28px] sm:leading-tight">
							{{ backup?.name || t('Backup') }}
						</h1>
						<StateChip
							v-if="view"
							:state="view"
						/>
					</div>
					<p
						v-if="backup"
						class="mt-1.5 text-sm text-app-text-3"
					>
						<AppRich :text="t('From {device} to {location}')">
							<template #device>
								<NuxtLink
									:to="storageTab(backup.client_id)"
									class="font-mono font-medium text-app-text hover:text-app-link hover:underline"
								>{{ backup.client_name || backup.client_id }}</NuxtLink>
							</template>
							<template #location>
								<span class="font-medium text-app-text">{{ backup.location_name || t('Unknown location') }}</span>
							</template>
						</AppRich>
					</p>
				</div>
			</template>
			<template
				v-if="backup && isAdmin"
				#actions
			>
				<AppButton
					variant="sky"
					:disabled="busy || backup.paused || backup.state === 'running' || backup.state === 'unsupported'"
					:title="backup.paused ? t('The backup is paused. Resume it to run it.') : undefined"
					@click="act('run')"
				>
					<Play
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Run now') }}
				</AppButton>
				<AppButton
					variant="secondary"
					:disabled="busy"
					:title="backup.paused ? undefined : backup.state === 'running' || backup.state === 'waiting_device' ? t('Pausing ends the run that is going.') : t('Schedules skip it and no alerts are sent until it is resumed.')"
					@click="act(backup.paused ? 'resume' : 'pause')"
				>
					<component
						:is="backup.paused ? PlayCircle : Pause"
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ backup.paused ? t('Resume') : t('Pause') }}
				</AppButton>
				<RowActions
					v-if="!backup.profile_id"
					:label="t('More actions for {name}', { name: backup.name })"
					:items="[
						{ label: t('Edit'), icon: Pencil, action: () => (editOpen = true) },
						{ label: t('Delete'), icon: Trash2, danger: true, action: askDelete },
					]"
				/>
			</template>

			<p
				v-if="state === 'loading'"
				role="status"
				class="py-10 text-center text-sm text-app-text-3"
			>
				{{ t('Loading the backup…') }}
			</p>
			<div
				v-else-if="state === 'error'"
				role="alert"
				class="rounded-xl border border-app-border bg-app-surface px-6 py-10 text-center"
			>
				<p class="text-sm font-medium text-app-text">
					{{ notFound ? t('Backup not found') : t('Couldn’t load the backup') }}
				</p>
				<p class="mt-1 text-[13px] text-app-text-3 [overflow-wrap:anywhere]">
					{{ notFound ? t('It may have been deleted, or you may not see its device.') : loadError }}
				</p>
				<AppButton
					v-if="!notFound"
					class="mt-4"
					variant="secondary"
					@click="load"
				>
					{{ t('Try again') }}
				</AppButton>
			</div>
			<template v-else-if="backup && view">
				<p
					v-if="actionError"
					role="alert"
					class="rounded-[10px] bg-app-danger-bg px-3.5 py-3 text-[13px] text-app-danger [overflow-wrap:anywhere]"
				>
					{{ actionError }}
				</p>

				<!-- Smaller than usual: accept -->
				<div
					v-if="backup.state === 'smaller'"
					role="status"
					class="flex flex-col gap-3 rounded-[14px] border border-app-warn/40 bg-app-warn-row p-4 sm:flex-row sm:items-start"
				>
					<TriangleAlert
						class="h-5 w-5 shrink-0 text-app-warn"
						aria-hidden="true"
					/>
					<div class="min-w-0 flex-1 text-sm text-app-text-2">
						<p class="font-medium text-app-text">
							{{ view.detail }}
						</p>
						<p class="mt-1 text-[13px]">
							{{ t('Check that the device made it right, for example that nothing was missing. Accepting says it is right: Procy then keeps and deletes backups as usual. Without accepting, nothing is deleted until a backup of the usual size arrives.') }}
						</p>
					</div>
					<AppButton
						v-if="isAdmin"
						:disabled="busy"
						class="shrink-0"
						@click="act('accept')"
					>
						{{ t('Accept') }}
					</AppButton>
				</div>
				<div
					v-else-if="view.detail"
					:class="['rounded-[14px] border px-4 py-3 text-[13px] [overflow-wrap:anywhere]', view.tone === 'danger' ? 'border-app-danger/30 bg-app-danger-bg text-app-danger' : view.tone === 'warn' ? 'border-app-warn/40 bg-app-warn-row text-app-text-2' : 'border-app-border bg-app-surface text-app-text-2']"
					:role="view.tone === 'danger' ? 'alert' : 'status'"
				>
					{{ view.detail }}
				</div>
				<p
					v-if="backup.profile_id"
					class="text-[13px] text-app-text-3"
				>
					{{ t('The device profile {profile} made this backup. Change it in the profile; here it can be run and paused.', { profile: backup.profile_name || backup.profile_id }) }}
				</p>

				<!-- Facts -->
				<dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
					<div
						v-for="fact in facts"
						:key="fact.label"
						class="rounded-xl border border-app-border bg-app-surface px-4 py-3"
					>
						<dt class="text-xs font-medium text-app-text-3">
							{{ fact.label }}
						</dt>
						<dd class="mt-1 text-[15px] font-semibold text-app-text [overflow-wrap:anywhere]">
							{{ fact.value }}
						</dd>
						<dd
							v-if="fact.note"
							class="mt-0.5 truncate text-xs text-app-text-3"
						>
							{{ fact.note }}
						</dd>
					</div>
				</dl>

				<!-- Sets -->
				<AppCard
					:title="t('Copied backups')"
					:description="t('Each backup the device made and Procy copied, newest first.')"
					flush
				>
					<template
						v-if="deletedCount"
						#actions
					>
						<OpCheckbox v-model="showDeleted">
							{{ tn('Show {n} deleted', 'Show {n} deleted', deletedCount) }}
						</OpCheckbox>
					</template>
					<p
						v-if="!shownSets.length"
						class="px-4 py-8 text-center text-[13px] text-app-text-3"
					>
						{{ t('Nothing copied yet.') }}
					</p>
					<template v-else>
						<div
							v-list-scroll
							class="hidden overflow-x-auto md:block"
						>
							<table class="w-full min-w-[720px] border-collapse text-[13px]">
								<thead>
									<tr class="bg-app-surface-2">
										<th
											v-for="col in setColumns"
											:key="col"
											scope="col"
											class="whitespace-nowrap border-b border-app-border px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4"
										>
											{{ col }}
										</th>
									</tr>
								</thead>
								<tbody>
									<tr
										v-for="set in shownSets"
										:key="set.name + set.made_at"
										:class="set.state === 'deleted' ? 'text-app-text-3' : 'text-app-text-2'"
									>
										<td class="max-w-[260px] truncate border-b border-app-border-subtle py-2.5 pl-4 pr-3 font-mono text-app-text">
											{{ set.name }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5">
											{{ dateText(set.made_at) }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5">
											{{ dateText(set.completed_at) }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-right tabular-nums">
											{{ count(set.files) }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-right tabular-nums">
											{{ formatStorageBytes(set.bytes) }}
										</td>
										<td class="border-b border-app-border-subtle py-2.5 pl-3 pr-4">
											<span :class="['inline-flex whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-semibold', TONE_CLASSES[setTone(set)]]">{{ setStateText(set) }}</span>
											<span
												v-if="set.message"
												class="mt-0.5 block text-xs text-app-danger"
											>{{ set.message }}</span>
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
								v-for="set in shownSets"
								:key="set.name + set.made_at"
								class="flex flex-col gap-1 px-4 py-3"
							>
								<span class="flex items-start justify-between gap-3">
									<span class="min-w-0 truncate font-mono text-[13px] text-app-text">{{ set.name }}</span>
									<span :class="['shrink-0 rounded-md px-2 py-[3px] text-xs font-semibold', TONE_CLASSES[setTone(set)]]">{{ setStateText(set) }}</span>
								</span>
								<span class="text-xs text-app-text-3">
									{{ t('Made {made}, arrived {arrived}', { made: dateText(set.made_at), arrived: dateText(set.completed_at) }) }}
								</span>
								<span class="text-xs text-app-text-3">
									{{ tn('{n} file', '{n} files', set.files, { n: count(set.files) }) }} · {{ formatStorageBytes(set.bytes) }}
								</span>
							</li>
						</ul>
					</template>
				</AppCard>

				<div class="grid gap-6 lg:grid-cols-2">
					<!-- Settings -->
					<AppCard :title="t('Settings')">
						<dl class="flex flex-col gap-3 text-[13px]">
							<div
								v-for="row in settings"
								:key="row.label"
								class="grid gap-0.5 sm:grid-cols-[minmax(0,160px)_1fr] sm:gap-3"
							>
								<dt class="text-app-text-3">
									{{ row.label }}
								</dt>
								<dd :class="['text-app-text [overflow-wrap:anywhere]', row.mono ? 'font-mono' : '']">
									<template v-if="Array.isArray(row.value)">
										<p
											v-for="line in row.value"
											:key="line"
										>
											{{ line }}
										</p>
									</template>
									<template v-else>
										{{ row.value }}
									</template>
								</dd>
							</div>
						</dl>
					</AppCard>

					<div class="flex flex-col gap-6">
						<!-- Schedules -->
						<AppCard
							:title="t('Schedules')"
							:description="t('A schedule of type Backup says when it runs.')"
						>
							<p
								v-if="!backup.schedules.length"
								class="text-[13px] text-app-text-3"
							>
								{{ t('No schedule runs it. It runs only when someone uses Run now.') }}
							</p>
							<ul
								v-else
								v-list-scroll
								class="flex flex-col gap-2"
							>
								<li
									v-for="s in backup.schedules"
									:key="s.id"
									class="flex flex-wrap items-center justify-between gap-2 text-[13px]"
								>
									<span class="min-w-0">
										<span class="block font-medium text-app-text">{{ s.name }}</span>
										<span
											v-if="s.schedule"
											class="block text-xs text-app-text-3"
										>{{ scheduleText(s) }}</span>
									</span>
									<NuxtLink
										:to="{ path: '/schedules', query: { history: s.id } }"
										class="text-xs font-medium text-app-link hover:underline"
									>
										{{ t('Run history') }}
									</NuxtLink>
								</li>
							</ul>
							<AppButton
								v-if="isAdmin && !backup.schedules.length && !backup.profile_id"
								class="mt-3"
								size="sm"
								variant="secondary"
								@click="editOpen = true"
							>
								<Plus
									class="h-4 w-4"
									aria-hidden="true"
								/>
								{{ t('Add a schedule') }}
							</AppButton>
						</AppCard>

						<!-- Runs -->
						<AppCard
							:title="t('Recent runs')"
							flush
						>
							<p
								v-if="!runs.length"
								class="px-4 py-6 text-center text-[13px] text-app-text-3"
							>
								{{ t('No runs yet.') }}
							</p>
							<ul
								v-else
								class="divide-y divide-app-border-subtle"
							>
								<li
									v-for="(run, i) in runs.slice(0, 10)"
									:key="run.id || i"
									class="flex flex-col gap-1 px-4 py-3 text-[13px]"
								>
									<span class="flex flex-wrap items-center justify-between gap-2">
										<span class="text-app-text">{{ dateText(run.started_at || run.requested_at) }}</span>
										<span :class="['rounded-md px-2 py-[3px] text-xs font-semibold', TONE_CLASSES[runTone(run)]]">{{ runStateText(run) }}</span>
									</span>
									<span class="text-xs text-app-text-3">
										{{ run.schedule_id || run.requested_by === 'schedule' ? t('By a schedule') : t('Run now by {user}', { user: run.requested_by || '—' }) }}<template v-if="runDetail(run)">
											· {{ runDetail(run) }}
										</template>
									</span>
									<span
										v-if="run.message"
										:class="['text-xs [overflow-wrap:anywhere]', run.state === 'failed' ? 'text-app-danger' : 'text-app-text-3']"
									>{{ run.message }}</span>
								</li>
							</ul>
						</AppCard>
					</div>
				</div>
			</template>

			<BackupDialog
				v-model="editOpen"
				:devices="[]"
				:locations="locations"
				:existing="backup"
				@saved="load"
			/>
			<Modal
				v-model="deleteOpen"
				:title="t('Delete this backup?')"
				:ok-text="t('Delete')"
				:cancel-text="t('Cancel')"
				:show-cancel="true"
				:ok-disabled="busy"
				@ok="remove"
			>
				<p class="text-sm text-app-text-2">
					{{ t('Procy stops copying and forgets this backup. Nothing in the bucket is deleted: the backups copied so far stay there.') }}
				</p>
				<p
					v-if="backup?.schedules.length"
					class="mt-2 text-sm text-app-text-2"
				>
					{{ t('Schedules that run it must be deleted first, on the Schedules page.') }}
				</p>
				<div
					v-if="blockingSchedules.length"
					role="alert"
					class="mt-2 text-sm"
				>
					<p class="st-error">
						{{ tn('This schedule runs the backup. Delete it first, or change it to run another backup:', 'These schedules run the backup. Delete them first, or change them to run another backup:', blockingSchedules.length) }}
					</p>
					<ul class="mt-1 list-disc pl-5">
						<li
							v-for="s in blockingSchedules"
							:key="s.id"
						>
							<NuxtLink
								:to="{ path: '/schedules', query: { history: s.id } }"
								class="text-app-accent hover:underline"
							>{{ s.name }}</NuxtLink>
						</li>
					</ul>
				</div>
				<p
					v-else-if="deleteError"
					role="alert"
					class="st-error mt-2"
				>
					{{ deleteError }}
				</p>
			</Modal>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { ChevronLeft, Pause, Pencil, Play, PlayCircle, Plus, Trash2, TriangleAlert } from 'lucide-vue-next';
import AppCard from '~/components/app/AppCard.vue';
import AppRich from '~/components/app/AppRich.vue';
import BackupDialog from '~/components/backups/BackupDialog.vue';
import Modal from '~/components/Modal.vue';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import RowActions from '~/components/settings/RowActions.vue';
import StateChip from '~/components/storage/StateChip.vue';
import type { Backup, BackupRun, BackupSet, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import { firstQuery } from '~/utils/tunnelList';
import {
	BACKUPS_PAGE, backupState, keepLines, lastBackupText, mostKept, patternExample, runDetail, runStateText, runTone, scheduleText, setStateText, setTone,
	schedulesInError, usualBytesOf, withScheduleTimes,
} from '~/utils/backups';
import { intlLocale, t, tn } from '~/utils/i18n';
import { TONE_CLASSES, bucketPath, storageTab } from '~/utils/storage';
import { formatStorageBytes } from '~/utils/usage';

definePageMeta({ key: route => route.fullPath });

const route = useRoute();
const router = useRouter();
const { $api } = useNuxtApp();
const { isAdmin, profileReady } = useIsAdmin();
// A query, not a path part: the server serves only the generated pages, so /backups/<id> would be a 404 there.
const id = computed(() => firstQuery(route.query.id));

const backup = ref<Backup | null>(null);
const sets = ref<BackupSet[]>([]);
const runs = ref<BackupRun[]>([]);
const state = ref<'loading' | 'ready' | 'error'>('loading');
const loadError = ref('');
const notFound = ref(false);
const now = ref(new Date());

useHead({ title: () => backup.value?.name || t('Backup') });

const load = async () => {
	try {
		const [b, s, r, schedules] = await Promise.all([
			$api.backups.get(id.value),
			$api.backups.sets(id.value).catch(() => sets.value),
			$api.backups.runs(id.value).catch(() => runs.value),
			$api.schedules.list().then(x => x.data ?? []).catch(() => []),
		]);
		backup.value = withScheduleTimes([b], schedules)[0]!;
		sets.value = s;
		runs.value = r;
		now.value = new Date();
		state.value = 'ready';
	}
	catch (e) {
		if (state.value === 'ready') return;
		notFound.value = httpStatusOf(e) === 404;
		loadError.value = apiErrorMessage(e);
		state.value = 'error';
	}
};
watch(id, load, { immediate: true });
const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (visibility.value === 'visible' && state.value === 'ready') void load();
}, 15_000);

const view = computed(() => (backup.value ? backupState(backup.value, now.value, usualBytesOf(sets.value)) : null));
const count = (n: number) => new Intl.NumberFormat(intlLocale('en-US')).format(n);
const dateText = (iso: string | null | undefined) => (iso
	? new Intl.DateTimeFormat(intlLocale('en-US'), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
	: '—');

// The locations give the bucket's path; GET /storage/locations is administrators'.
const locations = ref<StorageLocation[]>([]);
watch([profileReady, isAdmin], async ([ready, admin]) => {
	if (!ready || !admin) return;
	try {
		locations.value = await $api.storage.locations();
	}
	catch {
		// The settings name the location without its bucket.
	}
}, { immediate: true });
const location = computed(() => locations.value.find(l => l.id === backup.value?.location_id) ?? null);
const windows = computed(() => /^[a-z]:/i.test(backup.value?.source_path ?? ''));

const facts = computed(() => {
	const b = backup.value!;
	return [
		{ label: t('Last backup'), value: lastBackupText(b, now.value), note: b.last_set?.name ?? '' },
		{ label: t('Size'), value: b.last_set ? formatStorageBytes(b.last_set.bytes) : '—', note: b.last_set ? tn('{n} file', '{n} files', b.last_set.files, { n: count(b.last_set.files) }) : '' },
		{ label: t('Kept'), value: t('{n} of {most}', { n: b.kept_count, most: mostKept(b.keep_weekly, b.keep_latest) }), note: b.kept_bytes ? t('{size} in the bucket', { size: formatStorageBytes(b.kept_bytes) }) : '' },
		{ label: t('Alert'), value: b.alert_after_h ? t('after {n} h', { n: b.alert_after_h }) : t('Off'), note: b.late_since ? t('Late since {time}', { time: dateText(b.late_since) }) : '' },
	];
});

const settings = computed((): { label: string; value: string | string[]; mono?: boolean }[] => {
	const b = backup.value!;
	return [
		{ label: t('Device'), value: b.client_name || b.client_id, mono: true },
		{ label: t('Which entries are backups'), value: patternExample(b.source_path, b.pattern, windows.value), mono: true },
		{ label: t('Storage location'), value: location.value ? bucketPath(location.value, b.prefix) : `${b.location_name} · ${b.prefix}`, mono: !!location.value },
		{ label: t('What to keep'), value: keepLines(b.keep_weekly, b.keep_latest) },
		{ label: t('Finished after no change for'), value: t('{n} min', { n: Math.round(b.settle_s / 60) }) },
		{ label: t('Speed limit'), value: b.rate_kbps ? t('{speed} Mbit/s', { speed: Number((b.rate_kbps / 1000).toFixed(2)) }) : t('No limit') },
		{ label: t('Skip files named'), value: b.skip.length ? b.skip.join(', ') : '—', mono: !!b.skip.length },
	];
});

const showDeleted = ref(false);
const deletedCount = computed(() => sets.value.filter(s => s.state === 'deleted').length);
const shownSets = computed(() => (showDeleted.value ? sets.value : sets.value.filter(s => s.state !== 'deleted')));
const setColumns = computed(() => [t('Name'), t('Made'), t('Arrived'), t('Files'), t('Size'), t('State')]);

// ---- Actions ----
const busy = ref(false);
const actionError = ref('');
const act = async (action: 'run' | 'pause' | 'resume' | 'accept') => {
	if (!backup.value) return;
	busy.value = true;
	actionError.value = '';
	try {
		await $api.backups.action(backup.value.id, action);
		await load();
	}
	catch (e) {
		actionError.value = apiErrorMessage(e);
	}
	finally {
		busy.value = false;
	}
};

const editOpen = ref(false);
const deleteOpen = ref(false);
const deleteError = ref('');
const blockingSchedules = ref<{ id: string; name: string }[]>([]);
const askDelete = () => {
	deleteError.value = '';
	blockingSchedules.value = [];
	deleteOpen.value = true;
};
const remove = async () => {
	if (!backup.value) return;
	busy.value = true;
	try {
		await $api.backups.remove(backup.value.id);
		deleteOpen.value = false;
		await router.push(BACKUPS_PAGE);
	}
	catch (e) {
		deleteError.value = apiErrorMessage(e);
		blockingSchedules.value = schedulesInError(e);
	}
	finally {
		busy.value = false;
	}
};
</script>

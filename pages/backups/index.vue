<!--
	Backups: every backup the user can see, those that need someone first. ?add=<device id> opens the form for a new
	backup of that device (the device's Cloud storage tab links here).
-->
<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Backups')"
			:description="t('Copies of the backups your devices make, in your own Google Cloud Storage bucket.')"
		>
			<template
				v-if="backups && isAdmin && state !== 'error'"
				#actions
			>
				<AppButton
					variant="sky"
					@click="openAdd('')"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Add backup') }}
				</AppButton>
			</template>

			<div
				v-if="!backups"
				class="rounded-xl border border-app-border bg-app-surface px-6 py-12 text-center text-sm text-app-text-3"
			>
				{{ t('This server doesn’t have backups.') }}
			</div>
			<template v-else>
				<div
					v-if="attention.length"
					role="status"
					class="flex items-start gap-2.5 rounded-xl border border-app-danger/30 bg-app-danger-bg px-4 py-3 text-[13px] text-app-text-2"
				>
					<TriangleAlert
						class="mt-px h-4 w-4 shrink-0 text-app-danger"
						aria-hidden="true"
					/>
					<span>{{ tn('{n} backup needs attention.', '{n} backups need attention.', attention.length) }}</span>
				</div>

				<section class="overflow-hidden rounded-xl border border-app-border bg-app-surface">
					<OpEmpty
						v-if="state === 'loading'"
						loading
						:title="t('Loading backups…')"
					/>
					<div
						v-else-if="state === 'error'"
						class="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm"
					>
						<p class="text-app-text-2 [overflow-wrap:anywhere]">
							{{ t('Couldn’t load the backups: {reason}', { reason: loadError }) }}
						</p>
						<AppButton
							variant="secondary"
							@click="load"
						>
							{{ t('Try again') }}
						</AppButton>
					</div>
					<OpEmpty
						v-else-if="!list.length"
						:icon="Archive"
						:title="t('No backups yet')"
						:description="t('Your devices make backups into a folder; Procy copies the newest one to your bucket on a schedule and keeps one per week. You get an email when backups stop arriving.')"
					>
						<AppButton
							v-if="isAdmin"
							variant="sky"
							@click="openAdd('')"
						>
							<Plus
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ t('Add backup') }}
						</AppButton>
					</OpEmpty>
					<template v-else>
						<div
							v-list-scroll
							class="hidden overflow-x-auto md:block"
						>
							<table class="w-full min-w-[860px] border-collapse">
								<thead>
									<tr class="bg-app-surface-2">
										<th
											v-for="col in columns"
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
										v-for="row in rows"
										:key="row.backup.id"
										class="hover:bg-app-hover"
									>
										<td class="border-b border-app-border-subtle py-3 pl-4 pr-3 align-middle text-[13px]">
											<NuxtLink
												:to="backupPage(row.backup.id)"
												class="block max-w-[260px] truncate font-medium text-app-text hover:text-app-link hover:underline"
											>
												{{ row.backup.name }}
											</NuxtLink>
											<span class="mt-0.5 block max-w-[260px] truncate font-mono text-xs text-app-text-3">{{ row.backup.client_name || row.backup.client_id }}</span>
										</td>
										<td class="border-b border-app-border-subtle px-3 py-3 align-middle">
											<StateChip :state="row.state" />
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 align-middle text-[13px]">
											<span :class="row.backup.last_set ? 'text-app-text' : 'text-app-text-3'">{{ lastBackupText(row.backup) }}</span>
											<span
												v-if="row.backup.last_set"
												class="mt-0.5 block max-w-[200px] truncate font-mono text-xs text-app-text-3"
											>{{ row.backup.last_set.name }}</span>
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 align-middle text-[13px] text-app-text-2">
											{{ row.backup.last_set ? formatStorageBytes(row.backup.last_set.bytes) : '—' }}
										</td>
										<td class="border-b border-app-border-subtle px-3 py-3 align-middle text-[13px] text-app-text-2">
											<span class="block max-w-[220px]">{{ row.backup.paused ? t('Paused') : whenText(row.backup) }}</span>
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle py-3 pl-3 pr-4 align-middle text-[13px] text-app-text-2">
											{{ t('{n} of {most}', { n: row.backup.kept_count, most: mostKept(row.backup.keep_weekly, row.backup.keep_latest) }) }}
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
								v-for="row in rows"
								:key="row.backup.id"
							>
								<NuxtLink
									:to="backupPage(row.backup.id)"
									class="flex flex-col gap-1.5 px-4 py-3.5 hover:bg-app-hover"
								>
									<span class="flex items-start justify-between gap-3">
										<span class="min-w-0">
											<span class="block truncate text-sm font-medium text-app-text">{{ row.backup.name }}</span>
											<span class="block truncate font-mono text-xs text-app-text-3">{{ row.backup.client_name || row.backup.client_id }}</span>
										</span>
										<StateChip :state="row.state" />
									</span>
									<span class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-app-text-3">
										<span>{{ t('Last backup {age}', { age: lastBackupText(row.backup) }) }}</span>
										<span v-if="row.backup.last_set">{{ formatStorageBytes(row.backup.last_set.bytes) }}</span>
										<span>{{ row.backup.paused ? t('Paused') : whenText(row.backup) }}</span>
										<span>{{ t('{n} of {most} kept', { n: row.backup.kept_count, most: mostKept(row.backup.keep_weekly, row.backup.keep_latest) }) }}</span>
									</span>
								</NuxtLink>
							</li>
						</ul>
					</template>
				</section>
			</template>

			<BackupDialog
				v-model="dialogOpen"
				:devices="devices"
				:locations="locations"
				:device-id="addFor"
				@saved="onSaved"
			/>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { Archive, Plus, TriangleAlert } from 'lucide-vue-next';
import BackupDialog from '~/components/backups/BackupDialog.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import StateChip from '~/components/storage/StateChip.vue';
import type { Backup, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { backupPage, backupState, lastBackupText, mostKept, needsAttention, sortBackups, whenText, withScheduleTimes } from '~/utils/backups';
import { t, tn } from '~/utils/i18n';
import { formatStorageBytes } from '~/utils/usage';

useHead({ title: () => t('Backups') });

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const { backups } = useCapabilities();
const { isAdmin, profileReady } = useIsAdmin();

const list = ref<Backup[]>([]);
const state = ref<'loading' | 'ready' | 'error'>('loading');
const loadError = ref('');
const now = ref(new Date());

const load = async () => {
	if (!backups.value) return;
	try {
		const [found, schedules] = await Promise.all([
			$api.backups.list(),
			// The schedules give the times; without them the list still shows their names.
			$api.schedules.list().then(r => r.data ?? []).catch(() => []),
		]);
		list.value = withScheduleTimes(found, schedules);
		now.value = new Date();
		state.value = 'ready';
	}
	catch (e) {
		loadError.value = apiErrorMessage(e);
		if (state.value !== 'ready') state.value = 'error';
	}
};
watch(backups, load, { immediate: true });
const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (visibility.value === 'visible' && state.value === 'ready') void load();
}, 30_000);

const rows = computed(() => sortBackups(list.value).map(backup => ({ backup, state: backupState(backup, now.value) })));
const attention = computed(() => list.value.filter(needsAttention));
const columns = computed(() => [t('Backup'), t('State'), t('Last backup'), t('Size'), t('When'), t('Kept')]);

// ---- Add ----
const { devices, load: loadDevices } = useAllDevices();
const locations = ref<StorageLocation[]>([]);
const dialogOpen = ref(false);
const addFor = ref('');
const openAdd = (deviceId: string) => {
	addFor.value = deviceId;
	dialogOpen.value = true;
};
// The form's choices, for administrators.
watch([profileReady, isAdmin], async ([ready, admin]) => {
	if (!ready || !admin || !backups.value) return;
	void loadDevices();
	try {
		locations.value = await $api.storage.locations();
	}
	catch {
		// The form says there is no location to choose.
	}
	const add = route.query.add;
	if (typeof add === 'string') {
		openAdd(add);
		const { add: _add, ...rest } = route.query;
		void router.replace({ query: rest });
	}
}, { immediate: true });

// A new backup opens its page once the form has closed (it stays open when the schedule couldn't be saved).
const onSaved = async (backup: Backup) => {
	void load();
	await nextTick();
	if (!dialogOpen.value) void router.push(backupPage(backup.id));
};
</script>

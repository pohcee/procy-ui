<!--
	Storage locations of the organization: Google Cloud Storage buckets that devices copy folders to and use as cloud
	drives. Everyone sees them; administrators with the vault permission add, change, check and delete them.
-->
<template>
	<SettingsLayout
		:heading="t('Cloud storage')"
		:description="t('Buckets in your Google Cloud Storage that devices copy folders to and use as drives.')"
	>
		<template
			v-if="canManage && storage"
			#actions
		>
			<AppButton
				variant="sky"
				@click="openDialog(null)"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add location') }}
			</AppButton>
		</template>

		<div
			v-if="!storage"
			class="rounded-xl border border-app-border bg-app-surface px-6 py-12 text-center text-sm text-app-text-3"
		>
			{{ t('This server doesn’t have cloud storage.') }}
		</div>
		<template v-else>
			<p class="flex items-start gap-2.5 rounded-xl border border-app-sky/30 bg-app-sky-bg/50 px-4 py-3 text-[13px] text-app-text-2">
				<ShieldCheck
					class="mt-px h-4 w-4 shrink-0 text-app-sky"
					aria-hidden="true"
				/>
				<span>
					{{ t('File contents go directly between your devices and your bucket; Procy never receives them. You pay Google for the bucket.') }}
					<a
						:href="docsPath(STORAGE_DOCS_URL)"
						target="_blank"
						rel="noopener"
						class="rounded font-medium text-app-link underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					>{{ t('How to set up a bucket') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
				</span>
			</p>

			<AppCard flush>
				<p
					v-if="state === 'loading'"
					class="px-4 py-10 text-center text-sm text-app-text-3"
					role="status"
				>
					{{ t('Loading storage locations…') }}
				</p>
				<div
					v-else-if="state === 'error'"
					class="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm"
				>
					<p class="text-app-text-2 [overflow-wrap:anywhere]">
						{{ t('Couldn’t load the storage locations: {reason}', { reason: loadError }) }}
					</p>
					<AppButton
						variant="secondary"
						@click="load"
					>
						{{ t('Try again') }}
					</AppButton>
				</div>
				<div
					v-else-if="!locations.length"
					class="flex flex-col items-center gap-2 px-4 py-12 text-center"
				>
					<span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-app-sky-bg text-app-sky">
						<Cloud
							class="h-6 w-6"
							aria-hidden="true"
						/>
					</span>
					<p class="mt-1 text-sm font-medium text-app-text">
						{{ t('No storage locations yet') }}
					</p>
					<p class="max-w-md text-[13px] text-app-text-3">
						{{ canManage
							? t('Add a bucket, then copy folders of a device to it or make it a drive on the device’s Cloud storage tab.')
							: t('An administrator with the vault permission can add one.') }}
					</p>
				</div>
				<ul
					v-else
					class="divide-y divide-app-border-subtle"
				>
					<li
						v-for="location in locations"
						:key="location.id"
						class="flex flex-col gap-3 px-4 py-4"
					>
						<div class="flex flex-wrap items-start gap-x-4 gap-y-3">
							<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app-sky-bg text-app-sky">
								<Cloud
									class="h-5 w-5"
									aria-hidden="true"
								/>
							</span>
							<div class="min-w-[min(100%,220px)] flex-1">
								<h3 class="text-[15px] font-semibold text-app-text [overflow-wrap:anywhere]">
									{{ location.name }}
								</h3>
								<p class="mt-0.5 font-mono text-[13px] text-app-text-2 [overflow-wrap:anywhere]">
									{{ bucketPath(location) }}
								</p>
								<p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-app-text-3">
									<span class="inline-flex items-center gap-1">
										<KeyRound
											v-if="location.access === 'key'"
											class="h-3.5 w-3.5"
											aria-hidden="true"
										/>
										<Monitor
											v-else
											class="h-3.5 w-3.5"
											aria-hidden="true"
										/>
										{{ location.access === 'key'
											? (location.key_email ? t('Service account {account}', { account: location.key_email }) : t('Service account key'))
											: t('The device’s own access') }}
									</span>
									<span>{{ usedText(location.id) }}</span>
								</p>
							</div>
							<div
								v-if="canManage"
								class="flex flex-wrap items-center gap-1.5"
							>
								<AppButton
									v-if="location.access === 'key'"
									size="sm"
									variant="secondary"
									:disabled="checks[location.id]?.state === 'checking'"
									@click="check(location)"
								>
									<ShieldCheck
										class="h-4 w-4"
										aria-hidden="true"
									/>
									{{ t('Check access') }}
								</AppButton>
								<RowActions
									:label="t('More actions for {name}', { name: location.name })"
									:items="[
										{ label: t('Edit'), icon: Pencil, action: () => openDialog(location) },
										{ label: t('Delete'), icon: Trash2, danger: true, action: () => askDelete(location) },
									]"
								/>
							</div>
						</div>
						<div
							v-if="checks[location.id]"
							class="rounded-[10px] border border-app-border bg-app-surface-2 px-3.5 py-3 sm:ml-14"
						>
							<p
								v-if="checks[location.id]!.state === 'checking'"
								role="status"
								class="text-[13px] text-app-text-3"
							>
								{{ t('Checking access…') }}
							</p>
							<p
								v-else-if="checks[location.id]!.state === 'failed'"
								role="alert"
								class="text-[13px] text-app-danger [overflow-wrap:anywhere]"
							>
								{{ checks[location.id]!.error }}
							</p>
							<CheckResult
								v-else-if="checks[location.id]!.result"
								:check="checks[location.id]!.result!"
							/>
						</div>
					</li>
				</ul>
			</AppCard>
			<p
				v-if="profileReady && !canManage"
				class="text-[13px] text-app-text-3"
			>
				{{ t('Only administrators with the vault permission can change storage locations.') }}
			</p>

			<SharedStorageSection
				v-if="profileReady && state === 'ready'"
				:is-admin="isAdmin"
				:locations="locations"
			/>
		</template>

		<LocationDialog
			v-model="dialogOpen"
			:existing="editing"
			@saved="load"
		/>
		<Modal
			v-model="deleteOpen"
			:title="deleting && usesOf(deleting.id).length ? t('Location in use') : t('Delete storage location?')"
			:ok-text="deleting && usesOf(deleting.id).length ? t('Close') : t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="!(deleting && usesOf(deleting.id).length)"
			:ok-disabled="removing"
			@ok="remove"
		>
			<template v-if="deleting && usesOf(deleting.id).length">
				<p class="text-sm text-app-text-2">
					{{ t('{name} can’t be deleted while these use it. Delete them on their devices first:', { name: deleting.name }) }}
				</p>
				<ul class="mt-3 flex flex-col gap-1.5 text-sm">
					<li
						v-for="use in usesOf(deleting.id)"
						:key="use.key"
						class="flex items-center gap-2"
					>
						<span class="rounded-md bg-app-sky-bg px-2 py-0.5 text-xs font-semibold text-app-sky">{{ use.kind }}</span>
						<NuxtLink
							:to="storageTab(use.device)"
							class="font-mono font-medium text-app-text hover:text-app-link hover:underline"
						>
							{{ use.deviceName }}
						</NuxtLink>
					</li>
				</ul>
			</template>
			<template v-else-if="deleting">
				<p class="text-sm text-app-text-2">
					{{ t('Procy forgets {name} and its key. Nothing in the bucket is deleted.', { name: deleting.name }) }}
				</p>
				<p
					v-if="deleteError"
					role="alert"
					class="st-error mt-2"
				>
					{{ deleteError }}
				</p>
			</template>
		</Modal>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { Cloud, KeyRound, Monitor, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-vue-next';
import AppCard from '~/components/app/AppCard.vue';
import Modal from '~/components/Modal.vue';
import RowActions from '~/components/settings/RowActions.vue';
import SettingsLayout from '~/components/settings/SettingsLayout.vue';
import CheckResult from '~/components/storage/CheckResult.vue';
import LocationDialog from '~/components/storage/LocationDialog.vue';
import SharedStorageSection from '~/components/storage/SharedStorageSection.vue';
import type { StorageCheck, StorageCopy, StorageDrive, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { t, tn } from '~/utils/i18n';
import { STORAGE_DOCS_URL, bucketPath, storageTab } from '~/utils/storage';
import { docsPath } from '~/utils/docs';

useHead({ title: () => t('Cloud storage') });

const { $api } = useNuxtApp();
const { storage } = useCapabilities();
const { isAdmin, profileReady } = useIsAdmin();
const { can } = usePermissions();
const canManage = computed(() => isAdmin.value && can('vault'));

const locations = ref<StorageLocation[]>([]);
const copies = ref<StorageCopy[]>([]);
const drives = ref<StorageDrive[]>([]);
const state = ref<'loading' | 'ready' | 'error'>('loading');
const loadError = ref('');

// Administrators list the locations with what uses each (GET /storage/locations is theirs); everyone else sees the
// locations their devices' copies and drives use (GET /storage).
const load = async () => {
	if (!storage.value || !profileReady.value) return;
	try {
		if (isAdmin.value) {
			locations.value = sortByName(await $api.storage.locations());
			copies.value = [];
			drives.value = [];
		}
		else {
			const overview = await $api.storage.overview();
			locations.value = sortByName(overview.locations);
			copies.value = overview.copies;
			drives.value = overview.drives;
		}
		state.value = 'ready';
	}
	catch (e) {
		loadError.value = apiErrorMessage(e);
		if (state.value !== 'ready') state.value = 'error';
	}
};
const sortByName = (list: StorageLocation[]) => [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
watch([storage, profileReady], load, { immediate: true });

const uses = computed(() => locationUses(locations.value, copies.value, drives.value));
const usesOf = (id: string) => (uses.value.get(id) ?? []).map(u => ({
	key: `${u.kind}/${u.id}`, kind: u.kind === 'copy' ? t('Copy') : t('Cloud drive'), device: u.client_id, deviceName: u.client_name || u.client_id,
}));
const usedText = (id: string) => {
	const list = uses.value.get(id) ?? [];
	const c = list.filter(u => u.kind === 'copy').length;
	const d = list.length - c;
	if (!c && !d) return t('Not used yet');
	if (c && d) return t('{copies} and {drives}', { copies: tn('{n} copy', '{n} copies', c), drives: tn('{n} cloud drive', '{n} cloud drives', d) });
	return c ? tn('{n} copy', '{n} copies', c) : tn('{n} cloud drive', '{n} cloud drives', d);
};

// ---- Add and edit ----
const dialogOpen = ref(false);
const editing = ref<StorageLocation | null>(null);
const openDialog = (location: StorageLocation | null) => {
	editing.value = location;
	dialogOpen.value = true;
};

// ---- Check access ----
const checks = ref<Record<string, { state: 'checking' | 'done' | 'failed'; result?: StorageCheck; error?: string }>>({});
const check = async (location: StorageLocation) => {
	checks.value = { ...checks.value, [location.id]: { state: 'checking' } };
	try {
		const result = await $api.storage.checkLocation(location.id);
		checks.value = { ...checks.value, [location.id]: { state: 'done', result } };
	}
	catch (e) {
		checks.value = { ...checks.value, [location.id]: { state: 'failed', error: t('Couldn’t check the access: {reason}', { reason: apiErrorMessage(e) }) } };
	}
};

// ---- Delete ----
const deleteOpen = ref(false);
const deleting = ref<StorageLocation | null>(null);
const removing = ref(false);
const deleteError = ref('');
const askDelete = (location: StorageLocation) => {
	deleting.value = location;
	deleteError.value = '';
	deleteOpen.value = true;
};
const remove = async () => {
	const location = deleting.value;
	if (!location || usesOf(location.id).length) {
		deleteOpen.value = false;
		return;
	}
	removing.value = true;
	try {
		await $api.storage.deleteLocation(location.id);
		deleteOpen.value = false;
		await load();
	}
	catch (e) {
		// Something started using it meanwhile: the list says what.
		deleteError.value = apiErrorMessage(e);
		await load();
	}
	finally {
		removing.value = false;
	}
};
</script>

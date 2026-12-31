<template>
	<!-- The Cloud storage tab of a device: its copies to storage locations, and its cloud drives. -->
	<div class="flex flex-col gap-[30px]">
		<p class="flex items-start gap-2.5 text-[13px] text-app-text-3">
			<span class="shrink-0 rounded-full bg-app-sky-bg px-2 py-0.5 text-xs font-semibold text-app-sky">{{ t('Beta') }}</span>
			<span class="pt-px">
				{{ t('Files go directly between {device} and your Google Cloud Storage bucket; Procy never receives them.', { device: name }) }}
				<a
					:href="docsPath(STORAGE_DOCS_URL)"
					target="_blank"
					rel="noopener"
					class="rounded font-medium text-app-link underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				>{{ t('Read the guide') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
			</span>
		</p>

		<p
			v-if="state === 'loading'"
			role="status"
			:class="noteClass"
		>
			{{ t('Loading cloud storage…') }}
		</p>
		<div
			v-else-if="state === 'error'"
			:class="[noteClass, 'flex flex-wrap items-center gap-3']"
		>
			<p class="min-w-0 flex-1 basis-60 text-app-text-2 [overflow-wrap:anywhere]">
				{{ t('Couldn’t load cloud storage: {error}', { error: errorText }) }}
			</p>
			<AppButton
				variant="secondary"
				@click="retry"
			>
				{{ t('Try again') }}
			</AppButton>
		</div>
		<template v-else>
			<p
				v-if="data?.device.push_error"
				role="status"
				class="rounded-[10px] bg-app-danger-bg px-3.5 py-3 text-[13px] text-app-danger [overflow-wrap:anywhere]"
			>
				{{ t('The settings couldn’t be sent to {device}: {reason}', { device: name, reason: data.device.push_error }) }}
			</p>
			<div
				v-if="support.problem"
				role="status"
				class="flex items-start gap-3 rounded-[14px] border border-app-warn/40 bg-app-warn-row p-4 text-sm text-app-text-2"
			>
				<CloudOff
					class="mt-0.5 h-5 w-5 shrink-0 text-app-warn"
					aria-hidden="true"
				/>
				<div class="min-w-0">
					<p class="font-medium text-app-text">
						{{ support.problem }}
					</p>
					<p class="mt-1 text-[13px] text-app-text-3">
						{{ copies.length || drives.length
							? t('The copies and drives below stay saved and start again once the device can run them.')
							: t('Older clients keep working as before; they just don’t get cloud storage.') }}
					</p>
				</div>
			</div>
			<div
				v-if="!locations.length"
				class="flex flex-wrap items-center gap-3 rounded-[14px] border border-app-border bg-app-surface p-4 text-[13px] text-app-text-2"
			>
				<Cloud
					class="h-5 w-5 shrink-0 text-app-sky"
					aria-hidden="true"
				/>
				<p class="min-w-0 flex-1 basis-60">
					{{ canAddLocation
						? t('Add a storage location first: a Google Cloud Storage bucket and how devices reach it.')
						: t('There are no storage locations yet. An administrator with the vault permission can add one under Settings → Cloud storage.') }}
				</p>
				<AppButton
					v-if="canAddLocation"
					variant="secondary"
					:to="LOCATIONS_PAGE"
				>
					{{ t('Add a location') }}
				</AppButton>
			</div>

			<!-- Copies -->
			<section
				aria-labelledby="storage-copies"
				class="flex flex-col gap-3.5"
			>
				<div class="flex flex-wrap items-end justify-between gap-3">
					<div class="min-w-0">
						<h2
							id="storage-copies"
							class="text-[17px] font-semibold text-app-text"
						>
							<SectionToggle id="storage-copies">
								{{ t('Copies') }}
							</SectionToggle>
						</h2>
						<p class="mt-1 text-[13px] text-app-text-3">
							{{ t('Copy a folder or shared drive to cloud storage, one way or both ways, on a schedule.') }}
						</p>
					</div>
					<AppButton
						v-if="canManage"
						variant="sky"
						:disabled="!support.copies || !locations.length"
						@click="openCopy(null)"
					>
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Add copy') }}
					</AppButton>
				</div>
				<p
					v-if="!copies.length"
					:class="noteClass"
				>
					{{ t('No copies yet.') }}
				</p>
				<ul
					v-else
					v-list-scroll
					class="flex flex-col gap-3"
				>
					<CopyItem
						v-for="copy in copies"
						:key="copy.id"
						:copy="copy"
						:location="locationOf(copy.location_id)"
						:share-title="shareTitleOf(copy.credential_id)"
						:can-manage="canManage"
						:online="online"
						:busy="busy === copy.id"
						@action="action => act(copy, action)"
						@edit="openCopy(copy)"
						@delete="askDelete({ kind: 'copy', item: copy })"
					/>
				</ul>
				<p
					v-if="actionError"
					role="alert"
					class="st-error"
				>
					{{ actionError }}
				</p>
			</section>

			<!-- Cloud drives -->
			<section
				aria-labelledby="storage-drives"
				class="flex flex-col gap-3.5"
			>
				<div class="flex flex-wrap items-end justify-between gap-3">
					<div class="min-w-0">
						<h2
							id="storage-drives"
							class="text-[17px] font-semibold text-app-text"
						>
							<SectionToggle id="storage-drives">
								{{ t('Cloud drives') }}
							</SectionToggle>
						</h2>
						<p class="mt-1 text-[13px] text-app-text-3">
							{{ t('Make a drive on this device that is a cloud storage location. Programs use it like a local disk.') }}
						</p>
					</div>
					<AppButton
						v-if="canManage"
						variant="sky"
						:disabled="!support.drives || !locations.length"
						@click="openDrive(null)"
					>
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Add cloud drive') }}
					</AppButton>
				</div>
				<p
					v-if="support.drivesProblem"
					role="status"
					class="rounded-[10px] bg-app-warn-row px-3.5 py-3 text-[13px] text-app-text-2"
				>
					{{ support.drivesProblem }}
				</p>
				<p
					v-if="!drives.length"
					:class="noteClass"
				>
					{{ t('No cloud drives yet.') }}
				</p>
				<ul
					v-else
					v-list-scroll
					class="flex flex-col gap-3"
				>
					<DriveItem
						v-for="drive in drives"
						:key="drive.id"
						:drive="drive"
						:location="locationOf(drive.location_id)"
						:can-manage="canManage"
						@edit="openDrive(drive)"
						@delete="askDelete({ kind: 'drive', item: drive })"
					/>
				</ul>
			</section>
			<DeviceBackups
				v-if="backups"
				:device-id="deviceId"
				:windows="windows"
				:can-manage="canManage"
			/>
			<p
				v-if="profileReady && !canManage"
				class="text-[13px] text-app-text-3"
			>
				{{ t('Only administrators can add, change or delete copies and cloud drives.') }}
			</p>
		</template>

		<CopyDialog
			v-model="copyOpen"
			:device-id="deviceId"
			:device-name="name"
			:windows="windows"
			:locations="locations"
			:shares="shareList"
			:existing="editingCopy"
			@saved="load"
		/>
		<DriveDialog
			v-model="driveOpen"
			:device-id="deviceId"
			:device-name="name"
			:windows="windows"
			:locations="locations"
			:drives="drives"
			:existing="editingDrive"
			@saved="load"
		/>
		<Modal
			v-model="deleteOpen"
			:title="deleting?.kind === 'copy' ? t('Delete this copy?') : t('Delete this cloud drive?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="removing"
			@ok="remove"
		>
			<p class="text-sm text-app-text-2">
				{{ deleting?.kind === 'copy'
					? t('The copy stops. Nothing is deleted in the bucket or on the device.')
					: t('The device uploads every file that waits, then removes the drive. Nothing is deleted in the bucket.') }}
			</p>
			<p
				v-if="deleteError"
				role="alert"
				class="st-error mt-2"
			>
				{{ deleteError }}
			</p>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { Cloud, CloudOff, Plus } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import { isClientOnline } from '~/components/device/deviceHelpers';
import DeviceBackups from '~/components/backups/DeviceBackups.vue';
import CopyDialog from '~/components/storage/CopyDialog.vue';
import CopyItem from '~/components/storage/CopyItem.vue';
import DriveDialog from '~/components/storage/DriveDialog.vue';
import DriveItem from '~/components/storage/DriveItem.vue';
import { useDeviceStorage } from '~/composables/useDeviceStorage';
import type { Client, Credential, StorageCopy, StorageDrive } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { platformOf } from '~/utils/deviceList';
import { savedShares } from '~/utils/drives';
import { t } from '~/utils/i18n';
import { LOCATIONS_PAGE, STORAGE_DOCS_URL, deviceSupport } from '~/utils/storage';
import { docsPath } from '~/utils/docs';

const props = defineProps<{ device: Client }>();

const noteClass = 'rounded-[14px] border border-app-border bg-app-surface px-[18px] py-5 text-[13px] text-app-text-3';

const { $api } = useNuxtApp();
const { credentials: credentialsOffered, backups } = useCapabilities();
const { isAdmin, profileReady } = useIsAdmin();
const { can } = usePermissions();
const canManage = computed(() => isAdmin.value);
const canAddLocation = computed(() => isAdmin.value && can('vault'));

// The page is made anew for another device.
const deviceId = props.device.id!;
const name = computed(() => props.device.name || deviceId);
const windows = computed(() => platformOf({ ...props.device, id: deviceId }) === 'windows');
const online = computed(() => isClientOnline(props.device));

const { data, locations, state, errorText, load, retry } = useDeviceStorage(deviceId);
const copies = computed(() => data.value?.copies ?? []);
const drives = computed(() => data.value?.drives ?? []);
const support = computed(() => deviceSupport(data.value?.device, { name: name.value, version: props.device.version }));
const locationOf = (id: string) => locations.value.find(l => l.id === id) ?? null;

// Saved shared drives can be copied from.
const credentials = ref<Credential[]>([]);
watch(credentialsOffered, async (offered) => {
	if (!offered) return;
	try {
		credentials.value = await $api.credentials.list(deviceId);
	}
	catch {
		// Without them only folders can be copied.
	}
}, { immediate: true });
const shareList = computed(() => {
	const shares = savedShares(credentials.value);
	return [...shares.device, ...shares.network];
});
const shareTitleOf = (id: number | undefined) => shareList.value.find(s => s.credential.id === id)?.title;

// ---- Forms ----
const copyOpen = ref(false);
const editingCopy = ref<StorageCopy | null>(null);
const openCopy = (copy: StorageCopy | null) => {
	editingCopy.value = copy;
	copyOpen.value = true;
};
const driveOpen = ref(false);
const editingDrive = ref<StorageDrive | null>(null);
const openDrive = (drive: StorageDrive | null) => {
	editingDrive.value = drive;
	driveOpen.value = true;
};

// ---- Run now, pause, resume, continue ----
const busy = ref('');
const actionError = ref('');
const act = async (copy: StorageCopy, action: 'run' | 'pause' | 'resume' | 'continue') => {
	busy.value = copy.id;
	actionError.value = '';
	try {
		await $api.storage.copyAction(deviceId, copy.id, action);
		await load();
	}
	catch (e) {
		actionError.value = apiErrorMessage(e);
	}
	finally {
		busy.value = '';
	}
};

// ---- Delete ----
const deleteOpen = ref(false);
const deleting = ref<{ kind: 'copy'; item: StorageCopy } | { kind: 'drive'; item: StorageDrive } | null>(null);
const removing = ref(false);
const deleteError = ref('');
const askDelete = (what: NonNullable<typeof deleting.value>) => {
	deleting.value = what;
	deleteError.value = '';
	deleteOpen.value = true;
};
const remove = async () => {
	const what = deleting.value;
	if (!what) return;
	removing.value = true;
	try {
		if (what.kind === 'copy') await $api.storage.deleteCopy(deviceId, what.item.id);
		else await $api.storage.deleteDrive(deviceId, what.item.id);
		deleteOpen.value = false;
		await load();
	}
	catch (e) {
		deleteError.value = apiErrorMessage(e);
	}
	finally {
		removing.value = false;
	}
};
</script>

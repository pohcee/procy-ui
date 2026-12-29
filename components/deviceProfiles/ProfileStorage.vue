<template>
	<!-- The copies, cloud drives and backups of a profile: a list to add to, change and remove from. Saved with the profile. -->
	<div class="flex flex-col gap-3">
		<p
			v-if="problem"
			role="alert"
			class="text-[13px] text-app-danger"
		>
			{{ problem }}
		</p>
		<p
			v-else-if="!loading && !locations.length"
			class="text-[13px] text-app-text-2"
		>
			{{ t('Add a storage location first: a Google Cloud Storage bucket and how devices reach it.') }}
			<NuxtLink
				:to="LOCATIONS_PAGE"
				class="font-medium text-app-link hover:underline"
			>{{ t('Cloud storage') }}</NuxtLink>
		</p>
		<ul
			v-if="rows.length"
			v-list-scroll
			class="flex flex-col divide-y divide-app-border-subtle rounded-xl border border-app-border"
		>
			<li
				v-for="row in rows"
				:key="row.key"
				class="flex items-start justify-between gap-3 p-3"
			>
				<div class="min-w-0">
					<p class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[13px] font-medium text-app-text">
						<span class="[overflow-wrap:anywhere]">{{ row.name }}</span>
						<component
							:is="row.icon"
							class="h-4 w-4 shrink-0 text-app-sky"
							aria-hidden="true"
						/>
						<span class="[overflow-wrap:anywhere]">{{ row.place }}</span>
					</p>
					<p class="mt-0.5 text-[13px] text-app-text-2 [overflow-wrap:anywhere]">
						{{ row.kind === 'copy' ? tc('storage', 'Copy') : row.kind === 'backup' ? t('Backup') : t('Cloud drive') }} · {{ row.summary }}
					</p>
				</div>
				<div class="flex flex-none gap-1">
					<button
						type="button"
						class="icon"
						:disabled="disabled"
						:aria-label="t('Edit {name}', { name: row.name })"
						@click="open(row.kind, row.index)"
					>
						<Pencil
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
					<button
						type="button"
						class="icon"
						:disabled="disabled"
						:aria-label="t('Remove {name}', { name: row.name })"
						@click="remove(row.kind, row.index)"
					>
						<Trash2
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
				</div>
			</li>
		</ul>
		<div class="flex flex-wrap gap-2">
			<AppButton
				v-if="storage.copies.length < MAX_PROFILE_COPIES"
				variant="secondary"
				size="sm"
				:disabled="disabled || !locations.length"
				@click="open('copy', -1)"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add copy') }}
			</AppButton>
			<AppButton
				v-if="storage.drives.length < MAX_PROFILE_DRIVES"
				variant="secondary"
				size="sm"
				:disabled="disabled || !locations.length"
				@click="open('drive', -1)"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add cloud drive') }}
			</AppButton>
			<AppButton
				v-if="backups && (storage.backups?.length ?? 0) < MAX_PROFILE_BACKUPS"
				variant="secondary"
				size="sm"
				:disabled="disabled || !backupLocations(locations).length"
				@click="open('backup', -1)"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add backup') }}
			</AppButton>
		</div>
		<p
			v-if="backups && !loading && locations.length && !backupLocations(locations).length"
			class="text-[13px] text-app-text-3"
		>
			{{ t('Backups need a storage location where devices can only add files.') }}
		</p>
		<p
			v-if="removed"
			role="status"
			class="rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
		>
			{{ t('Saving removes these copies and cloud drives from every device of this profile. Files stay on the devices and in the bucket.') }}
		</p>
		<p
			v-if="removedBackups"
			role="status"
			class="rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
		>
			{{ t('Saving removes these backups from every device of this profile. The backups copied so far stay in the bucket.') }}
		</p>
		<CopyDialog
			v-model="copyOpen"
			profile
			:locations="locations"
			:existing="storage.copies[editing] ?? null"
			@done="takeCopy"
		/>
		<DriveDialog
			v-model="driveOpen"
			profile
			:locations="locations"
			:drives="storage.drives"
			:existing="storage.drives[editing] ?? null"
			@done="takeDrive"
		/>
		<BackupDialog
			v-if="backups"
			v-model="backupOpen"
			profile
			:locations="locations"
			:existing="profileBackupExisting"
			@done="takeBackup"
		/>
	</div>
</template>

<script setup lang="ts">
import { Archive, ArrowLeft, ArrowLeftRight, ArrowRight, Cloud, Pencil, Plus, Trash2 } from 'lucide-vue-next';
import BackupDialog from '~/components/backups/BackupDialog.vue';
import CopyDialog from '~/components/storage/CopyDialog.vue';
import DriveDialog from '~/components/storage/DriveDialog.vue';
import type { BackupInput, StorageCopyInput, StorageDriveInput, StorageLocation } from '~/types';
import { backupLocations, keepSummary, patternExample } from '~/utils/backups';
import { apiErrorMessage } from '~/utils/apiError';
import { t, tc } from '~/utils/i18n';
import { MAX_PROFILE_BACKUPS, MAX_PROFILE_COPIES, MAX_PROFILE_DRIVES, mountText, type ProfileBackup, type ProfileCopy, type ProfileDrive, type ProfileStorage } from '~/utils/profileStorage';
import { withSharedLocation } from '~/utils/sharedStorage';
import { LOCATIONS_PAGE, copySummary, driveSummary, locationText } from '~/utils/storage';

/** `saved`: what the profile has on the server. */
const props = defineProps<{ saved: ProfileStorage; disabled?: boolean }>();
const storage = defineModel<ProfileStorage>({ required: true });

const { $api } = useNuxtApp();
const { backups } = useCapabilities();
const shared = useSharedStorage();
const locations = ref<StorageLocation[]>([]);
const loading = ref(true);
const problem = ref('');
onMounted(async () => {
	try {
		const [list] = await Promise.all([$api.storage.locations(), shared.load(true)]);
		locations.value = withSharedLocation(list, shared.settings.value);
	}
	catch (e) {
		problem.value = t('Couldn’t load the storage locations: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
});

const placeOf = (x: { location_id: string; prefix: string }) =>
	(loading.value ? x.prefix : locationText(locations.value.find(l => l.id === x.location_id) ?? null, x.prefix));
const ARROWS = { upload: ArrowRight, download: ArrowLeft, both: ArrowLeftRight };
const rows = computed(() => [
	...storage.value.copies.map((c, index) => ({
		kind: 'copy' as const, index, key: c.id ?? `copy-${index}`, name: c.source_path, icon: ARROWS[c.direction], place: placeOf(c), summary: copySummary(c),
	})),
	...storage.value.drives.map((d, index) => ({
		kind: 'drive' as const, index, key: d.id ?? `drive-${index}`, name: mountText(d.mount), icon: Cloud, place: placeOf(d), summary: driveSummary(d),
	})),
	...(storage.value.backups ?? []).map((b, index) => ({
		kind: 'backup' as const, index, key: b.id ?? `backup-${index}`, name: b.name, icon: Archive, place: placeOf({ location_id: b.location_id, prefix: b.prefix ?? '' }),
		summary: `${patternExample(b.source_path, b.pattern, /^[a-z]:/i.test(b.source_path))} · ${keepSummary(b.keep_weekly, b.keep_latest)}`,
	})),
]);
const removed = computed(() => props.saved.copies.some(c => !storage.value.copies.some(x => x.id === c.id))
	|| props.saved.drives.some(d => !storage.value.drives.some(x => x.id === d.id)));
const removedBackups = computed(() => (props.saved.backups ?? []).some(b => !(storage.value.backups ?? []).some(x => x.id === b.id)));

const editing = ref(-1);
const copyOpen = ref(false);
const driveOpen = ref(false);
const backupOpen = ref(false);
const open = (kind: 'copy' | 'drive' | 'backup', index: number) => {
	editing.value = index;
	(kind === 'copy' ? copyOpen : kind === 'drive' ? driveOpen : backupOpen).value = true;
};
/** The form edits a backup of the profile as one of a device, without the device. */
const profileBackupExisting = computed(() => {
	const b = storage.value.backups?.[editing.value];
	return b ? { ...b, client_id: '' } : null;
});

/** The list with an entry changed (it keeps its id), or added. */
const put = <T extends { id?: string }>(items: T[], x: T): T[] =>
	(editing.value < 0 ? [...items, x] : items.map((old, i) => (i === editing.value ? { ...x, ...(old.id ? { id: old.id } : {}) } : old)));
const takeCopy = (copy: StorageCopyInput) => {
	storage.value = { ...storage.value, copies: put<ProfileCopy>(storage.value.copies, copy) };
};
const takeDrive = (drive: StorageDriveInput) => {
	storage.value = { ...storage.value, drives: put<ProfileDrive>(storage.value.drives, drive) };
};
const takeBackup = (backup: BackupInput) => {
	const { client_id: _client, ...entry } = backup;
	storage.value = { ...storage.value, backups: put<ProfileBackup>(storage.value.backups ?? [], entry) };
};
const remove = (kind: 'copy' | 'drive' | 'backup', index: number) => {
	if (kind === 'backup') storage.value = { ...storage.value, backups: (storage.value.backups ?? []).filter((_, i) => i !== index) };
	else if (kind === 'copy') storage.value = { ...storage.value, copies: storage.value.copies.filter((_, i) => i !== index) };
	else storage.value = { ...storage.value, drives: storage.value.drives.filter((_, i) => i !== index) };
};
</script>

<style scoped>
@reference "~/assets/css/tailwind.css";

.icon {
	@apply inline-flex h-9 w-9 items-center justify-center rounded-md text-app-text-3 hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent disabled:opacity-40;
}
</style>

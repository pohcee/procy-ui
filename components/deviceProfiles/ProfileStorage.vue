<template>
	<!-- The copies and cloud drives of a profile: a list to add to, change and remove from. Saved with the profile. -->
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
						{{ row.kind === 'copy' ? tc('storage', 'Copy') : t('Cloud drive') }} · {{ row.summary }}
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
		</div>
		<p
			v-if="removed"
			role="status"
			class="rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
		>
			{{ t('Saving removes these copies and cloud drives from every device of this profile. Files stay on the devices and in the bucket.') }}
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
	</div>
</template>

<script setup lang="ts">
import { ArrowLeft, ArrowLeftRight, ArrowRight, Cloud, Pencil, Plus, Trash2 } from 'lucide-vue-next';
import CopyDialog from '~/components/storage/CopyDialog.vue';
import DriveDialog from '~/components/storage/DriveDialog.vue';
import type { StorageCopyInput, StorageDriveInput, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { t, tc } from '~/utils/i18n';
import { MAX_PROFILE_COPIES, MAX_PROFILE_DRIVES, mountText, type ProfileCopy, type ProfileDrive, type ProfileStorage } from '~/utils/profileStorage';
import { withSharedLocation } from '~/utils/sharedStorage';
import { LOCATIONS_PAGE, copySummary, driveSummary, locationText } from '~/utils/storage';

/** `saved`: what the profile has on the server. */
const props = defineProps<{ saved: ProfileStorage; disabled?: boolean }>();
const storage = defineModel<ProfileStorage>({ required: true });

const { $api } = useNuxtApp();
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
]);
const removed = computed(() => props.saved.copies.some(c => !storage.value.copies.some(x => x.id === c.id))
	|| props.saved.drives.some(d => !storage.value.drives.some(x => x.id === d.id)));

const editing = ref(-1);
const copyOpen = ref(false);
const driveOpen = ref(false);
const open = (kind: 'copy' | 'drive', index: number) => {
	editing.value = index;
	(kind === 'copy' ? copyOpen : driveOpen).value = true;
};

/** The list with an entry changed (it keeps its id), or added. */
const put = <T extends { id?: string }>(items: T[], x: T): T[] =>
	(editing.value < 0 ? [...items, x] : items.map((old, i) => (i === editing.value ? { ...x, ...(old.id ? { id: old.id } : {}) } : old)));
const takeCopy = (copy: StorageCopyInput) => {
	storage.value = { ...storage.value, copies: put<ProfileCopy>(storage.value.copies, copy) };
};
const takeDrive = (drive: StorageDriveInput) => {
	storage.value = { ...storage.value, drives: put<ProfileDrive>(storage.value.drives, drive) };
};
const remove = (kind: 'copy' | 'drive', index: number) => {
	storage.value = kind === 'copy'
		? { ...storage.value, copies: storage.value.copies.filter((_, i) => i !== index) }
		: { ...storage.value, drives: storage.value.drives.filter((_, i) => i !== index) };
};
</script>

<style scoped>
@reference "~/assets/css/tailwind.css";

.icon {
	@apply inline-flex h-9 w-9 items-center justify-center rounded-md text-app-text-3 hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent disabled:opacity-40;
}
</style>

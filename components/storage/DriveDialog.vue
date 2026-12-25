<template>
	<!-- Adds or edits a cloud drive: a drive letter or folder of the device whose files are in a storage location. -->
	<SettingsDialog
		:model-value="modelValue"
		:title="existing ? t('Edit cloud drive') : t('Add cloud drive')"
		:submit-text="saving ? t('Saving…') : existing ? t('Save') : t('Add drive')"
		:submit-disabled="saving"
		wide
		@update:model-value="$emit('update:modelValue', $event)"
		@submit="save"
	>
		<div
			v-if="error"
			class="flex items-start gap-2.5 rounded-[10px] border border-app-border bg-app-danger-bg p-3 text-[13px] text-app-danger"
			role="alert"
		>
			<CircleAlert
				class="mt-px h-4 w-4 shrink-0"
				aria-hidden="true"
			/>
			<span class="[overflow-wrap:anywhere]">{{ error }}</span>
		</div>

		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('Files from') }}
			</legend>
			<div class="st-grid2">
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-location`"
					>{{ t('Storage location') }}</label>
					<select
						:id="`${uid}-location`"
						v-model="form.locationId"
						:class="['st-ctl', { 'st-invalid': shown.location }]"
						:aria-invalid="!!shown.location || undefined"
					>
						<option
							value=""
							disabled
						>
							{{ t('Choose…') }}
						</option>
						<option
							v-for="option in locations"
							:key="option.id"
							:value="option.id"
						>
							{{ option.name }}
						</option>
					</select>
					<span
						v-if="shown.location"
						class="st-error"
					>{{ shown.location }}</span>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-prefix`"
					>{{ t('Folder in the location') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<input
						:id="`${uid}-prefix`"
						v-model="form.prefix"
						:class="['st-ctl font-mono', { 'st-invalid': shown.prefix }]"
						type="text"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
					>
					<span
						v-if="shown.prefix"
						class="st-error"
					>{{ shown.prefix }}</span>
				</div>
			</div>
			<p
				v-if="location"
				class="-mt-1 font-mono text-xs text-app-text-3 [overflow-wrap:anywhere]"
			>
				{{ bucketPath(location, form.prefix) }}
			</p>
		</fieldset>

		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('On {device}', { device: deviceName }) }}
			</legend>
			<div
				v-if="windows"
				class="flex flex-wrap gap-x-5"
			>
				<label class="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
					<input
						v-model="form.mountKind"
						type="radio"
						:name="`${uid}-mount`"
						value="letter"
						class="h-4 w-4 shrink-0 accent-app-sky"
					>
					{{ t('As a drive letter') }}
				</label>
				<label class="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
					<input
						v-model="form.mountKind"
						type="radio"
						:name="`${uid}-mount`"
						value="folder"
						class="h-4 w-4 shrink-0 accent-app-sky"
					>
					{{ t('In an empty folder') }}
				</label>
			</div>
			<div
				v-if="windows && form.mountKind === 'letter'"
				class="st-field"
			>
				<label
					class="st-label"
					:for="`${uid}-letter`"
				>{{ t('Drive letter') }}</label>
				<select
					:id="`${uid}-letter`"
					v-model="form.letter"
					:class="['st-ctl !w-28 font-mono', { 'st-invalid': shown.mount }]"
					:aria-describedby="`${uid}-mount-help`"
				>
					<option
						v-for="letter in driveLetters()"
						:key="letter"
						:value="letter"
					>
						{{ letter }}
					</option>
				</select>
				<span
					:id="`${uid}-mount-help`"
					:class="shown.mount ? 'st-error' : 'st-help'"
				>{{ shown.mount || t('Pick one that isn’t used on the device. Procy can’t see which letters are taken there.') }}</span>
			</div>
			<div
				v-else
				class="st-field"
			>
				<label
					class="st-label"
					:for="`${uid}-folder`"
				>{{ t('Folder') }}</label>
				<input
					:id="`${uid}-folder`"
					v-model="form.folder"
					:class="['st-ctl font-mono', { 'st-invalid': shown.mount }]"
					type="text"
					:placeholder="windows ? 'C:\\Cloud\\Archive' : '/mnt/archive'"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					:aria-describedby="`${uid}-mount-help`"
				>
				<span
					:id="`${uid}-mount-help`"
					:class="shown.mount ? 'st-error' : 'st-help'"
				>{{ shown.mount || t('An empty folder; it is made if it doesn’t exist.') }}</span>
			</div>
			<div class="flex flex-col gap-1">
				<OpCheckbox v-model="form.readOnly">
					{{ t('Read only') }}
				</OpCheckbox>
				<OpCheckbox v-model="form.allUsers">
					{{ t('For all users of the device') }}
				</OpCheckbox>
				<p class="st-help pl-7">
					{{ form.allUsers
						? (windows ? t('Every account of the device sees the drive.') : t('Needs user_allow_other in /etc/fuse.conf; without it only the Procy client’s account sees the drive.'))
						: t('Only the account the Procy client runs as sees the drive.') }}
				</p>
			</div>
		</fieldset>

		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('Local cache') }}
			</legend>
			<p class="-mt-1 text-[13px] text-app-text-3">
				{{ t('Files are kept on the device’s disk, so opening them again is fast and saving never waits for the network.') }}
			</p>
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
				<NumberField
					:id="`${uid}-cache`"
					v-model="form.cacheGiB"
					:label="t('At most')"
					unit="GB"
					:error="shown.cache"
				/>
				<NumberField
					:id="`${uid}-free`"
					v-model="form.minFreeGiB"
					:label="t('Leave free on disk')"
					unit="GB"
					:error="shown.minFree"
				/>
				<NumberField
					:id="`${uid}-keep`"
					v-model="form.keepDays"
					:label="t('Keep unused files for')"
					:unit="t('days')"
					:error="shown.keep"
				/>
				<NumberField
					:id="`${uid}-save`"
					v-model="form.saveAfterS"
					:label="t('Upload after')"
					unit="s"
					:error="shown.saveAfter"
					:help="t('A file is uploaded once it was closed and unchanged this long.')"
				/>
				<NumberField
					:id="`${uid}-fresh`"
					v-model="form.freshS"
					:label="t('Refresh folder listings after')"
					unit="s"
					:error="shown.fresh"
					:help="t('Changes others make in the bucket show up after this long.')"
				/>
			</div>
		</fieldset>
		<p class="text-[13px] text-app-text-3">
			{{ t('Not for databases, virtual machine disks, Outlook data files or several people writing the same file at once.') }}
		</p>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { CircleAlert } from 'lucide-vue-next';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import NumberField from '~/components/storage/NumberField.vue';
import type { StorageDrive, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { t } from '~/utils/i18n';
import { bucketPath, driveDefaults, driveFormOf, driveInput, driveLetters, driveProblems, type DriveForm } from '~/utils/storage';

const props = defineProps<{
	modelValue: boolean;
	deviceId: string;
	deviceName: string;
	windows: boolean;
	locations: StorageLocation[];
	/** The device's cloud drives. */
	drives: StorageDrive[];
	existing?: StorageDrive | null;
}>();
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'saved'): void;
}>();

const { $api } = useNuxtApp();
const uid = useId();
const form = reactive<DriveForm>(driveDefaults(props.windows));
const submitted = ref(false);
const saving = ref(false);
const error = ref('');

const others = computed(() => props.drives.filter(d => d.id !== props.existing?.id).map(d => d.mount));
const location = computed(() => props.locations.find(l => l.id === form.locationId) ?? null);

watch(() => props.modelValue, (open) => {
	if (!open) return;
	Object.assign(form, props.existing
		? driveFormOf(props.existing)
		: driveDefaults(props.windows, others.value, props.locations.length === 1 ? props.locations[0]!.id : ''));
	submitted.value = false;
	error.value = '';
}, { immediate: true });

const problems = computed(() => driveProblems(form, props.windows, others.value));
const shown = computed(() => (submitted.value ? problems.value : {}));

const save = async () => {
	submitted.value = true;
	error.value = '';
	if (Object.keys(problems.value).length) return;
	saving.value = true;
	try {
		const input = driveInput(form, props.windows);
		if (props.existing) await $api.storage.updateDrive(props.deviceId, props.existing.id, input);
		else await $api.storage.createDrive(props.deviceId, input);
		emit('saved');
		emit('update:modelValue', false);
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		saving.value = false;
	}
};
</script>

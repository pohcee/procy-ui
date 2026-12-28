<template>
	<!--
		Adds or edits a copy of a device's folder or saved shared drive to a storage location; with `profile`, the copy that
		each device of a device profile gets: it is handed over (`done`) and saved with the profile.
	-->
	<SettingsDialog
		:model-value="modelValue"
		:title="existing ? t('Edit copy') : t('Copy to cloud storage')"
		:submit-text="saving ? t('Saving…') : existing ? t('Save') : t('Add copy')"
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

		<!-- From -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ tc('copy', 'From') }}
			</legend>
			<div
				v-if="!profile"
				class="flex flex-wrap gap-x-5"
			>
				<label class="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
					<input
						v-model="form.sourceKind"
						type="radio"
						:name="`${uid}-source`"
						value="folder"
						class="h-4 w-4 shrink-0 accent-app-sky"
					>
					{{ t('A folder on {device}', { device: deviceName }) }}
				</label>
				<label :class="['flex min-h-[36px] items-center gap-2.5 text-sm', shareList.length ? 'cursor-pointer text-app-text' : 'cursor-not-allowed text-app-text-4']">
					<input
						v-model="form.sourceKind"
						type="radio"
						:name="`${uid}-source`"
						value="share"
						:disabled="!shareList.length"
						class="h-4 w-4 shrink-0 accent-app-sky"
					>
					{{ t('A saved shared drive') }}
				</label>
			</div>
			<p
				v-if="!profile && !shareList.length"
				class="st-help -mt-1"
			>
				{{ t('Save a shared drive on the Drives tab to copy it from here.') }}
			</p>
			<div
				v-if="form.sourceKind === 'folder'"
				class="st-field"
			>
				<label
					class="st-label"
					:for="`${uid}-folder`"
				>{{ profile ? t('Folder on each device') : t('Folder') }}</label>
				<input
					:id="`${uid}-folder`"
					v-model="form.folder"
					:class="['st-ctl font-mono', { 'st-invalid': shown.folder }]"
					type="text"
					:placeholder="windows || profile ? 'D:\\Exports' : '/srv/exports'"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					:aria-invalid="!!shown.folder || undefined"
					:aria-describedby="`${uid}-folder-help`"
				>
				<span
					:id="`${uid}-folder-help`"
					:class="shown.folder ? 'st-error' : 'st-help'"
				>{{ shown.folder || (profile ? t('D:\\Exports is for the Windows devices of the profile, /srv/exports for the others.') : t('As the device writes it. A shared drive the device’s system mounts can be given as a folder too; then no password is sent.')) }}</span>
			</div>
			<div
				v-else
				class="st-grid2"
			>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-share`"
					>{{ t('Shared drive') }}</label>
					<select
						:id="`${uid}-share`"
						v-model="form.credentialId"
						:class="['st-ctl font-mono', { 'st-invalid': shown.share }]"
						:aria-invalid="!!shown.share || undefined"
					>
						<option
							:value="null"
							disabled
						>
							{{ t('Choose…') }}
						</option>
						<option
							v-for="share in shareList"
							:key="share.credential.id"
							:value="share.credential.id"
						>
							{{ share.account ? `${share.title} (${share.account})` : share.title }}
						</option>
					</select>
					<span
						v-if="shown.share"
						class="st-error"
					>{{ shown.share }}</span>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-inside`"
					>{{ t('Folder in it') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<input
						:id="`${uid}-inside`"
						v-model="form.shareFolder"
						:class="['st-ctl font-mono', { 'st-invalid': shown.shareFolder }]"
						type="text"
						placeholder="Projects\2026"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
					>
					<span
						v-if="shown.shareFolder"
						class="st-error"
					>{{ shown.shareFolder }}</span>
				</div>
				<p class="flex items-start gap-2 rounded-[10px] bg-app-warn-row px-3 py-2.5 text-[13px] text-app-text-2 sm:col-span-2">
					<KeyRound
						class="mt-px h-4 w-4 shrink-0 text-app-warn"
						aria-hidden="true"
					/>
					{{ t('The device receives this shared drive’s password to read it. It is sealed for the device, kept only in its memory, and dropped when the copy is deleted.') }}
				</p>
			</div>
		</fieldset>

		<!-- To -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ tc('copy', 'To') }}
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
					>{{ t('Folder in the location') }}</label>
					<input
						:id="`${uid}-prefix`"
						v-model="form.prefix"
						:class="['st-ctl font-mono', { 'st-invalid': shown.prefix }]"
						type="text"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-invalid="!!shown.prefix || undefined"
						@input="prefixTouched = true"
					>
					<span
						v-if="shown.prefix || profile"
						:class="shown.prefix ? 'st-error' : 'st-help'"
					>{{ shown.prefix || t('{folder} is each device’s own folder, named after the device.', { folder: DEVICE_FOLDER }) }}</span>
				</div>
			</div>
			<p
				v-if="location"
				class="-mt-1 font-mono text-xs text-app-text-3 [overflow-wrap:anywhere]"
			>
				{{ placePath(location, form.prefix) }}
			</p>
		</fieldset>

		<!-- How -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('Direction') }}
			</legend>
			<div class="grid gap-2 sm:grid-cols-3">
				<label
					v-for="direction in DIRECTIONS"
					:key="direction.value"
					:class="[
						'flex cursor-pointer flex-col gap-1 rounded-[10px] border p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-app-accent',
						form.direction === direction.value ? 'border-app-sky bg-app-sky-bg/40' : 'border-app-border-strong hover:bg-app-hover',
					]"
				>
					<span class="flex items-center gap-2 text-sm font-medium text-app-text">
						<input
							v-model="form.direction"
							type="radio"
							:name="`${uid}-direction`"
							:value="direction.value"
							class="sr-only"
						>
						<component
							:is="direction.icon"
							:class="['h-4 w-4', form.direction === direction.value ? 'text-app-sky' : 'text-app-text-3']"
							aria-hidden="true"
						/>
						{{ directionLabel(direction.value) }}
					</span>
					<span class="text-xs text-app-text-3">{{ directionHelp(direction.value) }}</span>
				</label>
			</div>
			<div
				v-if="form.direction !== 'both'"
				class="st-field"
			>
				<span
					:id="`${uid}-deletions`"
					class="st-label"
				>{{ t('Deletions') }}</span>
				<OpSegmented
					v-model="form.deletions"
					size="sm"
					:label="t('Deletions')"
					:options="[{ value: 'keep', label: deletionsLabel('keep') }, { value: 'mirror', label: deletionsLabel('mirror') }]"
				/>
				<span class="st-help">{{ deletionsHelp(form.deletions, form.direction) }}</span>
			</div>
			<div
				v-else
				class="st-field"
			>
				<label
					class="st-label"
					:for="`${uid}-conflicts`"
				>{{ t('When both sides changed a file') }}</label>
				<select
					:id="`${uid}-conflicts`"
					v-model="form.conflicts"
					class="st-ctl"
				>
					<option
						v-for="policy in CONFLICTS"
						:key="policy"
						:value="policy"
					>
						{{ conflictsLabel(policy) }}
					</option>
				</select>
				<span class="st-help">{{ conflictsHelp(form.conflicts) }}</span>
			</div>
		</fieldset>

		<!-- When -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('When') }}
			</legend>
			<div class="st-grid2">
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-interval`"
					>{{ t('Check every') }}</label>
					<select
						:id="`${uid}-interval`"
						v-model.number="form.intervalS"
						class="st-ctl"
					>
						<option
							v-for="seconds in intervals"
							:key="seconds"
							:value="seconds"
						>
							{{ intervalLabel(seconds) }}
						</option>
					</select>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-speed`"
					>{{ t('Speed limit') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<div class="relative">
						<input
							:id="`${uid}-speed`"
							v-model="form.speed"
							:class="['st-ctl !pr-[72px]', { 'st-invalid': shown.speed }]"
							type="text"
							inputmode="decimal"
							:placeholder="t('No limit')"
							autocomplete="off"
							:aria-invalid="!!shown.speed || undefined"
						>
						<span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-app-text-3">Mbit/s</span>
					</div>
					<span
						v-if="shown.speed"
						class="st-error"
					>{{ shown.speed }}</span>
				</div>
			</div>
			<div class="flex flex-col gap-2">
				<OpCheckbox v-model="form.window">
					{{ t('Only during a daily window') }}
				</OpCheckbox>
				<div
					v-if="form.window"
					class="flex flex-wrap items-center gap-2 pl-7 text-sm text-app-text-2"
				>
					<label
						class="sr-only"
						:for="`${uid}-from`"
					>{{ tc('window', 'From') }}</label>
					<input
						:id="`${uid}-from`"
						v-model="form.windowFrom"
						type="time"
						:class="['st-ctl !w-32', { 'st-invalid': shown.window }]"
					>
					<span aria-hidden="true">–</span>
					<label
						class="sr-only"
						:for="`${uid}-to`"
					>{{ t('Until') }}</label>
					<input
						:id="`${uid}-to`"
						v-model="form.windowTo"
						type="time"
						:class="['st-ctl !w-32', { 'st-invalid': shown.window }]"
					>
					<span class="text-xs text-app-text-3">{{ t('the device’s local time') }}</span>
				</div>
				<span
					v-if="shown.window"
					class="st-error pl-7"
				>{{ shown.window }}</span>
			</div>
		</fieldset>

		<!-- Skip and safety -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('Skip and safety') }}
			</legend>
			<div class="st-field">
				<label
					class="st-label"
					:for="`${uid}-skip`"
				>{{ t('Skip files named') }}</label>
				<textarea
					:id="`${uid}-skip`"
					v-model="form.skip"
					rows="4"
					:class="['st-ctl', { 'st-invalid': shown.skip }]"
					spellcheck="false"
					:aria-describedby="`${uid}-skip-help`"
				/>
				<span
					:id="`${uid}-skip-help`"
					:class="shown.skip ? 'st-error' : 'st-help'"
				>{{ shown.skip || t('One pattern per line; * stands for any characters. Files changed in the last 10 seconds wait for the next run.') }}</span>
			</div>
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
					<OpCheckbox v-model="form.safety">
						{{ t('Stop and ask if a run would delete more than') }}
					</OpCheckbox>
					<label
						class="sr-only"
						:for="`${uid}-safety`"
					>{{ t('Percentage of files') }}</label>
					<input
						:id="`${uid}-safety`"
						v-model="form.safetyPct"
						type="text"
						inputmode="numeric"
						:disabled="!form.safety"
						:class="['st-ctl !h-9 !w-16 text-center', { 'st-invalid': shown.safety }]"
					>
					<span class="text-sm text-app-text">{{ t('% of the files') }}</span>
				</div>
				<span :class="shown.safety ? 'st-error' : 'st-help'">{{ shown.safety || t('A copy also stops if the folder is missing or empty, so a disconnected disk never empties the other side.') }}</span>
			</div>
		</fieldset>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, ArrowUpDown, CircleAlert, KeyRound } from 'lucide-vue-next';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import type { StorageConflicts, StorageCopyInput, StorageDirection, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import type { SavedShare } from '~/utils/drives';
import { t, tc } from '~/utils/i18n';
import { DEVICE_FOLDER, defaultProfilePrefix, profileCopyInput, profileCopyProblems } from '~/utils/profileStorage';
import { SHARED_LOCATION_ID, defaultSharedCopyPrefix } from '~/utils/sharedStorage';
import {
	INTERVALS_S, placePath, conflictsHelp, conflictsLabel, copyDefaults, copyFormOf, copyInput, copyProblems, defaultCopyPrefix, deletionsHelp,
	deletionsLabel, directionHelp, directionLabel, intervalLabel, normalizeShareFolder, type CopyForm,
} from '~/utils/storage';

const props = withDefaults(defineProps<{
	modelValue: boolean;
	/** For the devices of a device profile, instead of the device of the next four. */
	profile?: boolean;
	deviceId?: string;
	deviceName?: string;
	windows?: boolean;
	shares?: SavedShare[];
	locations: StorageLocation[];
	existing?: (StorageCopyInput & { id?: string; paused?: boolean }) | null;
}>(), { deviceId: '', deviceName: '', shares: () => [], existing: null });
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'saved'): void;
	(e: 'done', copy: StorageCopyInput): void;
}>();

const DIRECTIONS: { value: StorageDirection; icon: typeof ArrowUp }[] = [
	{ value: 'upload', icon: ArrowUp },
	{ value: 'download', icon: ArrowDown },
	{ value: 'both', icon: ArrowUpDown },
];
const CONFLICTS: StorageConflicts[] = ['keep_both', 'newer', 'device', 'bucket'];

const { $api } = useNuxtApp();
const uid = useId();
const form = reactive<CopyForm>(copyDefaults());
const submitted = ref(false);
const saving = ref(false);
const error = ref('');
/** The folder in the location follows the source until it is typed. */
const prefixTouched = ref(false);

const shareList = computed(() => props.shares);
const location = computed(() => props.locations.find(l => l.id === form.locationId) ?? null);
// A copy saved with an interval that isn't offered keeps it.
const intervals = computed(() => [...new Set([...INTERVALS_S, form.intervalS])].sort((a, b) => a - b));

watch(() => props.modelValue, (open) => {
	if (!open) return;
	Object.assign(form, props.existing ? copyFormOf(props.existing) : copyDefaults(props.locations.length === 1 ? props.locations[0]!.id : ''));
	prefixTouched.value = !!props.existing;
	submitted.value = false;
	error.value = '';
}, { immediate: true });

watch(() => [form.sourceKind, form.folder, form.credentialId, form.shareFolder, form.locationId] as const, () => {
	if (prefixTouched.value) return;
	let path = form.folder;
	if (props.profile) {
		form.prefix = defaultProfilePrefix(form.locationId, path);
		return;
	}
	if (form.sourceKind === 'share') {
		const share = props.shares.find(s => s.credential.id === form.credentialId);
		path = normalizeShareFolder(form.shareFolder) || share?.credential.settings.share || '';
	}
	// Into shared storage, each device copies into its own folder, devices/<device>/<folder>/.
	if (form.locationId === SHARED_LOCATION_ID) form.prefix = defaultSharedCopyPrefix(props.deviceName, path.trim());
	else form.prefix = path.trim() ? defaultCopyPrefix(props.deviceName, path) : '';
});

const problems = computed(() => (props.profile ? profileCopyProblems(form) : copyProblems(form, props.windows)));
const shown = computed(() => (submitted.value ? problems.value : {}));

const save = async () => {
	submitted.value = true;
	error.value = '';
	if (Object.keys(problems.value).length) return;
	if (props.profile) {
		emit('done', profileCopyInput(form));
		emit('update:modelValue', false);
		return;
	}
	saving.value = true;
	try {
		const input = copyInput(form, props.windows);
		// A save keeps the copy paused or running as it is (the server takes `paused` from the body).
		if (props.existing?.id) await $api.storage.updateCopy(props.deviceId, props.existing.id, { ...input, paused: props.existing.paused === true });
		else await $api.storage.createCopy(props.deviceId, input);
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

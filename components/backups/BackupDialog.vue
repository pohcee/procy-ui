<template>
	<!--
		Adds or edits a backup: which device and folder, which entries are backups, where they go, what is kept and when it
		runs (a schedule of type backup, made or changed with it). With `profile`, the backup that each device of a device
		profile gets: it is handed over (`done`) and saved with the profile, and its schedule is made on the Schedules page.
	-->
	<SettingsDialog
		:model-value="modelValue"
		:title="existing ? t('Edit backup') : t('Add backup')"
		:submit-text="saving ? t('Saving…') : existing ? t('Save') : t('Add backup')"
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

		<div class="st-field">
			<label
				class="st-label"
				:for="`${uid}-name`"
			>{{ t('Name') }}</label>
			<input
				:id="`${uid}-name`"
				v-model="form.name"
				:class="['st-ctl', { 'st-invalid': shown.name }]"
				type="text"
				:placeholder="t('Nightly backups')"
				autocomplete="off"
				maxlength="100"
				:aria-invalid="!!shown.name || undefined"
				:aria-describedby="shown.name ? `${uid}-name-error` : undefined"
			>
			<span
				v-if="shown.name"
				:id="`${uid}-name-error`"
				class="st-error"
			>{{ shown.name }}</span>
		</div>

		<!-- From -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ tc('copy', 'From') }}
			</legend>
			<div :class="profile ? '' : 'st-grid2'">
				<div
					v-if="!profile"
					class="st-field"
				>
					<label
						class="st-label"
						:for="`${uid}-device`"
					>{{ t('Device') }}</label>
					<select
						:id="`${uid}-device`"
						v-model="form.clientId"
						:class="['st-ctl', { 'st-invalid': shown.device }]"
						:disabled="!!existing"
						:aria-invalid="!!shown.device || undefined"
						:aria-describedby="`${uid}-device-help`"
					>
						<option
							value=""
							disabled
						>
							{{ t('Choose…') }}
						</option>
						<option
							v-for="d in deviceOptions"
							:key="d.id"
							:value="d.id"
						>
							{{ d.name }}
						</option>
					</select>
					<span
						:id="`${uid}-device-help`"
						:class="shown.device ? 'st-error' : 'st-help'"
					>{{ shown.device || (existing ? t('A backup stays with its device.') : '') }}</span>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-folder`"
					>{{ profile ? t('Folder on each device') : t('Folder') }}</label>
					<input
						:id="`${uid}-folder`"
						v-model="form.folder"
						:class="['st-ctl font-mono', { 'st-invalid': shown.folder }]"
						type="text"
						:placeholder="windows || profile ? 'D:\\Backups' : '/srv/backups'"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-invalid="!!shown.folder || undefined"
						:aria-describedby="`${uid}-folder-help`"
					>
					<span
						:id="`${uid}-folder-help`"
						:class="shown.folder ? 'st-error' : 'st-help'"
					>{{ shown.folder || t('Where the device saves its backups.') }}</span>
				</div>
			</div>
			<p
				v-if="clientProblem"
				role="status"
				class="rounded-[10px] bg-app-warn-row px-3 py-2.5 text-[13px] text-app-text-2"
			>
				{{ clientProblem }}
			</p>
			<div class="st-field">
				<label
					class="st-label"
					:for="`${uid}-pattern`"
				>{{ t('Which entries are backups') }}</label>
				<input
					:id="`${uid}-pattern`"
					v-model="form.pattern"
					:class="['st-ctl font-mono', { 'st-invalid': shown.pattern }]"
					type="text"
					placeholder="*"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					:aria-invalid="!!shown.pattern || undefined"
					:aria-describedby="`${uid}-pattern-help`"
				>
				<span
					:id="`${uid}-pattern-help`"
					:class="shown.pattern ? 'st-error' : 'st-help'"
				>
					<template v-if="shown.pattern">{{ shown.pattern }}</template>
					<template v-else>
						{{ t('Each folder or file in the folder that matches is one backup. Each run copies only the newest one, once nothing in it has changed for a while.') }}
						<AppRich :text="t('{all} takes every entry; {nightly} takes the entries whose names start with nightly_, one folder down.')">
							<template #all>
								<code class="font-mono text-app-text-2">*</code>
							</template>
							<template #nightly>
								<code class="font-mono text-app-text-2">*/nightly_*</code>
							</template>
						</AppRich>
					</template>
				</span>
				<span class="font-mono text-xs text-app-text-3 [overflow-wrap:anywhere]">{{ t('For example: {path}', { path: example }) }}</span>
			</div>
		</fieldset>

		<!-- To -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ tc('copy', 'To') }}
			</legend>
			<div
				v-if="!choices.length"
				role="status"
				class="flex flex-wrap items-center gap-3 rounded-[10px] border border-app-warn/40 bg-app-warn-row p-3 text-[13px] text-app-text-2"
			>
				<p class="min-w-0 flex-1 basis-60">
					{{ canAddLocation
						? t('Backups need a storage location where devices can only add files, so that nothing on a device can delete or overwrite a backup.')
						: t('Backups need a storage location where devices can only add files. An administrator with the vault permission can make one under Settings → Cloud storage.') }}
				</p>
				<AppButton
					v-if="canAddLocation"
					size="sm"
					variant="secondary"
					:to="`${LOCATIONS_PAGE}?add=add_only`"
				>
					{{ t('Make one') }}
				</AppButton>
			</div>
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
						:aria-describedby="`${uid}-location-help`"
					>
						<option
							value=""
							disabled
						>
							{{ t('Choose…') }}
						</option>
						<option
							v-for="option in choices"
							:key="option.id"
							:value="option.id"
						>
							{{ option.name }}
						</option>
					</select>
					<span
						:id="`${uid}-location-help`"
						:class="shown.location ? 'st-error' : 'st-help'"
					>{{ shown.location || t('Only locations where devices can only add files.') }}</span>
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
						:placeholder="prefixPlaceholder"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-invalid="!!shown.prefix || undefined"
						:aria-describedby="`${uid}-prefix-help`"
					>
					<span
						:id="`${uid}-prefix-help`"
						:class="shown.prefix ? 'st-error' : 'st-help'"
					>{{ shown.prefix || (profile ? t('{folder} is each device’s own folder, named after the device.', { folder: DEVICE_FOLDER }) : t('Empty for the device’s name and the backup’s name.')) }}</span>
				</div>
			</div>
			<p
				v-if="location"
				class="-mt-1 font-mono text-xs text-app-text-3 [overflow-wrap:anywhere]"
			>
				{{ placePath(location, form.prefix || prefixPlaceholder) }}
			</p>
		</fieldset>

		<!-- What to keep -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('What to keep') }}
			</legend>
			<div class="st-grid2">
				<NumberField
					:id="`${uid}-weekly`"
					v-model="form.keepWeekly"
					:label="t('One per week, for the last')"
					:unit="t('weeks')"
					:error="shown.keepWeekly"
				/>
				<NumberField
					:id="`${uid}-latest`"
					v-model="form.keepLatest"
					:label="t('Also the latest')"
					:unit="t('backups')"
					:error="shown.keepLatest"
				/>
			</div>
			<div
				:class="['rounded-[10px] border px-3.5 py-3 text-[13px]', shown.keep ? 'border-app-danger/40 bg-app-danger-bg text-app-danger' : 'border-app-border bg-app-surface-2 text-app-text-2']"
				aria-live="polite"
			>
				<p v-if="shown.keep">
					{{ shown.keep }}
				</p>
				<template v-else-if="keepWords.length">
					<p
						v-for="line in keepWords"
						:key="line"
					>
						{{ line }}
					</p>
				</template>
				<p v-else>
					{{ t('Keep at least one backup: one per week, or a number of the latest.') }}
				</p>
				<p class="mt-1 text-app-text-3">
					{{ t('Procy deletes only backups it copied itself. Nothing is deleted while the newest backup is smaller than usual.') }}
				</p>
			</div>
		</fieldset>

		<!-- When -->
		<fieldset class="flex flex-col gap-3">
			<legend class="st-group-title mb-2">
				{{ t('When') }}
			</legend>
			<p
				v-if="profile"
				class="st-help"
			>
				{{ t('Once the profile is saved, add a schedule of type Backup for it on the Schedules page. It runs on all devices of the profile.') }}
			</p>
			<p
				v-else-if="manySchedules"
				class="st-help"
			>
				{{ t('Several schedules run this backup. Change them on the Schedules page.') }}
			</p>
			<template v-else>
				<OpSegmented
					v-model="form.when.kind"
					size="sm"
					:label="t('When it runs')"
					:options="whenOptions"
				/>
				<div
					v-if="form.when.kind === 'days' || form.when.kind === 'daily'"
					class="flex flex-col gap-3"
				>
					<div
						v-if="form.when.kind === 'days'"
						role="group"
						:aria-label="t('Days')"
						class="flex flex-wrap gap-1.5"
					>
						<label
							v-for="day in WEEK_ORDER"
							:key="day"
							:class="[
								'inline-flex h-10 min-w-[48px] cursor-pointer items-center justify-center rounded-lg border px-2.5 text-sm font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-app-accent',
								form.when.weekdays.includes(day) ? 'border-app-sky bg-app-sky-bg/60 text-app-text' : 'border-app-border-strong text-app-text-3 hover:bg-app-hover',
							]"
						>
							<input
								type="checkbox"
								class="sr-only"
								:checked="form.when.weekdays.includes(day)"
								:aria-label="longDays[day]"
								@change="toggleDay(day)"
							>
							<span aria-hidden="true">{{ shortDays[day] }}</span>
						</label>
					</div>
					<div class="flex flex-wrap items-center gap-2">
						<label
							class="text-sm text-app-text-2"
							:for="`${uid}-time`"
						>{{ t('At') }}</label>
						<input
							:id="`${uid}-time`"
							v-model="form.when.time"
							type="time"
							:class="['st-ctl !w-32', { 'st-invalid': shown.when }]"
						>
						<select
							v-if="zoneOptions.length > 1"
							v-model="zoneValue"
							:aria-label="t('Time zone')"
							class="st-ctl !h-10 !w-auto max-w-full"
						>
							<option
								v-for="o in zoneOptions"
								:key="o.value"
								:value="o.value"
							>
								{{ o.label }}
							</option>
						</select>
						<span
							v-else
							class="text-sm text-app-text-2"
						>{{ zoneText(form.when.zone) }}</span>
					</div>
				</div>
				<div
					v-else-if="form.when.kind === 'cron'"
					class="st-field"
				>
					<label
						class="st-label"
						:for="`${uid}-cron`"
					>{{ t('Cron expression') }}</label>
					<input
						:id="`${uid}-cron`"
						v-model="form.when.cron"
						:class="['st-ctl font-mono', { 'st-invalid': shown.when }]"
						type="text"
						placeholder="0 3 * * 1,3,5"
						autocomplete="off"
						spellcheck="false"
					>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						<select
							v-if="zoneOptions.length > 1"
							v-model="zoneValue"
							:aria-label="t('Time zone')"
							class="st-ctl !h-10 !w-auto max-w-full"
						>
							<option
								v-for="o in zoneOptions"
								:key="o.value"
								:value="o.value"
							>
								{{ o.label }}
							</option>
						</select>
						<span
							v-else
							class="text-sm text-app-text-2"
						>{{ zoneText(form.when.zone) }}</span>
					</div>
				</div>
				<p
					v-if="shown.when"
					class="st-error"
				>
					{{ shown.when }}
				</p>
				<p
					v-else-if="cronWords"
					class="st-help"
				>
					{{ cronWords }}
				</p>
				<p
					v-else-if="form.when.kind === 'none'"
					class="st-help"
				>
					{{ t('It runs only when someone uses Run now.') }}
				</p>
			</template>
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
					<OpCheckbox v-model="form.alert">
						{{ t('Email the administrators when no backup arrived for') }}
					</OpCheckbox>
					<label
						class="sr-only"
						:for="`${uid}-alert`"
					>{{ t('Hours') }}</label>
					<input
						:id="`${uid}-alert`"
						v-model="form.alertAfterH"
						type="text"
						inputmode="numeric"
						:disabled="!form.alert"
						:class="['st-ctl !h-9 !w-20 text-center', { 'st-invalid': shown.alert }]"
						@input="alertTouched = true"
					>
					<span class="text-sm text-app-text">{{ t('hours') }}</span>
				</div>
				<span :class="shown.alert ? 'st-error' : 'st-help'">{{ shown.alert || alertHelp }}</span>
			</div>
		</fieldset>

		<!-- Advanced -->
		<details class="group rounded-[10px] border border-app-border">
			<summary class="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3.5 text-sm font-medium text-app-text">
				<ChevronRight
					class="h-4 w-4 shrink-0 text-app-text-3 transition-transform group-open:rotate-90"
					aria-hidden="true"
				/>
				{{ t('Advanced') }}
			</summary>
			<div class="flex flex-col gap-3 border-t border-app-border px-3.5 py-3.5">
				<div class="st-grid2">
					<NumberField
						:id="`${uid}-settle`"
						v-model="form.settleMin"
						:label="t('Finished after no change for')"
						unit="min"
						:error="shown.settle"
						:help="t('A backup still being written waits until then.')"
					/>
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
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-skip`"
					>{{ t('Skip files named') }}</label>
					<textarea
						:id="`${uid}-skip`"
						v-model="form.skip"
						rows="3"
						:class="['st-ctl', { 'st-invalid': shown.skip }]"
						spellcheck="false"
						:aria-describedby="`${uid}-skip-help`"
					/>
					<span
						:id="`${uid}-skip-help`"
						:class="shown.skip ? 'st-error' : 'st-help'"
					>{{ shown.skip || t('One pattern per line; * stands for any characters.') }}</span>
				</div>
			</div>
		</details>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { ChevronRight, CircleAlert } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import NumberField from '~/components/storage/NumberField.vue';
import type { Backup, BackupInput, Client, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import {
	FIRST_BACKUP_CLIENT, backupDefaults, backupFormOf, backupInput, backupLocations, backupProblems, backupSchedulePayload, cronOf, defaultBackupPrefix,
	keepLines, suggestedAlertH, weekdayNames, type BackupForm,
} from '~/utils/backups';
import { browserZone, describeCron, zoneText } from '~/utils/cronText';
import { compareVersions, platformOf } from '~/utils/deviceList';
import { t, tc } from '~/utils/i18n';
import { DEVICE_FOLDER } from '~/utils/profileStorage';
import { LOCATIONS_PAGE, normalizePrefix, placePath } from '~/utils/storage';

const props = withDefaults(defineProps<{
	modelValue: boolean;
	/** For the devices of a device profile: no device, and no schedule. */
	profile?: boolean;
	devices?: Client[];
	locations: StorageLocation[];
	/** A new backup of this device. */
	deviceId?: string;
	existing?: (BackupInput & { id?: string; schedules?: Backup['schedules']; client_name?: string }) | null;
}>(), { devices: () => [], deviceId: '', existing: null });
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'saved', backup: Backup): void;
	(e: 'done', backup: BackupInput): void;
}>();

const { $api } = useNuxtApp();
const { isAdmin } = useIsAdmin();
const { can } = usePermissions();
const canAddLocation = computed(() => isAdmin.value && can('vault'));
const uid = useId();
const form = reactive<BackupForm>(backupDefaults());
const submitted = ref(false);
const saving = ref(false);
const error = ref('');
/** The alert follows the schedule until it is typed. */
const alertTouched = ref(false);
/** A new backup saved by this form whose schedule failed: sending again changes it, not a second one. */
const createdId = ref('');

/** Monday first, as most of the world's weeks; Sunday is 0. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const longDays = computed(() => weekdayNames('long'));
const shortDays = computed(() => weekdayNames('short'));
const whenOptions = computed(() => [
	{ value: 'days', label: t('On these days') },
	{ value: 'daily', label: t('Every day') },
	{ value: 'cron', label: t('Cron') },
	...(oneSchedule.value ? [] : [{ value: 'none', label: t('Only Run now') }]),
]);

const choices = computed(() => backupLocations(props.locations));
const location = computed(() => choices.value.find(l => l.id === form.locationId) ?? null);
// An edited backup's device is listed even when the page has no device list (the backup's own page).
const deviceOptions = computed(() => [
	...props.devices.map(d => ({ id: d.id!, name: d.name || d.id! })),
	...(props.existing?.client_id && !props.devices.some(d => d.id === props.existing!.client_id)
		? [{ id: props.existing.client_id, name: props.existing.client_name || props.existing.client_id }]
		: []),
]
	.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })));
const device = computed(() => props.devices.find(d => d.id === form.clientId) ?? null);
const deviceName = computed(() => device.value?.name || props.existing?.client_name || form.clientId);
/** null for a device profile: folders of Windows and other systems. */
const windows = computed<boolean | null>(() => (props.profile ? null : device.value ? platformOf({ ...device.value, id: device.value.id! }) === 'windows' : /^[a-z]:/i.test(form.folder.trim())));
const clientProblem = computed(() => {
	const version = device.value?.version;
	return !props.profile && version && compareVersions(version, FIRST_BACKUP_CLIENT) < 0
		? t('Update the Procy client on {device} to {version} or newer. Until then the backup is saved but doesn’t run.', { device: deviceName.value, version: FIRST_BACKUP_CLIENT })
		: '';
});
const example = computed(() => {
	const folder = form.folder.trim() || (windows.value === false ? '/srv/backups' : 'D:\\Backups');
	const sep = /^[a-z]:/i.test(folder) ? '\\' : '/';
	return `${folder.replace(/[\\/]+$/, '')}${sep}${(form.pattern.trim() || '*').replaceAll('\\', '/').split('/').filter(Boolean).join(sep)}`;
});
const prefixPlaceholder = computed(() => (props.profile
	? `${DEVICE_FOLDER}/${defaultBackupPrefix('x', form.name.trim() || 'backup').split('/')[1] ?? ''}/`
	: defaultBackupPrefix(deviceName.value || 'device', form.name.trim() || 'backup')));

const schedules = computed(() => props.existing?.schedules ?? []);
const oneSchedule = computed(() => (schedules.value.length === 1 ? schedules.value[0]! : null));
const manySchedules = computed(() => schedules.value.length > 1);
// The time is the person's own unless the schedule says otherwise; a schedule saved without a zone runs in the
// server's, and keeps doing so until someone picks another zone.
const myZone = browserZone();
const SERVER_ZONE = '';
const savedZone = ref<string | null>(null);
const zoneOptions = computed(() => {
	const list: { value: string; label: string }[] = [];
	if (myZone) list.push({ value: myZone, label: t('{zone} (your time zone)', { zone: myZone }) });
	if (savedZone.value && savedZone.value !== myZone) list.push({ value: savedZone.value, label: t('{zone} time', { zone: savedZone.value }) });
	if ((savedZone.value === null && oneSchedule.value) || !myZone) list.push({ value: SERVER_ZONE, label: t('Server time') });
	return list;
});
const zoneValue = computed({
	get: () => form.when.zone ?? SERVER_ZONE,
	set: (v: string) => {
		form.when.zone = v || null;
	},
});
const cronWords = computed(() => {
	const cron = cronOf(form.when);
	return cron ? describeCron(cron) : null;
});

const keepWords = computed(() => {
	const w = Number(form.keepWeekly);
	const l = Number(form.keepLatest);
	return Number.isInteger(w) && Number.isInteger(l) && w >= 0 && l >= 0 ? keepLines(w, l) : [];
});

const suggestion = computed(() => (props.profile || manySchedules.value ? null : suggestedAlertH(cronOf(form.when))));
const alertHelp = computed(() => (suggestion.value
	? t('Suggested for this schedule: {n} hours, the longest time between two runs and a day more.', { n: suggestion.value })
	: t('Counted from the last backup that arrived completely. One email per gap, and one when backups arrive again.')));
watch(suggestion, (n) => {
	if (n && !alertTouched.value) form.alertAfterH = String(n);
});

const toggleDay = (day: number) => {
	const days = new Set(form.when.weekdays);
	if (days.has(day)) days.delete(day);
	else days.add(day);
	form.when.weekdays = [...days].sort((a, b) => a - b);
};

watch(() => props.modelValue, (open) => {
	if (!open) return;
	const location = choices.value.length === 1 ? choices.value[0]!.id : '';
	Object.assign(form, props.existing ? backupFormOf(props.existing, oneSchedule.value?.schedule || null) : backupDefaults(props.deviceId, location));
	// A saved schedule of the backup is shown as it is, its alert as saved.
	if (props.existing && oneSchedule.value && !oneSchedule.value.schedule) form.when = { ...form.when, kind: 'none' };
	alertTouched.value = !!props.existing;
	savedZone.value = form.when.zone;
	createdId.value = '';
	submitted.value = false;
	error.value = '';
}, { immediate: true });

const problems = computed(() => {
	const p = backupProblems(form, windows.value);
	if (props.profile) {
		const parts = normalizePrefix(form.prefix).split('/');
		if (form.prefix.trim() && !parts.includes(DEVICE_FOLDER)) p.prefix = t('Devices write here, so each needs its own folder. Add {folder} as one of the folders.', { folder: DEVICE_FOLDER });
	}
	return p;
});
const shown = computed(() => (submitted.value ? problems.value : {}));

const save = async () => {
	submitted.value = true;
	error.value = '';
	if (Object.keys(problems.value).length) return;
	const input = backupInput(form, windows.value);
	if (props.profile) {
		const { client_id: _client, ...entry } = input;
		emit('done', { ...entry, prefix: entry.prefix || prefixPlaceholder.value } as BackupInput);
		emit('update:modelValue', false);
		return;
	}
	saving.value = true;
	try {
		// Left empty, the server names the folder after the device and the backup.
		const body = input.prefix ? input : { ...input, prefix: undefined };
		const id = props.existing?.id || createdId.value;
		const saved = id ? await $api.backups.update(id, body) : await $api.backups.create(body);
		if (!props.existing) createdId.value = saved.id;
		const cron = cronOf(form.when);
		try {
			if (oneSchedule.value && cron && cron !== oneSchedule.value.schedule) {
				await $api.schedules.update(oneSchedule.value.id, backupSchedulePayload(oneSchedule.value.name || saved.name, cron, { backupId: saved.id }));
			}
			else if (!schedules.value.length && cron) {
				await $api.schedules.create(backupSchedulePayload(saved.name, cron, { backupId: saved.id }));
			}
		}
		catch (e) {
			// The backup is saved; say why it has no schedule, and let the form be sent again for it.
			emit('saved', saved);
			error.value = t('The backup is saved, but its schedule couldn’t be: {reason}', { reason: apiErrorMessage(e) });
			return;
		}
		emit('saved', saved);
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

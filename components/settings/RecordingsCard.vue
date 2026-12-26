<!--
	Recording of terminal sessions and remote desktops (GET/PUT /recordings/settings): every member sees the setting,
	administrators change it. Only on servers with the `session_recording` capability; desktops only on servers whose
	settings have `desktop`, each with its own mode and the same retention.
-->
<template>
	<AppCard
		v-if="sessionRecording && (settings || error)"
		:title="desktop ? t('Session recordings') : t('Terminal recordings')"
		:description="desktop
			? t('Whether terminals and remote desktops opened on the website are recorded, each on its own, and for how long recordings are kept.')
			: t('Whether what appears on the screen of terminal sessions in the browser is recorded, and for how long it is kept.')"
	>
		<p
			v-if="!settings"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
		</p>
		<form
			v-else
			class="flex flex-col gap-4"
			@submit.prevent="save"
		>
			<p
				v-if="serverText"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger"
			>
				{{ serverText }}
			</p>
			<p
				v-if="vaultText"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger"
			>
				{{ vaultText }}
				<NuxtLink
					to="/vault"
					class="font-medium underline underline-offset-2"
				>{{ t('Go to the vault') }}</NuxtLink>
			</p>
			<div
				v-if="isAdmin && !unavailable && shownUnrecorded && shownUnrecorded.count > 0"
				role="status"
				class="flex flex-wrap items-center gap-3 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text"
			>
				<span class="min-w-0 flex-1">{{ unrecordedText(shownUnrecorded) }}</span>
				<AppButton
					variant="secondary"
					:disabled="ending"
					@click="endOpen = true"
				>
					{{ t('End them') }}
				</AppButton>
			</div>
			<p
				v-if="desktopsOffText"
				role="status"
				class="rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] font-medium text-app-text"
			>
				{{ desktopsOffText }}
			</p>
			<div
				role="radiogroup"
				:aria-labelledby="`${uid}-label`"
				class="flex flex-col gap-2"
			>
				<span
					:id="`${uid}-label`"
					:class="desktop ? 'text-sm font-semibold text-app-text' : 'sr-only'"
				>{{ desktop ? t('Terminals') : t('Recording') }}</span>
				<label
					v-for="m in RECORDING_MODES"
					:key="m"
					:class="[
						'flex min-h-[44px] items-start gap-3 rounded-[10px] border px-3 py-2.5 transition-colors',
						mode === m ? 'border-app-accent bg-app-accent/5 shadow-[inset_0_0_0_1px_rgb(var(--app-accent))]' : 'border-app-border-strong',
						isAdmin && !saving ? 'cursor-pointer hover:bg-app-hover' : 'cursor-default',
					]"
				>
					<input
						v-model="mode"
						type="radio"
						:name="`${uid}-mode`"
						:value="m"
						:disabled="!isAdmin || saving || unavailable"
						class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
					>
					<span class="min-w-0">
						<span class="block text-sm font-medium text-app-text">{{ RECORDING_MODE_TEXT[m].label }}</span>
						<span class="block text-[13px] text-app-text-3">{{ RECORDING_MODE_TEXT[m].line }}</span>
					</span>
				</label>
			</div>

			<div
				v-if="desktop"
				role="radiogroup"
				:aria-labelledby="`${uid}-desktop-label`"
				:aria-describedby="desktop.canTurnOn ? undefined : `${uid}-desktop-why`"
				class="flex flex-col gap-2"
			>
				<span
					:id="`${uid}-desktop-label`"
					class="text-sm font-semibold text-app-text"
				>{{ t('Remote desktops') }}</span>
				<FeatureGate
					v-if="desktop.mode === 'off'"
					feature="desktop_recordings"
					:is-admin="isAdmin"
					:what="t('Recordings of remote desktops are kept in Procy’s storage, so Procy’s operators turn them on for each organization.')"
				/>
				<p
					v-if="desktopServerText"
					role="alert"
					class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger"
				>
					{{ desktopServerText }}
				</p>
				<p
					v-else-if="!desktop.canTurnOn"
					:id="`${uid}-desktop-why`"
					class="rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text-2"
				>
					{{ t('Recording of remote desktops can’t be turned on now.') }} {{ desktop.unavailableMessage }}
				</p>
				<label
					v-for="m in RECORDING_MODES"
					:key="m"
					:class="[
						'flex min-h-[44px] items-start gap-3 rounded-[10px] border px-3 py-2.5 transition-colors',
						desktopMode === m ? 'border-app-accent bg-app-accent/5 shadow-[inset_0_0_0_1px_rgb(var(--app-accent))]' : 'border-app-border-strong',
						isAdmin && !saving && !desktopLocked(m) ? 'cursor-pointer hover:bg-app-hover' : 'cursor-default',
						desktopLocked(m) ? 'opacity-60' : '',
					]"
				>
					<input
						v-model="desktopMode"
						type="radio"
						:name="`${uid}-desktop-mode`"
						:value="m"
						:disabled="!isAdmin || saving || unavailable || desktopLocked(m)"
						class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
					>
					<span class="min-w-0">
						<span class="block text-sm font-medium text-app-text">{{ DESKTOP_MODE_TEXT[m].label }}</span>
						<span class="block text-[13px] text-app-text-3">{{ DESKTOP_MODE_TEXT[m].line }}</span>
					</span>
				</label>
			</div>

			<OpField
				:label="t('Keep recordings for (days)')"
				:for-id="`${uid}-days`"
				:help="t('{min} to {max} days. Older recordings are deleted.', { min: String(minDays), max: String(settings.maxRetentionDays) })"
				:error="touched ? invalid : ''"
			>
				<OpInput
					:id="`${uid}-days`"
					v-model="days"
					type="number"
					:min="minDays"
					:max="settings.maxRetentionDays"
					class="max-w-[160px]"
					:disabled="!isAdmin || saving || unavailable"
					:invalid="touched && !!invalid"
					@blur="touched = true"
				/>
			</OpField>

			<p
				v-if="settings.retentionShortenedUntil"
				class="text-[13px] text-app-text-3"
			>
				{{ tn('The retention was shortened: until {date}, recordings are still kept for {n} days.', 'The retention was shortened: until {date}, recordings are still kept for {n} days.', settings.effectiveRetentionDays, { date: formatWhen(settings.retentionShortenedUntil) }) }}
			</p>

			<div class="flex flex-col gap-1.5">
				<div class="flex items-baseline justify-between gap-3 text-[13px]">
					<span class="font-medium text-app-text">{{ desktop ? t('Storage used by terminals') : t('Storage used') }}</span>
					<span class="tabular-nums text-app-text-2">
						{{ settings.maxOrganizationBytes ? t('{used} of {max}', { used: formatBytes(settings.usedBytes), max: formatBytes(settings.maxOrganizationBytes) }) : formatBytes(settings.usedBytes) }}
					</span>
				</div>
				<div
					v-if="settings.maxOrganizationBytes"
					class="h-1.5 w-full overflow-hidden rounded-full bg-app-muted"
					role="progressbar"
					:aria-label="t('Recording storage used')"
					:aria-valuenow="Math.round(usedShare)"
					aria-valuemin="0"
					aria-valuemax="100"
				>
					<span
						:class="['block h-full', usedShare >= 90 ? 'bg-app-danger' : 'bg-app-accent']"
						:style="{ width: `${usedShare}%` }"
					/>
				</div>
				<p
					v-if="settings.maxSessionOutputBytes || settings.maxSessionBytes"
					class="text-[13px] text-app-text-3"
				>
					<template v-if="settings.maxSessionOutputBytes">
						{{ t('At most {size} of one session’s output is recorded.', { size: formatBytes(settings.maxSessionOutputBytes) }) }}
					</template>
					<template v-if="settings.maxSessionBytes">
						{{ t('At most {size} is stored for one session.', { size: formatBytes(settings.maxSessionBytes) }) }}
					</template>
				</p>
			</div>

			<div
				v-if="desktop"
				class="flex flex-col gap-1.5"
			>
				<div class="flex items-baseline justify-between gap-3 text-[13px]">
					<span class="font-medium text-app-text">{{ t('Storage used by remote desktops') }}</span>
					<span class="tabular-nums text-app-text-2">
						{{ desktop.maxOrganizationBytes ? t('{used} of {max}', { used: formatBytes(desktop.usedBytes), max: formatBytes(desktop.maxOrganizationBytes) }) : formatBytes(desktop.usedBytes) }}
					</span>
				</div>
				<div
					v-if="desktop.maxOrganizationBytes"
					class="h-1.5 w-full overflow-hidden rounded-full bg-app-muted"
					role="progressbar"
					:aria-label="t('Storage used by recordings of remote desktops')"
					:aria-valuenow="Math.round(desktopShare)"
					aria-valuemin="0"
					aria-valuemax="100"
				>
					<span
						:class="['block h-full', desktopShare >= 90 ? 'bg-app-danger' : 'bg-app-accent']"
						:style="{ width: `${desktopShare}%` }"
					/>
				</div>
				<p
					v-if="desktop.maxSessionBytes"
					class="text-[13px] text-app-text-3"
				>
					{{ t('At most {size} is stored for one remote desktop.', { size: formatBytes(desktop.maxSessionBytes) }) }}
					{{ t('Past half of that, the screen is recorded every 2 seconds, past 80% every 5 seconds.') }}
				</p>
			</div>

			<div class="flex flex-col gap-1.5 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text-2">
				<p v-if="desktop">
					{{ t('Only terminals and remote desktops opened on the website are recorded.') }} {{ recordedScreen() }}
					{{ desktopRecordedText(desktop.picturesPerSecond) }} {{ t('A recording can show secrets that were on screen.') }}
				</p>
				<p v-else>
					{{ t('Only terminal sessions in the browser are recorded.') }} {{ recordedScreen() }} {{ t('A recording can show secrets that were on screen.') }}
				</p>
				<p>{{ notRecorded(settings) }} {{ t('End-to-end tunnels: {text}', { text: relayedEncrypted() }) }}</p>
			</div>

			<p class="text-[13px] text-app-text-3">
				<template v-if="!isAdmin">
					{{ t('Only administrators can change it.') }}
				</template>
				<template v-if="settings.updatedBy && settings.updatedAt">
					{{ t('Changed by {name} {time} ({date}).', { name: settings.updatedBy, time: relativeTime(settings.updatedAt), date: formatWhen(settings.updatedAt) }) }}
				</template>
			</p>
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
			<div
				v-if="isAdmin"
				class="flex justify-end gap-2"
			>
				<AppButton
					v-if="changed"
					variant="secondary"
					:disabled="saving"
					@click="reset"
				>
					{{ t('Cancel') }}
				</AppButton>
				<AppButton
					type="submit"
					:disabled="!changed || saving || unavailable"
				>
					{{ saving ? t('Saving…') : t('Save') }}
				</AppButton>
			</div>
		</form>

		<Modal
			:model-value="confirmLines.length > 0"
			:title="desktop ? t('Change recording?') : t('Change terminal recording?')"
			:ok-text="t('Change it')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="saving"
			@update:model-value="(open: boolean) => { if (!open) confirmLines = [] }"
			@ok="confirmSave"
		>
			<ul class="flex list-disc flex-col gap-2 pl-5 text-sm text-app-text-2">
				<li
					v-for="l in confirmLines"
					:key="l"
				>
					{{ l }}
				</li>
			</ul>
		</Modal>

		<Modal
			:model-value="endOpen"
			:title="shownUnrecorded?.desktops ? t('End sessions that aren’t recorded?') : t('End terminal sessions that aren’t recorded?')"
			:ok-text="t('End them')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="ending"
			@update:model-value="(open: boolean) => { endOpen = open }"
			@ok="endUnrecorded"
		>
			<p class="text-sm text-app-text-2">
				<template v-if="shownUnrecorded">
					{{ unrecordedText(shownUnrecorded) }}
				</template>
				{{ t('The people using them are told that an administrator ended them because recording is now required.') }}
				{{ t('They can reconnect, and their new sessions are recorded.') }}
			</p>
		</Modal>
	</AppCard>
</template>

<script setup lang="ts">
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import { relativeTime } from '~/components/device/deviceHelpers';
import { apiErrorMessage } from '~/utils/apiError';
import Modal from '~/components/Modal.vue';
import { apiErrorCode } from '~/utils/billing';
import {
	CONFIRMATION_REQUIRED, DESKTOP_MODE_TEXT, DESKTOP_RECORDING_UNAVAILABLE, desktopModeError, desktopRecordedText, desktopsNotRecordedWarning,
	formatWhen, minRetention, notRecorded, recordedScreen, RECORDING_MODE_TEXT, RECORDING_MODES, relayedEncrypted,
	serverWarning, settingsChange, settingsConfirmation, settingsError, unrecordedText, vaultWarning,
	type RecordingSettings, type RecordingSettingsMode, type Unrecorded,
} from '~/utils/recordings';
import { formatBytes } from '~/utils/usage';
import FeatureGate from '~/components/features/FeatureGate.vue';
import { featureErrorKey } from '~/utils/features';
import { t, tn } from '~/utils/i18n';

const props = defineProps<{ isAdmin: boolean }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { sessionRecording, recordedDesktopAccess } = useCapabilities();
// Desktop recordings are an operator-enabled feature on servers with platform operators.
const { isOn, load: loadFeatures } = useFeatures();
const uid = useId();

const settings = ref<RecordingSettings | null>(null);
const mode = ref<RecordingSettingsMode>('off');
const desktopMode = ref<RecordingSettingsMode>('off');
const days = ref<string | number>('');
const touched = ref(false);
const saving = ref(false);
const error = ref('');

const reset = () => {
	mode.value = settings.value?.mode ?? 'off';
	desktopMode.value = settings.value?.desktop?.mode ?? 'off';
	days.value = settings.value?.retentionDays ?? '';
	touched.value = false;
	error.value = '';
};

let requested = false;
watch(sessionRecording, async (on) => {
	if (!on || requested) return;
	requested = true;
	try {
		settings.value = await $api.recordings.settings();
		reset();
		if (anyRequired()) void loadUnrecorded();
	}
	catch (e) {
		error.value = t('Couldn\'t load the recording setting: {error}', { error: apiErrorMessage(e) });
	}
}, { immediate: true });

const minDays = computed(() => minRetention(settings.value?.minRetentionDays ?? 0));
/** Recording of remote desktops; null on servers that can't record them, which show nothing of it. */
const desktop = computed(() => settings.value?.desktop ?? null);
const desktopsOffText = computed(() => desktopsNotRecordedWarning(settings.value));
/** A mode for desktops that can't be chosen now: with desktop recordings off, only the current mode or Off. */
const desktopLocked = (m: RecordingSettingsMode) => !!desktopModeError(desktop.value, m)
	|| (m !== 'off' && m !== desktop.value?.mode && !isOn('desktop_recordings'));
/** Desktops are to be recorded, and this server can't now. */
const desktopServerText = computed(() => {
	const d = desktop.value;
	if (!d || d.mode === 'off' || d.serverRecords) return '';
	const what = d.mode === 'required' ? t('Remote desktops don’t open while it can’t.') : t('Remote desktops open unrecorded while it can’t, and the person is told.');
	return `${t('This server can’t record remote desktops now.')} ${d.unavailableMessage} ${what}`.replace(/\s+/g, ' ').trim();
});
const desktopShare = computed(() => {
	const d = desktop.value;
	return d?.maxOrganizationBytes ? Math.min(100, (d.usedBytes / d.maxOrganizationBytes) * 100) : 0;
});
const desktopChanged = computed(() => !!desktop.value && desktopMode.value !== desktop.value.mode);
const vaultText = computed(() => vaultWarning(settings.value));
const serverText = computed(() => serverWarning(settings.value));
/** The server can't open its recordings: nothing can be changed. */
const unavailable = computed(() => !!settings.value?.problem);
const invalid = computed(() => (settings.value
	? settingsError(mode.value, days.value, settings.value.maxRetentionDays, settings.value.minRetentionDays)
	: ''));
const changed = computed(() => !!settings.value
	&& (mode.value !== settings.value.mode || desktopChanged.value || String(days.value).trim() !== String(settings.value.retentionDays)));
const usedShare = computed(() => {
	const s = settings.value;
	return s?.maxOrganizationBytes ? Math.min(100, (s.usedBytes / s.maxOrganizationBytes) * 100) : 0;
});

// ---- open sessions that aren't recorded (administrators, while recording is required) ----

const unrecorded = ref<Unrecorded | null>(null);
/** Desktops are listed and ended with the terminals only by a server that has recorded_desktop_access. */
const desktopsRequired = () => recordedDesktopAccess.value && settings.value?.desktop?.mode === 'required';
const anyRequired = () => settings.value?.mode === 'required' || desktopsRequired();
/** What can be ended: the kinds that are required now (the server lists the others too). */
const shownUnrecorded = computed((): Unrecorded | null => {
	const u = unrecorded.value;
	if (!u || !settings.value) return null;
	const terminalsRequired = settings.value.mode === 'required';
	if (u.desktops === undefined) return terminalsRequired ? u : null;
	const terminals = terminalsRequired ? u.terminals ?? 0 : 0;
	const desktops = desktopsRequired() ? u.desktops : 0;
	return { ...u, count: terminals + desktops, terminals, desktops };
});
const endOpen = ref(false);
const ending = ref(false);

async function loadUnrecorded() {
	if (!props.isAdmin) return;
	try {
		unrecorded.value = await $api.recordings.unrecorded(recordedDesktopAccess.value);
	}
	catch {
		// An older server: nothing to offer.
		unrecorded.value = null;
	}
}

async function endUnrecorded() {
	ending.value = true;
	try {
		const ended = await $api.recordings.endUnrecorded(desktopsRequired());
		endOpen.value = false;
		snackbar.add({ type: 'success', text: tn('{n} session ended', '{n} sessions ended', ended) });
		await loadUnrecorded();
	}
	catch (e) {
		endOpen.value = false;
		snackbar.add({ type: 'error', text: t('Couldn\'t end them: {error}', { error: apiErrorMessage(e) }) });
	}
	finally {
		ending.value = false;
	}
}

/** Why desktops can't be recorded may have changed: shown again, without undoing what is being chosen. */
async function refreshDesktop() {
	try {
		const fresh = await $api.recordings.settings();
		if (fresh && settings.value) settings.value = { ...settings.value, desktop: fresh.desktop };
	}
	catch {
		// The error above says enough.
	}
}

// ---- saving ----

/** What to confirm before saving; empty when nothing needs asking. */
const confirmLines = ref<string[]>([]);

const save = async () => {
	touched.value = true;
	if (!props.isAdmin || !changed.value || invalid.value || !settings.value) return;
	const retention = Number(String(days.value).trim());
	// Turning recording off or shortening the retention is asked about first; the server insists too.
	const lines = settingsConfirmation(settingsChange(settings.value, mode.value, retention, desktopChanged.value ? desktopMode.value : undefined), retention);
	if (lines.length) {
		confirmLines.value = lines;
		return;
	}
	await send(false);
};

const confirmSave = async () => {
	await send(true);
	confirmLines.value = [];
};

async function send(confirm: boolean) {
	const retention = Number(String(days.value).trim());
	saving.value = true;
	error.value = '';
	try {
		// Desktops are sent only when changed: left out, the server keeps them as they are.
		const saved = await $api.recordings.saveSettings(mode.value, retention, confirm, desktopChanged.value ? desktopMode.value : undefined);
		if (saved) settings.value = saved;
		reset();
		snackbar.add({ type: 'success', text: t('Recording setting saved') });
		if (anyRequired()) await loadUnrecorded();
		else unrecorded.value = null;
	}
	catch (e) {
		// The server wants the confirmation this page didn't think was needed: ask with its words.
		if (!confirm && apiErrorCode(e) === CONFIRMATION_REQUIRED) confirmLines.value = [apiErrorMessage(e)];
		else if (featureErrorKey(e) !== null) {
			error.value = t('Nothing was changed. Procy’s operators haven’t turned on recordings of remote desktops for your organization.');
			desktopMode.value = settings.value?.desktop?.mode ?? 'off';
			void loadFeatures(true);
		}
		else if (apiErrorCode(e) === DESKTOP_RECORDING_UNAVAILABLE) {
			error.value = t('Nothing was changed. Remote desktops can’t be recorded now: {error}', { error: apiErrorMessage(e) });
			void refreshDesktop();
		}
		else error.value = t('Couldn\'t save: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
}
</script>

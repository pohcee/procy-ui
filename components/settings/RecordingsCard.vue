<!--
	Recording of terminal sessions (GET/PUT /recordings/settings): every member sees the setting, administrators change
	it. Only on servers with the `session_recording` capability.
-->
<template>
	<AppCard
		v-if="sessionRecording && (settings || error)"
		title="Terminal recordings"
		description="Whether what appears on the screen of terminal sessions in the browser is recorded, and for how long it is kept."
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
				>Go to the vault</NuxtLink>
			</p>
			<div
				v-if="isAdmin && !unavailable && unrecorded && unrecorded.count > 0 && settings.mode === 'required'"
				role="status"
				class="flex flex-wrap items-center gap-3 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text"
			>
				<span class="min-w-0 flex-1">{{ unrecordedText(unrecorded) }}</span>
				<AppButton
					variant="secondary"
					:disabled="ending"
					@click="endOpen = true"
				>
					End them
				</AppButton>
			</div>
			<div
				role="radiogroup"
				:aria-labelledby="`${uid}-label`"
				class="flex flex-col gap-2"
			>
				<span
					:id="`${uid}-label`"
					class="sr-only"
				>Recording</span>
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

			<OpField
				label="Keep recordings for (days)"
				:for-id="`${uid}-days`"
				:help="`${minDays} to ${settings.maxRetentionDays} days. Older recordings are deleted.`"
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
				The retention was shortened: until {{ formatWhen(settings.retentionShortenedUntil) }}, recordings are still kept
				for {{ settings.effectiveRetentionDays }} days.
			</p>

			<div class="flex flex-col gap-1.5">
				<div class="flex items-baseline justify-between gap-3 text-[13px]">
					<span class="font-medium text-app-text">Storage used</span>
					<span class="tabular-nums text-app-text-2">
						{{ formatBytes(settings.usedBytes) }}<template v-if="settings.maxOrganizationBytes"> of {{ formatBytes(settings.maxOrganizationBytes) }}</template>
					</span>
				</div>
				<div
					v-if="settings.maxOrganizationBytes"
					class="h-1.5 w-full overflow-hidden rounded-full bg-app-muted"
					role="progressbar"
					aria-label="Recording storage used"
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
						At most {{ formatBytes(settings.maxSessionOutputBytes) }} of one session’s output is recorded.
					</template>
					<template v-if="settings.maxSessionBytes">
						At most {{ formatBytes(settings.maxSessionBytes) }} is stored for one session.
					</template>
				</p>
			</div>

			<div class="flex flex-col gap-1.5 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text-2">
				<p>
					Only terminal sessions in the browser are recorded. {{ RECORDED_SCREEN }} A recording can show secrets that
					were on screen.
				</p>
				<p>{{ NOT_RECORDED }} End-to-end tunnels: {{ RELAYED_ENCRYPTED }}</p>
			</div>

			<p class="text-[13px] text-app-text-3">
				<template v-if="!isAdmin">
					Only administrators can change it.
				</template>
				<template v-if="settings.updatedBy && settings.updatedAt">
					Changed by {{ settings.updatedBy }} {{ relativeTime(settings.updatedAt) }} ({{ formatWhen(settings.updatedAt) }}).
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
					Cancel
				</AppButton>
				<AppButton
					type="submit"
					:disabled="!changed || saving || unavailable"
				>
					{{ saving ? 'Saving…' : 'Save' }}
				</AppButton>
			</div>
		</form>

		<Modal
			:model-value="confirmLines.length > 0"
			title="Change terminal recording?"
			ok-text="Change it"
			cancel-text="Cancel"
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
			title="End terminal sessions that aren’t recorded?"
			ok-text="End them"
			cancel-text="Cancel"
			:show-cancel="true"
			:ok-disabled="ending"
			@update:model-value="(open: boolean) => { endOpen = open }"
			@ok="endUnrecorded"
		>
			<p class="text-sm text-app-text-2">
				<template v-if="unrecorded">
					{{ unrecordedText(unrecorded) }}
				</template>
				The people using them are told that an administrator ended them because recording is now required. They can
				reconnect, and their new sessions are recorded.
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
	CONFIRMATION_REQUIRED, formatWhen, minRetention, NOT_RECORDED, RECORDED_SCREEN, RECORDING_MODE_TEXT, RECORDING_MODES, RELAYED_ENCRYPTED,
	serverWarning, settingsChange, settingsConfirmation, settingsError, unrecordedText, vaultWarning,
	type RecordingSettings, type RecordingSettingsMode, type Unrecorded,
} from '~/utils/recordings';
import { formatBytes } from '~/utils/usage';

const props = defineProps<{ isAdmin: boolean }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { sessionRecording } = useCapabilities();
const uid = useId();

const settings = ref<RecordingSettings | null>(null);
const mode = ref<RecordingSettingsMode>('off');
const days = ref<string | number>('');
const touched = ref(false);
const saving = ref(false);
const error = ref('');

const reset = () => {
	mode.value = settings.value?.mode ?? 'off';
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
		if (settings.value?.mode === 'required') void loadUnrecorded();
	}
	catch (e) {
		error.value = `Couldn't load the recording setting: ${apiErrorMessage(e)}`;
	}
}, { immediate: true });

const minDays = computed(() => minRetention(settings.value?.minRetentionDays ?? 0));
const vaultText = computed(() => vaultWarning(settings.value));
const serverText = computed(() => serverWarning(settings.value));
/** The server can't open its recordings: nothing can be changed. */
const unavailable = computed(() => !!settings.value?.problem);
const invalid = computed(() => (settings.value
	? settingsError(mode.value, days.value, settings.value.maxRetentionDays, settings.value.minRetentionDays)
	: ''));
const changed = computed(() => !!settings.value
	&& (mode.value !== settings.value.mode || String(days.value).trim() !== String(settings.value.retentionDays)));
const usedShare = computed(() => {
	const s = settings.value;
	return s?.maxOrganizationBytes ? Math.min(100, (s.usedBytes / s.maxOrganizationBytes) * 100) : 0;
});

// ---- open sessions that aren't recorded (administrators, while recording is required) ----

const unrecorded = ref<Unrecorded | null>(null);
const endOpen = ref(false);
const ending = ref(false);

async function loadUnrecorded() {
	if (!props.isAdmin) return;
	try {
		unrecorded.value = await $api.recordings.unrecorded();
	}
	catch {
		// An older server: nothing to offer.
		unrecorded.value = null;
	}
}

async function endUnrecorded() {
	ending.value = true;
	try {
		const ended = await $api.recordings.endUnrecorded();
		endOpen.value = false;
		snackbar.add({ type: 'success', text: ended === 1 ? '1 session ended' : `${ended} sessions ended` });
		await loadUnrecorded();
	}
	catch (e) {
		endOpen.value = false;
		snackbar.add({ type: 'error', text: `Couldn't end them: ${apiErrorMessage(e)}` });
	}
	finally {
		ending.value = false;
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
	const lines = settingsConfirmation(settingsChange(settings.value, mode.value, retention), retention);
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
		const saved = await $api.recordings.saveSettings(mode.value, retention, confirm);
		if (saved) settings.value = saved;
		reset();
		snackbar.add({ type: 'success', text: 'Recording setting saved' });
		if (settings.value?.mode === 'required') await loadUnrecorded();
		else unrecorded.value = null;
	}
	catch (e) {
		// The server wants the confirmation this page didn't think was needed: ask with its words.
		if (!confirm && apiErrorCode(e) === CONFIRMATION_REQUIRED) confirmLines.value = [apiErrorMessage(e)];
		else error.value = `Couldn't save: ${apiErrorMessage(e)}`;
	}
	finally {
		saving.value = false;
	}
}
</script>

<!--
	Recording of terminal sessions (GET/PUT /recordings/settings): every member sees the setting, administrators change
	it. Only on servers with the `session_recording` capability.
-->
<template>
	<AppCard
		v-if="sessionRecording && (settings || error)"
		title="Terminal recordings"
		description="Whether the output of terminal sessions in the browser is recorded, and for how long it is kept."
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
						:disabled="!isAdmin || saving"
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
				:help="`1 to ${settings.maxRetentionDays} days. Older recordings are deleted.`"
				:error="touched ? invalid : ''"
			>
				<OpInput
					:id="`${uid}-days`"
					v-model="days"
					type="number"
					min="1"
					:max="settings.maxRetentionDays"
					class="max-w-[160px]"
					:disabled="!isAdmin || saving"
					:invalid="touched && !!invalid"
					@blur="touched = true"
				/>
			</OpField>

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
					v-if="settings.maxSessionBytes"
					class="text-[13px] text-app-text-3"
				>
					At most {{ formatBytes(settings.maxSessionBytes) }} is stored for one session.
				</p>
			</div>

			<p class="rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text-2">
				Only terminal sessions in the browser are recorded. Remote desktop (RDP), VNC, drives, and connections through
				<code class="font-mono">procy connect</code>, <code class="font-mono">ssh</code> or a tunnel are not: Procy
				servers relay that traffic encrypted and don’t see its contents.
				What is typed is never recorded; what appears on screen is, so a recording can show secrets that were on screen.
			</p>

			<p class="text-[13px] text-app-text-3">
				<template v-if="!isAdmin">
					Only administrators can change it.
				</template>
				<template v-if="settings.updatedBy && settings.updatedAt">
					Changed by {{ settings.updatedBy }} {{ relativeTime(settings.updatedAt) }}.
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
					:disabled="!changed || saving"
				>
					{{ saving ? 'Saving…' : 'Save' }}
				</AppButton>
			</div>
		</form>
	</AppCard>
</template>

<script setup lang="ts">
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import { relativeTime } from '~/components/device/deviceHelpers';
import { apiErrorMessage } from '~/utils/apiError';
import { RECORDING_MODE_TEXT, RECORDING_MODES, settingsError, type RecordingSettings, type RecordingSettingsMode } from '~/utils/recordings';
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
	}
	catch (e) {
		error.value = `Couldn't load the recording setting: ${apiErrorMessage(e)}`;
	}
}, { immediate: true });

const invalid = computed(() => (settings.value ? settingsError(mode.value, days.value, settings.value.maxRetentionDays) : ''));
const changed = computed(() => !!settings.value
	&& (mode.value !== settings.value.mode || String(days.value).trim() !== String(settings.value.retentionDays)));
const usedShare = computed(() => {
	const s = settings.value;
	return s?.maxOrganizationBytes ? Math.min(100, (s.usedBytes / s.maxOrganizationBytes) * 100) : 0;
});

const save = async () => {
	touched.value = true;
	if (!props.isAdmin || !changed.value || invalid.value) return;
	saving.value = true;
	error.value = '';
	try {
		const saved = await $api.recordings.saveSettings(mode.value, Number(String(days.value).trim()));
		if (saved) settings.value = saved;
		reset();
		snackbar.add({ type: 'success', text: 'Recording setting saved' });
	}
	catch (e) {
		error.value = `Couldn't save: ${apiErrorMessage(e)}`;
	}
	finally {
		saving.value = false;
	}
};
</script>

<!--
	The device's settings: what each is, where it comes from (the device's own, a device profile, its rport.conf), and
	whether the device runs with them. Administrators change the device's own settings here.
-->
<template>
	<div class="flex flex-col gap-4">
		<AppCard
			v-if="!view"
			:title="t('Settings')"
		>
			<p
				:role="error ? 'alert' : undefined"
				:class="['text-[13px]', error ? 'text-app-danger' : 'text-app-text-3']"
			>
				{{ error ? t('Couldn’t load the device’s settings: {error}', { error }) : t('Loading…') }}
			</p>
		</AppCard>
		<template v-else>
			<AppCard
				:title="t('Settings')"
				:description="t('What applies on this device, and where it comes from')"
			>
				<template #actions>
					<AppButton
						v-if="isAdmin"
						variant="secondary"
						size="sm"
						@click="openEdit"
					>
						<Pencil
							class="h-3.5 w-3.5"
							aria-hidden="true"
						/>
						{{ t('Change for this device') }}
					</AppButton>
				</template>
				<div
					v-if="showState"
					role="status"
					:class="['mb-4 rounded-lg px-3 py-2.5 text-[13px]', stateTone(view.state) === 'warn' ? 'bg-app-warn-bg text-app-text' : 'bg-app-surface-2 text-app-text-2']"
				>
					<SettingsStateChip :state="view.state" />
					<p class="mt-1.5">
						{{ undelivered ? t('The device didn’t take the settings. Procy tries again within 5 minutes.') : stateText(view.state) }}
					</p>
					<p
						v-if="undelivered && view.message"
						class="mt-1 font-mono text-xs [overflow-wrap:anywhere]"
					>
						{{ view.message }}
					</p>
				</div>
				<dl class="flex flex-col divide-y divide-app-border-subtle">
					<div
						v-for="row in rows"
						:key="row.setting"
						class="grid grid-cols-1 gap-x-4 gap-y-0.5 py-3 first:pt-0 last:pb-0 sm:grid-cols-[12rem_minmax(0,1fr)_minmax(0,16rem)]"
					>
						<dt class="text-[13px] text-app-text-3">
							{{ row.name }}
						</dt>
						<dd class="min-w-0 text-[13px] text-app-text [overflow-wrap:anywhere]">
							{{ row.value || t('As its rport.conf sets it') }}
							<span
								v-if="row.detail"
								class="block text-xs text-app-text-3"
							>{{ row.detail }}</span>
							<span
								v-if="row.problem"
								class="mt-0.5 block text-xs text-app-warn"
							>{{ t('Not used, so its rport.conf applies. The device says:') }} <span class="font-mono">{{ row.problem }}</span></span>
						</dd>
						<dd class="min-w-0 truncate text-xs text-app-text-3 sm:text-right">
							<template v-if="row.source === 'device'">
								{{ t('Set for this device') }}
							</template>
							<AppRich
								v-else-if="row.profile"
								:text="t('Profile {name}')"
							>
								<template #name>
									<NuxtLink
										v-if="isAdmin"
										:to="{ path: '/device-profiles/edit', query: { id: row.profile.id } }"
										class="font-medium text-app-link hover:underline"
										:title="row.profile.name"
									>{{ row.profile.name }}</NuxtLink>
									<span
										v-else
										class="font-medium text-app-text-2"
									>{{ row.profile.name }}</span>
								</template>
							</AppRich>
							<template v-else>
								{{ t('Its rport.conf') }}
							</template>
						</dd>
					</div>
				</dl>
				<p
					v-if="error"
					role="alert"
					class="mt-3 text-[13px] text-app-danger"
				>
					{{ t('Couldn’t load the device’s settings: {error}', { error }) }}
				</p>
				<p class="mt-4 border-t border-app-border-subtle pt-3 text-xs text-app-text-3">
					{{ t('Settings for this device come first, then the device profiles in their order, then its rport.conf.') }}
					<NuxtLink
						v-if="isAdmin"
						to="/device-profiles"
						class="text-app-link hover:underline"
					>{{ t('Device profiles') }}</NuxtLink>
					<a
						v-else
						:href="docsPath(DEVICE_PROFILES_DOCS_URL)"
						target="_blank"
						rel="noopener"
						class="text-app-link hover:underline"
					>{{ t('Learn more') }}</a>
				</p>
			</AppCard>
		</template>

		<SettingsDialog
			v-model="editOpen"
			:title="t('Settings for this device only')"
			:submit-disabled="saving || hasProblems"
			wide
			@submit="save"
		>
			<p class="text-[13px] text-app-text-3">
				{{ t('Tick what should differ from the device profiles. The rest is left to them and to the device’s rport.conf.') }}
			</p>
			<SettingsFields
				v-model="form"
				:cards="view?.networkCards ?? []"
				:disabled="saving"
			/>
			<p
				v-if="saveError"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ saveError }}
			</p>
		</SettingsDialog>
	</div>
</template>

<script setup lang="ts">
import { Pencil } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import SettingsFields from '~/components/deviceProfiles/SettingsFields.vue';
import SettingsStateChip from '~/components/deviceProfiles/SettingsStateChip.vue';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import {
	DEVICE_PROFILES_DOCS_URL, formFromSettings, formProblems, profileErrorMessage, settingRows, settingsFromForm, stateText, stateTone,
	type DeviceSettingsView,
} from '~/utils/deviceProfiles';
import { docsPath } from '~/utils/docs';
import { t } from '~/utils/i18n';

const props = defineProps<{ clientId: string; connectionState?: string }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { isAdmin } = useIsAdmin();

const view = ref<DeviceSettingsView | null>(null);
const error = ref('');
const rows = computed(() => (view.value ? settingRows(view.value) : []));
/** A device that nothing is set for: that it is offline, too old or refuses says nothing the person needs. */
const showState = computed(() => !!view.value && (view.value.effective.length > 0 || view.value.state === 'pending'));

/** The device didn't answer, or answered an error: nothing says which setting. */
const undelivered = computed(() => view.value?.state === 'problem' && !view.value.problems.length);

// While the settings are being sent: ask again, a while.
const TRIES = 20;
let tries = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const pollWhilePending = () => {
	clearTimeout(timer);
	if (view.value?.state !== 'pending' || tries >= TRIES) return;
	tries++;
	timer = setTimeout(() => void load(), tries < 5 ? 1000 : 5000);
};

// Counts the requests: only the latest answer is shown.
let asked = 0;
async function load() {
	const mine = ++asked;
	try {
		const answer = await $api.deviceProfiles.deviceSettings(props.clientId);
		if (mine !== asked) return;
		view.value = answer;
		error.value = '';
	}
	catch (e) {
		if (mine !== asked) return;
		error.value = profileErrorMessage(e);
	}
	pollWhilePending();
}
watch(() => [props.clientId, props.connectionState], () => {
	tries = 0;
	void load();
}, { immediate: true });
onBeforeUnmount(() => {
	asked++;
	clearTimeout(timer);
});

const editOpen = ref(false);
const form = ref(formFromSettings({}));
const saving = ref(false);
const saveError = ref('');
const hasProblems = computed(() => Object.keys(formProblems(form.value)).length > 0);
const openEdit = () => {
	form.value = formFromSettings(view.value?.own ?? {});
	saveError.value = '';
	editOpen.value = true;
};
const save = async () => {
	if (saving.value || hasProblems.value) return;
	saving.value = true;
	saveError.value = '';
	try {
		const answer = await $api.deviceProfiles.saveDeviceSettings(props.clientId, settingsFromForm(form.value, view.value?.own));
		asked++;
		view.value = answer;
		error.value = '';
		tries = 0;
		pollWhilePending();
		editOpen.value = false;
		snackbar.add({ type: 'success', text: t('Settings saved') });
	}
	catch (e) {
		saveError.value = t('Couldn’t save the settings: {error}', { error: profileErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};
</script>

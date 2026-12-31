<!--
	Shared storage of the organization (GET/PUT /shared-storage), on Settings → Cloud storage: one place that devices
	copy into and people open as a drive with `procy mount shared`. Administrators turn it on, choose where it lives
	(Procy storage, which Procy's operators turn on, or one of the organization's key-based locations and a folder in
	it) and name it; then the folder rules, the open drives and recently deleted files. Hidden on servers without it.
-->
<template>
	<section
		v-if="settings"
		:aria-labelledby="`${uid}-title`"
		class="flex flex-col gap-4"
	>
		<div class="flex flex-wrap items-center gap-2">
			<h2
				:id="`${uid}-title`"
				class="text-[17px] font-semibold text-app-text"
			>
				<SectionToggle id="shared-storage">
					{{ t('Shared storage') }}
				</SectionToggle>
			</h2>
			<span class="shrink-0 rounded-full bg-app-sky-bg px-2 py-0.5 text-xs font-semibold text-app-sky">{{ t('Beta') }}</span>
		</div>
		<p class="-mt-2 max-w-3xl text-[13px] text-app-text-3">
			{{ t('One place for the whole organization: devices copy folders into it, and people open it as a drive on their own computer with procy mount shared. Files go directly between them and Google Cloud Storage.') }}
			<a
				:href="docsPath(SHARED_DOCS_URL)"
				target="_blank"
				rel="noopener"
				class="rounded font-medium text-app-link underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
			>{{ t('How shared storage works') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
		</p>

		<AppCard>
			<form
				class="flex flex-col gap-4"
				@submit.prevent="save(false)"
			>
				<div class="flex items-start justify-between gap-4">
					<div class="min-w-0">
						<p
							:id="`${uid}-on-label`"
							class="text-sm font-medium text-app-text"
						>
							{{ settings.enabled ? t('Shared storage is on') : t('Shared storage is off') }}
						</p>
						<p class="mt-0.5 text-[13px] text-app-text-3">
							{{ onOffNote }}
						</p>
					</div>
					<button
						v-if="isAdmin"
						type="button"
						role="switch"
						:aria-checked="form.enabled"
						:aria-labelledby="`${uid}-on-label`"
						:disabled="saving"
						:class="[
							'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50',
							form.enabled ? 'bg-app-sky' : 'bg-app-border-strong',
						]"
						@click="form.enabled = !form.enabled"
					>
						<span
							:class="['inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform', form.enabled ? 'translate-x-[22px]' : 'translate-x-0.5']"
							aria-hidden="true"
						/>
					</button>
				</div>

				<p
					v-if="settings.enabled && settings.problem"
					role="alert"
					class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger [overflow-wrap:anywhere]"
				>
					{{ t('Shared storage can’t be used now: {reason}', { reason: settings.problem }) }}
				</p>
				<template v-if="form.enabled || settings.enabled">
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-name`"
						>{{ t('Name') }}</label>
						<input
							:id="`${uid}-name`"
							v-model="form.name"
							:class="['st-ctl max-w-sm', { 'st-invalid': shown.name }]"
							type="text"
							maxlength="100"
							:readonly="!isAdmin"
							:aria-invalid="!!shown.name || undefined"
						>
						<span
							:class="shown.name ? 'st-error' : 'st-help'"
						>{{ shown.name || t('What people see as the drive’s name.') }}</span>
					</div>

					<fieldset class="flex flex-col gap-2">
						<legend class="st-label mb-1">
							{{ t('Where it lives') }}
						</legend>
						<label
							v-if="procyOffered"
							:class="[
								'flex items-start gap-3 rounded-[10px] border px-3 py-2.5',
								form.place === 'procy' ? 'border-app-sky bg-app-sky-bg/40' : 'border-app-border-strong',
								isAdmin && procyAllowed ? 'cursor-pointer' : 'cursor-default',
							]"
						>
							<input
								v-model="form.place"
								type="radio"
								:name="`${uid}-place`"
								value="procy"
								:disabled="!isAdmin || (!procyAllowed && form.place !== 'procy')"
								class="mt-0.5 h-4 w-4 shrink-0 accent-app-sky"
							>
							<span class="min-w-0">
								<span class="block text-sm font-medium text-app-text">{{ t('Procy storage') }}</span>
								<span class="block text-[13px] text-app-text-3">{{ t('For organizations without their own Google Cloud account: a folder in Procy’s bucket, with a size limit. Procy’s operators can read these files.') }}</span>
							</span>
						</label>
						<FeatureGate
							v-if="procyOffered"
							feature="procy_storage"
							:is-admin="isAdmin"
							:what="t('Procy storage costs Procy’s operators per organization, so they turn it on.')"
						/>
						<label
							:class="[
								'flex items-start gap-3 rounded-[10px] border px-3 py-2.5',
								form.place === 'location' ? 'border-app-sky bg-app-sky-bg/40' : 'border-app-border-strong',
								isAdmin ? 'cursor-pointer' : 'cursor-default',
							]"
						>
							<input
								v-model="form.place"
								type="radio"
								:name="`${uid}-place`"
								value="location"
								:disabled="!isAdmin"
								class="mt-0.5 h-4 w-4 shrink-0 accent-app-sky"
							>
							<span class="min-w-0">
								<span class="block text-sm font-medium text-app-text">{{ t('Your own bucket') }}</span>
								<span class="block text-[13px] text-app-text-3">{{ t('One of your storage locations that uses a service account key. You pay Google and keep control.') }}</span>
							</span>
						</label>
					</fieldset>

					<div
						v-if="form.place === 'location'"
						class="st-grid2"
					>
						<div class="st-field">
							<label
								class="st-label"
								:for="`${uid}-location`"
							>{{ t('Storage location') }}</label>
							<select
								:id="`${uid}-location`"
								v-model="form.locationId"
								:class="['st-ctl', { 'st-invalid': shown.location }]"
								:disabled="!isAdmin"
								:aria-invalid="!!shown.location || undefined"
							>
								<option
									value=""
									disabled
								>
									{{ t('Choose…') }}
								</option>
								<option
									v-for="option in ownLocations"
									:key="option.id"
									:value="option.id"
								>
									{{ option.name }}
								</option>
							</select>
							<span
								:class="shown.location ? 'st-error' : 'st-help'"
							>{{ shown.location || (ownLocations.length ? t('Locations with the device’s own access can’t be used: people’s computers don’t have it.') : t('Add a location with a service account key first.')) }}</span>
						</div>
						<div class="st-field">
							<label
								class="st-label"
								:for="`${uid}-folder`"
							>{{ t('Folder in the location') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
							<input
								:id="`${uid}-folder`"
								v-model="form.folder"
								:class="['st-ctl font-mono', { 'st-invalid': shown.folder }]"
								type="text"
								placeholder="shared/"
								autocomplete="off"
								autocapitalize="none"
								spellcheck="false"
								:readonly="!isAdmin"
								:aria-invalid="!!shown.folder || undefined"
							>
							<span
								v-if="shown.folder"
								class="st-error"
							>{{ shown.folder }}</span>
						</div>
					</div>

					<div
						v-if="settings.place === 'procy' && settings.procy && usage"
						class="flex flex-col gap-1.5"
					>
						<div class="flex items-baseline justify-between gap-3 text-[13px]">
							<span class="font-medium text-app-text">{{ t('Procy storage used') }}</span>
							<span class="tabular-nums text-app-text-2">{{ usage.text }}</span>
						</div>
						<div
							class="h-1.5 w-full overflow-hidden rounded-full bg-app-muted"
							role="progressbar"
							:aria-label="t('Procy storage used')"
							:aria-valuenow="usage.share"
							aria-valuemin="0"
							aria-valuemax="100"
						>
							<span
								:class="['block h-full', usage.tone === 'danger' ? 'bg-app-danger' : usage.tone === 'warn' ? 'bg-app-warn' : 'bg-app-sky']"
								:style="{ width: `${usage.share}%` }"
							/>
						</div>
						<p
							v-if="usage.full"
							role="alert"
							class="text-[13px] text-app-danger"
						>
							{{ usage.full }}
						</p>
						<p class="text-[13px] text-app-text-3">
							{{ t('The limit is soft: files go straight to Google, so new writes stop within minutes after the organization is over it. Deleting files always works and frees space.') }}
						</p>
					</div>
				</template>
				<p
					v-if="settings.procy?.delete_after && usageDeletion"
					role="status"
					class="rounded-[10px] bg-app-warn-row px-3 py-2.5 text-[13px] text-app-text-2"
				>
					{{ usageDeletion }}
				</p>

				<p
					v-if="error"
					role="alert"
					class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger [overflow-wrap:anywhere]"
				>
					{{ error }}
				</p>
				<div
					v-if="isAdmin && changed"
					class="flex justify-end gap-2"
				>
					<AppButton
						variant="secondary"
						:disabled="saving"
						@click="reset"
					>
						{{ t('Cancel') }}
					</AppButton>
					<AppButton
						type="submit"
						variant="sky"
						:disabled="saving"
					>
						{{ saving ? t('Saving…') : t('Save') }}
					</AppButton>
				</div>
				<p
					v-if="!isAdmin"
					class="text-[13px] text-app-text-3"
				>
					{{ t('Only administrators can change shared storage.') }}
				</p>
			</form>
		</AppCard>

		<template v-if="settings.enabled">
			<SharedStorageRules
				v-if="isAdmin"
				:name="settings.name"
			/>
			<SharedStorageSessions :is-admin="isAdmin" />
			<SharedStorageDeleted v-if="isAdmin" />
		</template>

		<Modal
			:model-value="!!impact"
			:title="t('Move shared storage?')"
			:ok-text="saving ? t('Saving…') : t('Move it')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="saving"
			@update:model-value="(open: boolean) => { if (!open) impact = null }"
			@ok="save(true, true)"
		>
			<ul class="flex list-disc flex-col gap-2 pl-5 text-sm text-app-text-2">
				<li
					v-for="line in impact ? placeChangeLines(impact) : []"
					:key="line"
				>
					{{ line }}
				</li>
			</ul>
		</Modal>
		<Modal
			v-model="offOpen"
			:title="t('Turn off shared storage?')"
			:ok-text="t('Turn off')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="saving"
			@ok="save(false, true)"
		>
			<p class="text-sm text-app-text-2">
				{{ t('Drives and copies lose access to it. Its files in Procy storage are deleted after 30 days, unless you turn it on again before then.') }}
			</p>
		</Modal>
	</section>
	<p
		v-else-if="loadError"
		role="alert"
		class="text-[13px] text-app-danger [overflow-wrap:anywhere]"
	>
		{{ t('Couldn’t load shared storage: {reason}', { reason: loadError }) }}
	</p>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import FeatureGate from '~/components/features/FeatureGate.vue';
import Modal from '~/components/Modal.vue';
import SharedStorageDeleted from '~/components/storage/SharedStorageDeleted.vue';
import SharedStorageRules from '~/components/storage/SharedStorageRules.vue';
import SharedStorageSessions from '~/components/storage/SharedStorageSessions.vue';
import type { PlaceChangeImpact, SharedStorageSettings, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import { docsPath } from '~/utils/docs';
import { featureErrorKey, gateView } from '~/utils/features';
import { t } from '~/utils/i18n';
import {
	SHARED_DOCS_URL, accessText, emptySharedForm, keyLocations, placeChangeImpactOf, placeChangeLines, placeChanged, procyUsageView, sharedFormOf,
	sharedInput, sharedProblems, type SharedForm,
} from '~/utils/sharedStorage';

const props = defineProps<{
	isAdmin: boolean;
	/** The organization's storage locations. */
	locations: StorageLocation[];
}>();
const emit = defineEmits<{ (e: 'changed', settings: SharedStorageSettings | null): void }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const uid = useId();
const { stateOf, load: loadFeatures } = useFeatures();
// Copies and device drives read the same settings: kept in step.
const shared = useSharedStorage();

const settings = ref<SharedStorageSettings | null>(null);
const form = reactive<SharedForm>(emptySharedForm(false));
const submitted = ref(false);
const saving = ref(false);
const error = ref('');
const impact = ref<PlaceChangeImpact | null>(null);
const loadError = ref('');

/** Procy storage is offered where the server lists it among the operator-enabled features. */
/** Procy storage is offered where the server has a bucket for it (procy_offered), or where it is in use. */
const procyOffered = computed(() => settings.value?.procy_offered === true || settings.value?.place === 'procy');
const procyAllowed = computed(() => gateView(stateOf('procy_storage')).kind === 'on');
const ownLocations = computed(() => keyLocations(props.locations));
// The heading says what is saved; until the switch is saved, the note says what saving does.
const onOffNote = computed(() => {
	const s = settings.value;
	if (!s) return '';
	if (form.enabled && !s.enabled) return t('Save to turn it on.');
	if (!form.enabled && s.enabled) return t('Save to turn it off.');
	return s.enabled ? t('Your access: {access}.', { access: accessText(s.my_access) }) : t('Nobody can use it until an administrator turns it on.');
});
const usage = computed(() => (settings.value?.procy ? procyUsageView(settings.value.procy) : null));
const usageDeletion = computed(() => usage.value?.deletion ?? null);

const reset = () => {
	const s = settings.value;
	const fallback = emptySharedForm(procyOffered.value && procyAllowed.value);
	Object.assign(form, s && (s.enabled || s.name) ? sharedFormOf(s, fallback.place) : fallback);
	submitted.value = false;
	error.value = '';
};

const load = async () => {
	try {
		settings.value = await $api.sharedStorage.settings({ retry: false });
		reset();
	}
	catch (e) {
		// A server without shared storage: nothing is shown.
		if (httpStatusOf(e) !== 404) loadError.value = apiErrorMessage(e);
		settings.value = null;
	}
	shared.settings.value = settings.value;
	emit('changed', settings.value);
};
onMounted(load);

const problems = computed(() => sharedProblems(form, props.locations));
const shown = computed(() => (submitted.value ? problems.value : {}));
const changed = computed(() => {
	const s = settings.value;
	if (!s) return false;
	const now = sharedInput(form);
	return now.enabled !== s.enabled || (now.enabled && (now.name !== s.name || placeChanged({ ...s, enabled: true }, form)));
});

/** Turning off shared storage that lives in Procy storage deletes its files after 30 days: asked first. */
const offOpen = ref(false);

const save = async (confirm: boolean, offConfirmed = false) => {
	submitted.value = true;
	error.value = '';
	if (Object.keys(problems.value).length || !settings.value) return;
	if (!offConfirmed && settings.value.enabled && !form.enabled && settings.value.place === 'procy') {
		offOpen.value = true;
		return;
	}
	offOpen.value = false;
	// Moving it is asked about first, with what it affects; the server counts and insists.
	saving.value = true;
	try {
		await $api.sharedStorage.save(sharedInput(form, confirm));
		impact.value = null;
		// Read again: the answer of GET has what the page shows (usage, procy_offered, problem).
		settings.value = await $api.sharedStorage.settings({ retry: false });
		reset();
		snackbar.add({ type: 'success', text: t('Shared storage saved') });
		shared.settings.value = settings.value;
		emit('changed', settings.value);
	}
	catch (e) {
		const asked = placeChangeImpactOf(e);
		if (asked && !confirm) impact.value = asked;
		else {
			impact.value = null;
			if (featureErrorKey(e) !== null) {
				error.value = t('Procy’s operators haven’t turned on Procy storage for your organization. Ask for it, or choose your own bucket.');
				void loadFeatures(true);
			}
			else error.value = t('Couldn’t save: {error}', { error: apiErrorMessage(e) });
		}
	}
	finally {
		saving.value = false;
	}
};
</script>

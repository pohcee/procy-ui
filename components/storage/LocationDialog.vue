<template>
	<!--
		Adds or edits a storage location: a Google Cloud Storage bucket, a folder in it, and how devices reach it. The key
		lives only in this form and is emptied when it closes; once saved it is never shown again. After saving a location
		with a key, its access is checked here.
	-->
	<SettingsDialog
		:model-value="modelValue"
		:title="checked ? t('Location saved') : existing ? t('Edit storage location') : t('Add storage location')"
		:submit-text="saving ? t('Saving…') : existing ? t('Save') : t('Add')"
		:submit-disabled="saving"
		wide
		@update:model-value="$emit('update:modelValue', $event)"
		@submit="save"
		@close="reset"
	>
		<template v-if="checked">
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('{name} is saved. Procy checked the access to {path}:')">
					<template #name>
						<strong class="font-semibold text-app-text">{{ checked.location.name }}</strong>
					</template>
					<template #path>
						<span class="font-mono text-app-text [overflow-wrap:anywhere]">{{ bucketPath(checked.location) }}</span>
					</template>
				</AppRich>
			</p>
			<p
				v-if="checked.state === 'checking'"
				role="status"
				class="text-[13px] text-app-text-3"
			>
				{{ t('Checking access…') }}
			</p>
			<p
				v-else-if="checked.state === 'failed'"
				role="alert"
				class="text-[13px] text-app-danger"
			>
				{{ checked.error }}
			</p>
			<CheckResult
				v-else-if="checked.result"
				:check="checked.result"
			/>
		</template>
		<template v-else>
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
					:placeholder="t('Archive')"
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

			<div class="st-grid2">
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-bucket`"
					>{{ t('Bucket') }}</label>
					<input
						:id="`${uid}-bucket`"
						v-model="form.bucket"
						:class="['st-ctl font-mono', { 'st-invalid': shown.bucket }]"
						type="text"
						placeholder="example-archive"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-invalid="!!shown.bucket || undefined"
						:aria-describedby="`${uid}-bucket-help`"
					>
					<span
						:id="`${uid}-bucket-help`"
						:class="shown.bucket ? 'st-error' : 'st-help'"
					>{{ shown.bucket || t('Its name in Google Cloud Storage. Procy doesn’t create buckets.') }}</span>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-prefix`"
					>{{ t('Folder in the bucket') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<input
						:id="`${uid}-prefix`"
						v-model="form.prefix"
						:class="['st-ctl font-mono', { 'st-invalid': shown.prefix }]"
						type="text"
						placeholder="procy/"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-invalid="!!shown.prefix || undefined"
						:aria-describedby="`${uid}-prefix-help`"
					>
					<span
						:id="`${uid}-prefix-help`"
						:class="shown.prefix ? 'st-error' : 'st-help'"
					>{{ shown.prefix || t('Devices only see this folder. Empty for the whole bucket.') }}</span>
				</div>
			</div>

			<fieldset>
				<legend class="st-label mb-1.5">
					{{ t('Access') }}
				</legend>
				<div class="grid gap-2 sm:grid-cols-2">
					<label
						v-for="option in accessOptions"
						:key="option.value"
						:class="[
							'flex cursor-pointer gap-3 rounded-[10px] border p-3 text-sm transition-colors',
							form.access === option.value ? 'border-app-sky bg-app-sky-bg/40' : 'border-app-border-strong hover:bg-app-hover',
						]"
					>
						<input
							v-model="form.access"
							type="radio"
							:name="`${uid}-access`"
							:value="option.value"
							class="mt-0.5 h-4 w-4 shrink-0 accent-app-sky"
						>
						<span class="min-w-0">
							<span class="block font-medium text-app-text">{{ option.label }}</span>
							<span class="mt-0.5 block text-[13px] text-app-text-3">{{ option.help }}</span>
						</span>
					</label>
				</div>
			</fieldset>

			<div
				v-if="form.access === 'key'"
				class="st-field"
			>
				<div class="flex flex-wrap items-end justify-between gap-2">
					<label
						class="st-label"
						:for="`${uid}-key`"
					>{{ storedKey ? t('New service account key') : t('Service account key') }}</label>
					<AppButton
						variant="secondary"
						size="sm"
						@click="fileInput?.click()"
					>
						<FileUp
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Choose file') }}
					</AppButton>
					<input
						ref="fileInput"
						type="file"
						accept=".json,application/json"
						class="hidden"
						:aria-label="t('Key file')"
						tabindex="-1"
						@change="readKeyFile"
					>
				</div>
				<textarea
					:id="`${uid}-key`"
					v-model="form.key"
					rows="5"
					:class="['st-ctl', { 'st-invalid': shown.key }]"
					placeholder="{ &quot;type&quot;: &quot;service_account&quot;, … }"
					autocomplete="off"
					autocapitalize="none"
					autocorrect="off"
					spellcheck="false"
					:aria-invalid="!!shown.key || undefined"
					:aria-describedby="`${uid}-key-help`"
				/>
				<span
					:id="`${uid}-key-help`"
					:class="shown.key ? 'st-error' : 'st-help'"
				>
					<template v-if="shown.key">{{ shown.key }}</template>
					<template v-else-if="keyAccount">{{ t('Key of {account}.', { account: keyAccount }) }} {{ t('Stored encrypted in the vault and never shown again.') }}</template>
					<template v-else-if="storedKey">{{ t('The key of {account} is saved. Leave empty to keep it; a saved key is never shown.', { account: storedKey }) }}</template>
					<template v-else>{{ t('A JSON key of a service account that may use this bucket (role Storage Object User). Stored encrypted in the vault and never shown again; devices only get 1-hour access limited to this bucket and folder.') }}</template>
				</span>
			</div>
		</template>

		<template
			v-if="checked"
			#footer
		>
			<div class="flex-1" />
			<AppButton @click="close">
				{{ t('Done') }}
			</AppButton>
		</template>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { CircleAlert, FileUp } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import CheckResult from '~/components/storage/CheckResult.vue';
import type { StorageCheck, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { t } from '~/utils/i18n';
import { bucketPath, emptyLocationForm, locationFormOf, locationInput, locationProblems, parseKey, type LocationForm } from '~/utils/storage';

const props = defineProps<{ modelValue: boolean; existing?: StorageLocation | null }>();
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'saved', location: StorageLocation): void;
}>();

const { $api } = useNuxtApp();
const uid = useId();

const form = reactive<LocationForm>(emptyLocationForm());
const submitted = ref(false);
const saving = ref(false);
const error = ref('');
const checked = ref<{ location: StorageLocation; state: 'checking' | 'done' | 'failed'; result?: StorageCheck; error?: string } | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

const reset = () => {
	Object.assign(form, props.existing ? locationFormOf(props.existing) : emptyLocationForm());
	submitted.value = false;
	saving.value = false;
	error.value = '';
	checked.value = null;
};
// Each opening starts clean, and a closing (however it happens) forgets a pasted key.
watch(() => props.modelValue, (open) => {
	if (open) reset();
	else form.key = '';
}, { immediate: true });

const close = () => {
	emit('update:modelValue', false);
	reset();
};

/** The location has a key already: editing may keep it. */
const storedKey = computed(() => (props.existing?.access === 'key' ? props.existing.key_email || t('the service account') : ''));
const problems = computed(() => locationProblems(form, !!storedKey.value));
// Mistakes are shown once the form was sent, and a key's at once.
const shown = computed(() => (submitted.value ? problems.value : { key: form.key.trim() ? problems.value.key : undefined }));
const keyAccount = computed(() => {
	if (!form.key.trim()) return '';
	const key = parseKey(form.key);
	return 'email' in key ? key.email : '';
});

const accessOptions = computed(() => [
	{ value: 'key' as const, label: t('Service account key'), help: t('Stored in Procy’s vault. Devices get short-lived access to this bucket only.') },
	{ value: 'device' as const, label: t('The device’s own access'), help: t('Each device uses its own Google credentials. Procy stores nothing secret.') },
]);

const readKeyFile = async (event: Event) => {
	const input = event.target as HTMLInputElement;
	const file = input.files?.[0];
	input.value = '';
	if (!file) return;
	form.key = file.size > 16 * 1024 ? '' : await file.text();
	if (!form.key) error.value = t('This file is too large for a key.');
};

const runCheck = async (location: StorageLocation) => {
	checked.value = { location, state: 'checking' };
	try {
		checked.value = { location, state: 'done', result: await $api.storage.checkLocation(location.id) };
	}
	catch (e) {
		checked.value = { location, state: 'failed', error: t('Couldn’t check the access: {reason}', { reason: apiErrorMessage(e) }) };
	}
};

const save = async () => {
	submitted.value = true;
	error.value = '';
	if (Object.keys(problems.value).length) return;
	saving.value = true;
	try {
		const input = locationInput(form);
		const location = props.existing ? await $api.storage.updateLocation(props.existing.id, input) : await $api.storage.createLocation(input);
		form.key = '';
		emit('saved', location);
		// A new key, or a new bucket or folder for the stored one: show at once whether it works.
		if (location.access === 'key' && (input.key || !props.existing || props.existing.bucket !== location.bucket || props.existing.prefix !== location.prefix)) {
			void runCheck(location);
		}
		else close();
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		saving.value = false;
	}
};
</script>

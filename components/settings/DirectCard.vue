<template>
	<!--
		Direct connections of the organization (GET/PUT /organization/direct, administrators): how people's connections
		with procy go unless they choose, and the web application whose pages may connect to devices.
	-->
	<AppCard
		:title="t('Direct connections')"
		:description="t('Data that goes straight between the two ends instead of through the Procy server. Each tunnel has its own setting.')"
	>
		<p
			v-if="!setting"
			:role="loadError ? 'alert' : 'status'"
			:class="loadError ? 'rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger' : 'text-sm text-app-text-3'"
		>
			{{ loadError || t('Loading…') }}
		</p>
		<form
			v-else
			class="flex flex-col gap-6"
			novalidate
			@submit.prevent="save"
		>
			<section class="flex flex-col gap-2">
				<h4 class="text-sm font-semibold text-app-text">
					{{ t('People’s connections') }}
				</h4>
				<p class="text-[13px] text-app-text-3">
					{{ t('How ssh, scp, rsync, rdp and forward of the procy program go, unless a command says otherwise.') }}
				</p>
				<PathField
					v-model="path"
					:label="t('People’s connections')"
					:disabled="saving"
				/>
			</section>

			<section
				v-if="setting.applications.length"
				class="flex flex-col gap-2 border-t border-app-border-subtle pt-5"
			>
				<h4 class="text-sm font-semibold text-app-text">
					{{ t('Approved applications') }}
				</h4>
				<p class="text-[13px] text-app-text-3">
					{{ t('They set up their tunnels from web pages themselves. An application changes only its own tunnels.') }}
				</p>
				<ul
					v-list-scroll
					class="divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
				>
					<li
						v-for="a in setting.applications"
						:key="a.id"
						class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[13px]"
					>
						<div class="min-w-0 flex-1 basis-48">
							<p class="truncate font-medium text-app-text">
								{{ a.name }}
								<span
									v-if="!a.enabled"
									class="font-normal text-app-warn"
								>{{ t('(turned off)') }}</span>
							</p>
							<p
								class="truncate text-app-text-3"
								:title="applicationText(a)"
							>
								{{ applicationText(a) }}
							</p>
						</div>
						<AppButton
							size="sm"
							variant="secondary"
							:disabled="saving"
							:aria-label="a.enabled ? t('Turn off {name}', { name: a.name }) : t('Turn on {name}', { name: a.name })"
							@click="changeApplication(() => $api.direct.turnApplication(a.id, !a.enabled))"
						>
							{{ a.enabled ? t('Turn off') : t('Turn on') }}
						</AppButton>
						<AppButton
							size="sm"
							variant="ghost"
							:disabled="saving"
							:aria-label="t('Remove {name}', { name: a.name })"
							@click="removing = a"
						>
							{{ t('Remove') }}
						</AppButton>
					</li>
				</ul>
			</section>

			<section class="flex flex-col gap-4 border-t border-app-border-subtle pt-5">
				<div class="flex flex-col gap-1">
					<h4 class="text-sm font-semibold text-app-text">
						{{ t('Your web application') }}
					</h4>
					<p class="text-[13px] text-app-text-3">
						{{ t('Only needed for tunnels from web pages. Your application signs a short-lived token for each person, and Procy checks it with the public key here.') }}
						<a
							:href="DIRECT_DOCS_URL"
							target="_blank"
							rel="noopener"
							class="font-medium text-app-link underline underline-offset-2"
						>{{ t('How to use it in your application') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
					</p>
				</div>

				<div class="flex flex-col gap-2">
					<h5 class="text-[13px] font-medium text-app-text">
						{{ t('Public keys') }}
					</h5>
					<ul
						v-if="keys.length"
						v-list-scroll
						class="divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
					>
						<li
							v-for="k in keys"
							:key="k.id"
							class="flex items-center gap-3 px-3 py-2 text-[13px]"
						>
							<span class="min-w-0 flex-1 truncate font-medium text-app-text">{{ k.id }}</span>
							<span
								class="min-w-0 flex-1 truncate font-mono text-app-text-3"
								:title="k.key"
							>{{ k.key }}</span>
							<AppButton
								size="sm"
								variant="ghost"
								:disabled="saving"
								:aria-label="t('Remove {name}', { name: k.id })"
								@click="keys = keys.filter(x => x !== k)"
							>
								{{ t('Remove') }}
							</AppButton>
						</li>
					</ul>
					<div class="grid grid-cols-1 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
						<OpField
							:label="t('Name of the key')"
							:for-id="`${uid}-keyId`"
							:error="keyErrors.id"
						>
							<OpInput
								:id="`${uid}-keyId`"
								v-model="newKey.id"
								mono
								placeholder="2027-01"
								autocapitalize="none"
								spellcheck="false"
								:invalid="!!keyErrors.id"
								@keydown.enter.prevent="addKey"
							/>
						</OpField>
						<OpField
							:label="t('Public key (Ed25519)')"
							:for-id="`${uid}-keyText`"
							:error="keyErrors.key"
						>
							<textarea
								:id="`${uid}-keyText`"
								v-model="newKey.key"
								rows="1"
								placeholder="-----BEGIN PUBLIC KEY-----"
								autocomplete="off"
								autocapitalize="none"
								spellcheck="false"
								:aria-invalid="!!keyErrors.key || undefined"
								:class="textareaClass(!!keyErrors.key)"
							/>
						</OpField>
						<AppButton
							variant="secondary"
							class="sm:mt-[26px]"
							:disabled="saving"
							@click="addKey"
						>
							{{ t('Add') }}
						</AppButton>
					</div>
				</div>

				<OpField
					:label="t('Addresses of the pages')"
					:for-id="`${uid}-origins`"
					:help="t('One per line. Only pages at these addresses may connect.')"
					:error="originError"
				>
					<textarea
						:id="`${uid}-origins`"
						v-model="origins"
						rows="2"
						placeholder="https://app.example.com"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:disabled="saving"
						:aria-invalid="!!originError || undefined"
						:class="textareaClass(!!originError)"
					/>
				</OpField>

				<dl
					v-if="offerUrl"
					class="grid grid-cols-1 gap-x-6 gap-y-2 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]"
				>
					<dt class="text-app-text-3">
						{{ t('Address for the application') }}
					</dt>
					<dd class="font-mono text-app-text [overflow-wrap:anywhere]">
						{{ offerUrl }}
					</dd>
					<template v-if="setting.stunServers.length">
						<dt class="text-app-text-3">
							{{ t('STUN servers') }}
						</dt>
						<dd class="font-mono text-app-text [overflow-wrap:anywhere]">
							{{ setting.stunServers.join(', ') }}
						</dd>
					</template>
				</dl>
			</section>

			<p
				v-if="setting.updatedBy && setting.updatedAt"
				class="text-[13px] text-app-text-3"
			>
				{{ t('Changed by {person} {when}.', { person: setting.updatedBy, when: relativeTime(setting.updatedAt) }) }}
			</p>
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
			<div class="flex justify-end gap-2">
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
					:disabled="!changed || saving"
				>
					{{ saving ? t('Saving…') : t('Save') }}
				</AppButton>
			</div>
		</form>
		<Modal
			:model-value="!!removing"
			:title="t('Remove this application?')"
			:ok-text="t('Remove')"
			:cancel-text="t('Cancel')"
			show-cancel
			:ok-disabled="saving"
			@update:model-value="removing = null"
			@ok="removeApplication"
		>
			<p class="text-sm text-app-text-2">
				{{ t('{name} loses its access, and the tunnels that it set up are deleted. Its open connections end.', { name: removing?.name ?? '' }) }}
			</p>
		</Modal>
	</AppCard>
</template>

<script setup lang="ts">
import { relativeTime } from '~/components/device/deviceHelpers';
import PathField from '~/components/direct/PathField.vue';
import Modal from '~/components/Modal.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import { apiBaseUrl } from '~/utils/apiBase';
import { DIRECT_DOCS_URL, originOf, pathLabel, publicKeyOf, type DirectApplication, type DirectKey, type OrgDirect, type Path } from '~/utils/direct';
import { t } from '~/utils/i18n';

const { $api } = useNuxtApp();
const config = useRuntimeConfig();
const snackbar = useSnackbar();
const uid = useId();

const setting = ref<OrgDirect | null>(null);
const loadError = ref('');
const path = ref<Path>('relay');
const keys = ref<DirectKey[]>([]);
const origins = ref('');
const newKey = reactive({ id: '', key: '' });
const keyErrors = reactive({ id: '', key: '' });
const originError = ref('');
const saving = ref(false);
const error = ref('');

const applicationText = (a: DirectApplication): string => [
	...a.origins, ...a.targets, pathLabel(a.path), ...(a.approvedBy && a.approvedAt ? [t('approved by {person} {when}', { person: a.approvedBy, when: relativeTime(a.approvedAt) })] : []),
].join(' · ');
const removing = ref<DirectApplication | null>(null);
/** What was typed in the form stays: only the applications change. */
const changeApplication = async (change: () => Promise<OrgDirect>) => {
	if (saving.value || !setting.value) return;
	saving.value = true;
	error.value = '';
	try {
		const { applications, updatedAt, updatedBy } = await change();
		setting.value = { ...setting.value, applications, updatedAt, updatedBy };
	}
	catch (e) {
		error.value = t('Couldn’t change the application: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};
const removeApplication = async () => {
	const id = removing.value?.id;
	if (id) await changeApplication(() => $api.direct.removeApplication(id));
	removing.value = null;
};

const reset = () => {
	const s = setting.value;
	path.value = s?.procyPath ?? 'relay';
	keys.value = [...(s?.keys ?? [])];
	origins.value = s?.origins.join('\n') ?? '';
	Object.assign(newKey, { id: '', key: '' });
	Object.assign(keyErrors, { id: '', key: '' });
	originError.value = error.value = '';
};
onMounted(async () => {
	try {
		setting.value = await $api.direct.organization();
		reset();
	}
	catch (e) {
		loadError.value = t('Couldn’t load the setting: {error}', { error: apiErrorMessage(e) });
	}
});

const originList = computed(() => origins.value.split(/[\s,]+/).filter(Boolean));
const pending = computed(() => !!(newKey.id.trim() || newKey.key.trim()));
const changed = computed(() => !!setting.value && (
	pending.value || path.value !== setting.value.procyPath
	|| JSON.stringify(keys.value) !== JSON.stringify(setting.value.keys) || originList.value.join('\n') !== setting.value.origins.join('\n')));
const offerUrl = computed(() => {
	try {
		return setting.value?.path ? new URL(setting.value.path, apiBaseUrl(config.public.apiUrl)).href : '';
	}
	catch {
		return '';
	}
});

const textareaClass = (invalid: boolean) => [
	'w-full min-w-0 rounded-[10px] border bg-app-surface-2 px-3 py-2.5 font-mono text-[13px] text-app-text placeholder:text-app-text-4',
	'focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25',
	invalid ? 'border-app-danger' : 'border-app-border-strong',
];

/** Takes the new key into the list; whether that worked. */
const addKey = (): boolean => {
	const id = newKey.id.trim();
	const key = publicKeyOf(newKey.key);
	keyErrors.id = !id ? t('Give the key a name.') : keys.value.some(k => k.id === id) ? t('There is a key with this name already.') : '';
	keyErrors.key = key ? '' : /PRIVATE KEY/.test(newKey.key) ? t('This is the private key. It stays in your application; paste the public one.') : t('This is not a public Ed25519 key.');
	if (keyErrors.id || keyErrors.key) return false;
	keys.value = [...keys.value, { id, key }];
	Object.assign(newKey, { id: '', key: '' });
	return true;
};

const save = async () => {
	if (saving.value) return;
	// A key that was typed but not added is meant to be saved too.
	if (pending.value && !addKey()) return;
	const wrong = originList.value.find(o => !originOf(o));
	originError.value = wrong ? t('{address} isn’t the address of a page.', { address: wrong }) : '';
	if (wrong) return;
	saving.value = true;
	error.value = '';
	try {
		setting.value = await $api.direct.setOrganization({ keys: keys.value, origins: [...new Set(originList.value.map(originOf))], procyPath: path.value });
		reset();
		snackbar.add({ type: 'success', text: t('Setting saved') });
	}
	catch (e) {
		error.value = t('Couldn’t save the setting: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};
</script>

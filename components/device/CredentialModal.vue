<template>
	<!-- Adds or edits a saved sign-in of a device. The secret fields live only in this form and are emptied when it closes. -->
	<SettingsDialog
		v-model="isOpen"
		:title="title"
		:submit-text="isSaving ? t('Saving…') : existing ? t('Save') : t('Add')"
		:submit-disabled="isSaving"
		wide
		@submit="save"
	>
		<div
			v-if="error"
			ref="errorEl"
			class="flex items-start gap-2.5 rounded-[10px] border border-app-border bg-app-danger-bg p-3 text-[13px] text-app-danger"
			role="alert"
		>
			<CircleAlert
				class="mt-px h-4 w-4 shrink-0"
				aria-hidden="true"
			/>
			<span>{{ error }}</span>
		</div>

		<fieldset v-if="!existing && !typeFixed">
			<legend class="st-label mb-1.5">
				{{ t('Type') }}
			</legend>
			<div class="flex flex-wrap gap-x-5">
				<label
					v-for="type in types"
					:key="type.value"
					class="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-app-text"
				>
					<input
						v-model="form.type"
						type="radio"
						name="credential-type"
						:value="type.value"
						class="h-4 w-4 shrink-0 accent-app-accent"
					>
					{{ type.label }}
				</label>
			</div>
		</fieldset>

		<div
			v-if="form.type === 'smb'"
			class="st-field"
		>
			<label
				class="st-label"
				:for="`${uid}-address`"
			>{{ t('Address') }}</label>
			<input
				:id="`${uid}-address`"
				v-model="form.address"
				:class="['st-ctl font-mono', { 'st-invalid': problems.address }]"
				type="text"
				placeholder="\\nas\projects"
				autocomplete="off"
				autocapitalize="none"
				spellcheck="false"
				:aria-invalid="!!problems.address || undefined"
				:aria-describedby="`${uid}-address-help`"
			>
			<span
				:id="`${uid}-address-help`"
				:class="problems.address ? 'st-error' : 'st-help'"
			>{{ problems.address || t('As the device reaches it. For a folder that this device shares itself, \\\\localhost\\name.') }}</span>
		</div>

		<div class="st-grid2">
			<div class="st-field">
				<label
					class="st-label"
					:for="`${uid}-username`"
				>{{ t('Username') }}</label>
				<input
					:id="`${uid}-username`"
					v-model="form.username"
					:class="['st-ctl font-mono', { 'st-invalid': problems.username }]"
					type="text"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					:aria-invalid="!!problems.username || undefined"
					:aria-describedby="problems.username ? `${uid}-username-error` : undefined"
				>
				<span
					v-if="problems.username"
					:id="`${uid}-username-error`"
					class="st-error"
				>{{ problems.username }}</span>
			</div>
			<div
				v-if="form.type !== 'ssh'"
				class="st-field"
			>
				<label
					class="st-label"
					:for="`${uid}-domain`"
				>{{ t('Domain') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
				<input
					:id="`${uid}-domain`"
					v-model="form.domain"
					class="st-ctl font-mono"
					type="text"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
				>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					:for="`${uid}-label`"
				>{{ t('Label') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
				<input
					:id="`${uid}-label`"
					v-model="form.label"
					class="st-ctl"
					type="text"
					autocomplete="off"
				>
			</div>
		</div>

		<fieldset>
			<legend class="st-label mb-1.5">
				{{ t('Sign in with') }}
			</legend>
			<div class="flex flex-wrap gap-x-5">
				<label
					v-for="kind in secretKinds"
					:key="kind.value"
					class="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm text-app-text"
				>
					<input
						v-model="form.secretKind"
						type="radio"
						name="credential-secret"
						:value="kind.value"
						class="h-4 w-4 shrink-0 accent-app-accent"
					>
					{{ kind.label }}
				</label>
			</div>
			<p
				v-if="form.secretKind === 'none'"
				class="st-help mt-1"
			>
				{{ t('Only the username is saved. Procy asks for the password when connecting.') }}
			</p>
		</fieldset>

		<div
			v-if="form.secretKind === 'password'"
			class="st-field"
		>
			<label
				class="st-label"
				:for="`${uid}-password`"
			>{{ hasSaved ? t('New password') : t('Password') }}</label>
			<input
				:id="`${uid}-password`"
				v-model="form.password"
				:class="['st-ctl font-mono', { 'st-invalid': problems.password }]"
				type="password"
				autocomplete="new-password"
				:aria-invalid="!!problems.password || undefined"
				:aria-describedby="`${uid}-password-help`"
			>
			<span
				:id="`${uid}-password-help`"
				:class="problems.password ? 'st-error' : 'st-help'"
			>{{ problems.password || (hasSaved ? t('Leave empty to keep the saved password.') : t('Stored encrypted in the vault.')) }}</span>
		</div>

		<template v-else-if="form.secretKind === 'private_key'">
			<div class="st-field">
				<div class="flex flex-wrap items-end justify-between gap-2">
					<label
						class="st-label"
						:for="`${uid}-key`"
					>{{ hasSaved ? t('New private key') : t('Private key') }}</label>
					<AppButton
						variant="secondary"
						size="sm"
						@click="fileInput?.click()"
					>
						{{ t('Choose file') }}
					</AppButton>
					<input
						ref="fileInput"
						type="file"
						class="hidden"
						:aria-label="t('Private key file')"
						tabindex="-1"
						@change="readKeyFile"
					>
				</div>
				<textarea
					:id="`${uid}-key`"
					v-model="form.privateKey"
					rows="5"
					:class="['st-ctl', { 'st-invalid': problems.privateKey }]"
					placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
					autocomplete="off"
					autocapitalize="none"
					autocorrect="off"
					spellcheck="false"
					:aria-invalid="!!problems.privateKey || undefined"
					:aria-describedby="`${uid}-key-help`"
				/>
				<span
					:id="`${uid}-key-help`"
					:class="problems.privateKey ? 'st-error' : 'st-help'"
				>{{ problems.privateKey || (hasSaved ? t('Leave empty to keep the saved key. A saved key is never shown.') : t('Stored encrypted in the vault and never shown again.')) }}</span>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					:for="`${uid}-passphrase`"
				>{{ t('Passphrase of the key') }} <span class="font-normal text-app-text-3">{{ t('(if it has one)') }}</span></label>
				<input
					:id="`${uid}-passphrase`"
					v-model="form.passphrase"
					class="st-ctl font-mono"
					type="password"
					autocomplete="new-password"
				>
			</div>
		</template>

		<div class="st-field">
			<label
				class="st-label"
				:for="`${uid}-group`"
			>{{ t('Who can use it') }}</label>
			<select
				:id="`${uid}-group`"
				v-model="form.requiredGroup"
				class="st-ctl"
				:aria-describedby="`${uid}-group-help`"
			>
				<option value="">
					{{ t('Everyone with tunnel access') }}
				</option>
				<option
					v-for="group in groups"
					:key="group"
					:value="group"
				>
					{{ t('Only members of {group}', { group }) }}
				</option>
			</select>
			<span
				:id="`${uid}-group-help`"
				:class="notInGroup ? 'text-xs font-medium text-app-warn' : 'st-help'"
			>{{ notInGroup
				? t('You aren’t in {group}, so you won’t see this credential after saving it.', { group: form.requiredGroup })
				: t('They can connect with it. Seeing a password needs the vault permission.') }}</span>
		</div>

		<div v-if="form.type === 'smb'">
			<label class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
				<input
					v-model="form.readOnly"
					type="checkbox"
					class="st-check"
					:aria-describedby="`${uid}-readonly-help`"
				>
				{{ t('Read only') }}
			</label>
			<p
				:id="`${uid}-readonly-help`"
				class="st-help pl-[28px]"
			>
				{{ t('Nobody who maps it can change files.') }}
			</p>
		</div>
		<div v-else>
			<label :class="['flex min-h-[32px] items-center gap-2.5 text-sm text-app-text', isDefaultLocked ? 'cursor-not-allowed' : 'cursor-pointer']">
				<input
					type="checkbox"
					class="st-check disabled:cursor-not-allowed disabled:opacity-60"
					:checked="form.default || isDefaultLocked"
					:disabled="isDefaultLocked"
					:aria-describedby="isDefaultLocked ? `${uid}-default-help` : undefined"
					@change="form.default = ($event.target as HTMLInputElement).checked"
				>
				{{ t('Default for {type}', { type: typeLabel(form.type) }) }}
			</label>
			<p
				v-if="isDefaultLocked"
				:id="`${uid}-default-help`"
				class="st-help pl-[28px]"
			>
				{{ existing?.default && hasOthers
					? t('To change it, make another credential the default.')
					: t('The only {type} credential is always the default.', { type: typeLabel(form.type) }) }}
			</p>
		</div>

		<details
			v-if="form.type !== 'smb'"
			class="group"
			:open="moreOpen"
			@toggle="moreOpen = ($event.target as HTMLDetailsElement).open"
		>
			<summary class="inline-flex min-h-[36px] cursor-pointer list-none items-center gap-1.5 rounded-lg text-[13px] font-medium text-app-text-2 hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent [&::-webkit-details-marker]:hidden">
				<ChevronRight
					class="h-4 w-4 transition-transform group-open:rotate-90"
					aria-hidden="true"
				/>
				{{ form.type === 'ssh' ? t('More: address, port, first command') : remoteDesktop ? t('More: address, port, security, keyboard') : t('More: address, port') }}
			</summary>
			<div class="mt-3 flex flex-col gap-4">
				<div class="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_9rem]">
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-host`"
						>{{ t('Address') }}</label>
						<input
							:id="`${uid}-host`"
							v-model="form.host"
							:class="['st-ctl font-mono', { 'st-invalid': problems.host }]"
							type="text"
							:placeholder="t('This device')"
							autocomplete="off"
							autocapitalize="none"
							spellcheck="false"
							:aria-invalid="!!problems.host || undefined"
							:aria-describedby="`${uid}-host-help`"
						>
						<span
							:id="`${uid}-host-help`"
							:class="problems.host ? 'st-error' : 'st-help'"
						>{{ problems.host || t('Or another host on its network. The credential is used only at this address.') }}</span>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-port`"
						>{{ t('Port') }}</label>
						<input
							:id="`${uid}-port`"
							v-model="form.port"
							:class="['st-ctl font-mono', { 'st-invalid': problems.port }]"
							type="number"
							min="1"
							max="65535"
							:placeholder="String(DEFAULT_PORT[form.type])"
							autocomplete="off"
							:aria-invalid="!!problems.port || undefined"
							:aria-describedby="problems.port ? `${uid}-port-error` : undefined"
						>
						<span
							v-if="problems.port"
							:id="`${uid}-port-error`"
							class="st-error"
						>{{ problems.port }}</span>
					</div>
				</div>
				<div
					v-if="form.type === 'ssh'"
					class="st-field"
				>
					<label
						class="st-label"
						:for="`${uid}-command`"
					>{{ t('First command') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
					<input
						:id="`${uid}-command`"
						v-model="form.firstCommand"
						class="st-ctl font-mono"
						type="text"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-describedby="`${uid}-command-help`"
					>
					<span
						:id="`${uid}-command-help`"
						class="st-help"
					>{{ t('Typed into the terminal after signing in. Don’t put a password here: it isn’t hidden.') }}</span>
				</div>
				<template v-else-if="remoteDesktop">
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-security`"
						>{{ t('Security') }}</label>
						<select
							:id="`${uid}-security`"
							v-model="form.security"
							class="st-ctl"
							:aria-describedby="`${uid}-security-help`"
						>
							<option value="">
								{{ t('Require NLA on Windows') }}
							</option>
							<option value="nla">
								{{ t('Always require NLA') }}
							</option>
							<option value="tls">
								{{ t('Allow a machine without NLA') }}
							</option>
						</select>
						<span
							:id="`${uid}-security-help`"
							:class="form.security === 'tls' ? 'text-xs font-medium text-app-warn' : 'st-help'"
						>{{ form.security === 'tls'
							? t('Without network level authentication only the remembered certificate protects this password. Better turn NLA on in Windows; Linux (xrdp) doesn’t have it.')
							: t('Network level authentication (NLA) checks the sign-in before a desktop is opened. Windows offers it, Linux (xrdp) doesn’t.') }}</span>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-keyboard`"
						>{{ t('Keyboard') }}</label>
						<select
							:id="`${uid}-keyboard`"
							v-model="form.keyboard"
							class="st-ctl"
						>
							<option value="">
								{{ t('As each person has it') }}
							</option>
							<option
								v-for="k in DESKTOP_KEYBOARDS"
								:key="k.value"
								:value="k.value"
							>
								{{ k.label }}
							</option>
						</select>
					</div>
					<div>
						<label class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm text-app-text">
							<input
								v-model="form.console"
								type="checkbox"
								class="st-check"
								:aria-describedby="`${uid}-console-help`"
							>
							{{ t('Connect to the console session') }}
						</label>
						<p
							:id="`${uid}-console-help`"
							class="st-help pl-[28px]"
						>
							{{ t('Administrators only: for administration of a Windows Server (mstsc /admin).') }}
						</p>
					</div>
				</template>
			</div>
		</details>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { ChevronRight, CircleAlert } from 'lucide-vue-next';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import {
	accountName, addressText, credentialErrorMessage, credentialInput, credentialProblems, DEFAULT_PORT, defaultLocked, emptyCredentialForm,
	formFromCredential, groupChoices, typeLabel, type CredentialForm, type CredentialProblems,
} from '~/utils/credentials';
import { DESKTOP_KEYBOARDS } from '~/utils/desktopKeyboards';
import type { Credential, CredentialSecretKind, CredentialType } from '~/types';

const props = defineProps<{
	clientId: string;
	/** The device's credentials, for the rules about the default. */
	credentials: Credential[];
}>();
const emit = defineEmits<{ (e: 'saved'): void }>();

/** Far more than any private key needs. */
const MAX_KEY_FILE_BYTES = 64 * 1024;

const uid = useId();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { remoteDesktop, drives } = useCapabilities();
const { isAdmin } = useIsAdmin();
const { profile } = storeToRefs(useProfile());

const isOpen = ref(false);
const isSaving = ref(false);
const existing = ref<Credential | null>(null);
/** The type was chosen already, by the button that opened the form. */
const typeFixed = ref(false);
const form = reactive<CredentialForm>(emptyCredentialForm());
const error = ref('');
const errorEl = ref<HTMLElement | null>(null);
const moreOpen = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

// Problems show after the first try to save, then follow what is typed.
const tried = ref(false);
const problems = computed<CredentialProblems>(() => (tried.value ? credentialProblems(form, existing.value) : {}));

const types = computed<{ value: CredentialType; label: string }[]>(() => [
	{ value: 'ssh', label: t('SSH (terminal)') },
	{ value: 'rdp', label: t('RDP (remote desktop)') },
	...(drives.value ? [{ value: 'smb' as const, label: t('SMB (shared drive)') }] : []),
]);
const title = computed(() => {
	if (existing.value?.type === 'smb') return t('Edit {address}', { address: addressText(existing.value) });
	if (existing.value) return t('Edit {account} ({type})', { account: accountName(existing.value), type: typeLabel(existing.value.type) });
	return typeFixed.value && form.type === 'smb' ? t('Add shared drive') : t('Add credential');
});

const secretKinds = computed<{ value: CredentialSecretKind; label: string }[]>(() => [
	{ value: 'password', label: t('Password') },
	...(form.type === 'ssh' ? [{ value: 'private_key' as const, label: t('Private key') }] : []),
	{ value: 'none', label: t('Ask each time') },
]);
watch(() => form.type, (type) => {
	if (type !== 'ssh' && form.secretKind === 'private_key') form.secretKind = 'password';
});
/** The stored secret is of the chosen kind, so its field may stay empty. */
const hasSaved = computed(() => existing.value?.secret_kind === form.secretKind);

const isDefaultLocked = computed(() => defaultLocked(props.credentials, form.type, existing.value));
const hasOthers = computed(() => props.credentials.some(c => c.type === form.type && c.id !== existing.value?.id));

// Only administrators may list all groups; others choose among their own.
const ownGroups = computed(() => profile.value?.groups ?? []);
const allGroups = ref<string[]>([]);
const groups = computed(() => groupChoices(allGroups.value.length ? allGroups.value : ownGroups.value, form.requiredGroup));
const notInGroup = computed(() => !!form.requiredGroup && !ownGroups.value.includes(form.requiredGroup));
const loadGroups = async () => {
	if (!isAdmin.value || allGroups.value.length) return;
	try {
		allGroups.value = (await $api.userGroups.all()).map(g => g.name);
	}
	catch {
		// The user's own groups are offered instead.
	}
};

const open = (credential: Credential | null, type: CredentialType = 'ssh', fixed = false) => {
	existing.value = credential;
	typeFixed.value = fixed;
	Object.assign(form, credential ? formFromCredential(credential) : { ...emptyCredentialForm(), type });
	error.value = '';
	tried.value = false;
	moreOpen.value = !!(form.host || form.port || form.firstCommand || form.security || form.keyboard || form.console);
	isOpen.value = true;
	void loadGroups();
};

const forgetSecrets = () => {
	form.password = '';
	form.privateKey = '';
	form.passphrase = '';
};
watch(isOpen, (value) => {
	if (!value) forgetSecrets();
});
onBeforeUnmount(forgetSecrets);

const readKeyFile = async (event: Event) => {
	const input = event.target as HTMLInputElement;
	const file = input.files?.[0];
	input.value = ''; // so the same file can be chosen again
	if (!file) return;
	if (file.size > MAX_KEY_FILE_BYTES) {
		error.value = t('{file} is too large to be a private key.', { file: file.name });
		return;
	}
	error.value = '';
	form.privateKey = await file.text();
};

const showError = async (message: string) => {
	error.value = message;
	await nextTick();
	errorEl.value?.scrollIntoView({ block: 'nearest' });
};

const save = async () => {
	if (isSaving.value) return;
	tried.value = true;
	error.value = '';
	const found = credentialProblems(form, existing.value);
	if (Object.keys(found).length) {
		if (found.host || found.port) moreOpen.value = true;
		const field = { address: 'address', username: 'username', password: 'password', privateKey: 'key', host: 'host', port: 'port' }[Object.keys(found)[0] as keyof CredentialProblems];
		await nextTick();
		document.getElementById(`${uid}-${field}`)?.focus();
		return;
	}
	isSaving.value = true;
	try {
		const input = credentialInput(form, existing.value);
		if (existing.value) await $api.credentials.update(props.clientId, existing.value.id, input);
		else await $api.credentials.create(props.clientId, input);
		const text = form.type === 'smb'
			? (existing.value ? t('Shared drive saved') : t('Shared drive added'))
			: (existing.value ? t('Credential saved') : t('Credential added'));
		snackbar.add({ type: 'success', text });
		isOpen.value = false;
		emit('saved');
	}
	catch (e) {
		await showError(credentialErrorMessage(e, { saving: true }));
	}
	finally {
		isSaving.value = false;
	}
};

defineExpose({
	/** `fixed`: without the choice of another type. */
	openForCreate: (type: CredentialType, fixed = false) => open(null, type, fixed),
	openForEdit: (credential: Credential) => open(credential),
});
</script>

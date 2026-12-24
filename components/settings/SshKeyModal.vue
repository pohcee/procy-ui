<template>
	<!--
		Generates or imports one of the user's SSH keys, or edits its name and username. The secret fields live only in this
		form and are emptied when it closes. After adding, it shows the public key: that has to get onto the devices.
	-->
	<SettingsDialog
		v-model="isOpen"
		:title="added ? `“${added.name}” is ready` : existing ? `Edit ${existing.name}` : 'Add SSH key'"
		:submit-text="isSaving ? 'Saving…' : existing ? 'Save' : form.source === 'generate' ? 'Generate' : 'Import'"
		:submit-disabled="isSaving"
		wide
		@submit="save"
	>
		<template v-if="added">
			<p class="text-sm text-app-text-2">
				To sign in with it, put the public key on your devices: open a terminal with a saved credential and choose
				<strong class="font-semibold text-app-text">Add my key to this device</strong> in its menu. Or add this line to
				<code class="font-mono text-[13px] text-app-text">~/.ssh/authorized_keys</code> yourself.
			</p>
			<div class="st-field">
				<span class="st-label">Public key</span>
				<code class="block break-all rounded-[10px] border border-app-border bg-app-surface-2 px-3 py-2.5 font-mono text-[13px] text-app-text">{{ added.public_key }}</code>
				<div class="mt-1">
					<AppButton
						variant="secondary"
						size="sm"
						@click="copyPublic(added.public_key)"
					>
						<Copy
							class="h-4 w-4"
							aria-hidden="true"
						/>
						Copy public key
					</AppButton>
				</div>
			</div>
			<div v-if="added.organizations?.length">
				<p class="st-label">
					Your other organizations
				</p>
				<ul class="mt-1.5 flex flex-col gap-1 text-sm text-app-text-2">
					<li
						v-for="org in added.organizations"
						:key="org.id"
					>
						<span class="font-medium text-app-text">{{ org.name || org.id || 'All' }}:</span>
						{{ org.added ? 'added' : `not added, ${org.reason}` }}
					</li>
				</ul>
			</div>
		</template>
		<template v-else>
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

			<fieldset v-if="!existing">
				<legend class="st-label mb-1.5">
					Key
				</legend>
				<div class="flex flex-wrap gap-x-5">
					<label
						v-for="option in sources"
						:key="option.value"
						class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-app-text sm:min-h-[36px]"
					>
						<input
							v-model="form.source"
							type="radio"
							name="ssh-key-source"
							:value="option.value"
							class="h-4 w-4 shrink-0 accent-app-accent"
						>
						{{ option.label }}
					</label>
				</div>
				<p class="st-help mt-1">
					{{ form.source === 'generate'
						? 'Makes an Ed25519 key. Only its public half is ever shown.'
						: 'Keeps a key you have, in OpenSSH or PEM format. It is never shown again.' }}
				</p>
			</fieldset>

			<div
				v-if="!existing && form.source === 'import'"
				class="st-field"
			>
				<div class="flex flex-wrap items-end justify-between gap-2">
					<label
						class="st-label"
						:for="`${uid}-key`"
					>Private key</label>
					<AppButton
						variant="secondary"
						size="sm"
						@click="fileInput?.click()"
					>
						Choose file
					</AppButton>
					<input
						ref="fileInput"
						type="file"
						class="hidden"
						aria-label="Private key file"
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
					:aria-describedby="problems.privateKey ? `${uid}-key-error` : undefined"
				/>
				<span
					v-if="problems.privateKey"
					:id="`${uid}-key-error`"
					class="st-error"
				>{{ problems.privateKey }}</span>
			</div>

			<div class="st-grid2">
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-name`"
					>Name</label>
					<input
						:id="`${uid}-name`"
						v-model="form.name"
						:class="['st-ctl', { 'st-invalid': problems.name }]"
						type="text"
						maxlength="100"
						placeholder="Work"
						autocomplete="off"
						:aria-invalid="!!problems.name || undefined"
						:aria-describedby="problems.name ? `${uid}-name-error` : undefined"
					>
					<span
						v-if="problems.name"
						:id="`${uid}-name-error`"
						class="st-error"
					>{{ problems.name }}</span>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-username`"
					>Username on devices <span class="font-normal text-app-text-3">(optional)</span></label>
					<input
						:id="`${uid}-username`"
						v-model="form.username"
						class="st-ctl font-mono"
						type="text"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-describedby="`${uid}-username-help`"
					>
					<span
						:id="`${uid}-username-help`"
						class="st-help"
					>Only if it is the same everywhere. Otherwise Procy uses the one you last used on a device, or that of its credential.</span>
				</div>
			</div>

			<template v-if="!existing">
				<div class="st-grid2">
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-passphrase`"
						>{{ locked ? 'Passphrase of this key' : 'Passphrase' }}
							<span
								v-if="!locked"
								class="font-normal text-app-text-3"
							>{{ passphraseRule.required ? '(required)' : '(optional)' }}</span></label>
						<input
							:id="`${uid}-passphrase`"
							v-model="form.passphrase"
							:class="['st-ctl font-mono', { 'st-invalid': problems.passphrase }]"
							type="password"
							autocomplete="new-password"
							:aria-invalid="!!problems.passphrase || undefined"
							:aria-describedby="`${uid}-passphrase-help`"
						>
						<span
							v-if="problems.passphrase"
							:id="`${uid}-passphrase-help`"
							class="st-error"
						>{{ problems.passphrase }}</span>
					</div>
					<div
						v-if="!locked && form.passphrase"
						class="st-field"
					>
						<label
							class="st-label"
							:for="`${uid}-repeat`"
						>Repeat passphrase</label>
						<input
							:id="`${uid}-repeat`"
							v-model="form.repeat"
							:class="['st-ctl font-mono', { 'st-invalid': problems.repeat }]"
							type="password"
							autocomplete="new-password"
							:aria-invalid="!!problems.repeat || undefined"
							:aria-describedby="problems.repeat ? `${uid}-repeat-error` : undefined"
						>
						<span
							v-if="problems.repeat"
							:id="`${uid}-repeat-error`"
							class="st-error"
						>{{ problems.repeat }}</span>
					</div>
				</div>
				<p
					:id="problems.passphrase ? undefined : `${uid}-passphrase-help`"
					class="st-help -mt-2"
				>
					<template v-if="passphraseRule.required && !locked">
						{{ passphraseRequiredText(passphraseRule) }}
						<template v-if="passphraseRule.reason === 'password'">
							<button
								v-if="passwordRemovable"
								type="button"
								class="font-medium text-app-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
								@click="showRemovePassword"
							>
								Remove your password
							</button>
							<template v-else>
								Change your password
							</template>
							to add keys without one.
						</template>
						Asked for when you connect, and not stored. It can’t be recovered.
					</template>
					<template v-else>
						Asked for when you connect, and not stored. It can’t be recovered. Without one, the key is deleted if an
						administrator resets your password or two-factor settings, and possibly when you change your password.
					</template>
				</p>
			</template>

			<div>
				<label
					v-if="hasOthers"
					:class="['flex min-h-11 items-center gap-2.5 text-sm text-app-text sm:min-h-[32px]', existing?.default ? 'cursor-not-allowed' : 'cursor-pointer']"
				>
					<input
						v-model="form.default"
						type="checkbox"
						class="st-check disabled:cursor-not-allowed disabled:opacity-60"
						:disabled="existing?.default"
					>
					Default: tried first
				</label>
				<label
					v-if="!existing && otherOrganizations"
					class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-app-text sm:min-h-[32px]"
				>
					<input
						v-model="form.allOrganizations"
						type="checkbox"
						class="st-check"
					>
					Also add to my other organizations
				</label>
				<template v-if="cliSupported">
					<label class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-app-text sm:min-h-[32px]">
						<input
							v-model="cli"
							type="checkbox"
							class="st-check"
							:aria-describedby="`${uid}-cli-help`"
						>
						Use with <code class="font-mono text-[13px]">procy ssh</code>
					</label>
					<p
						:id="`${uid}-cli-help`"
						class="st-help ml-[26px]"
					>
						{{ CLI_HELP }}
						<template v-if="imported">
							{{ CLI_IMPORT_WARNING }}
						</template>
					</p>
				</template>
			</div>
		</template>

		<template
			v-if="added"
			#footer
		>
			<div class="flex-1" />
			<AppButton @click="isOpen = false">
				Done
			</AppButton>
		</template>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { CircleAlert, Copy } from 'lucide-vue-next';
import type { AddedSshKey, PassphraseRule, SshKey } from '~/types';
import { copyText } from '~/utils/clipboard';
import {
	CLI_HELP, CLI_IMPORT_WARNING, emptySshKeyForm, isLockedKey, OPTIONAL_PASSPHRASE, passphraseRequiredText, sshKeyChange, sshKeyErrorMessage,
	sshKeyInput, sshKeyProblems, type SshKeyForm, type SshKeyProblems, usesCli,
} from '~/utils/sshKeys';

const props = withDefaults(defineProps<{
	keys: SshKey[];
	otherOrganizations: boolean;
	/** Whether new keys need a passphrase (GET /me/ssh-keys meta). */
	passphraseRule?: PassphraseRule;
	/** The profile offers to remove the password (its #remove-password section). */
	passwordRemovable?: boolean;
}>(), { passphraseRule: () => OPTIONAL_PASSPHRASE, passwordRemovable: false });
const emit = defineEmits<{ (e: 'saved'): void }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const uid = useId();
const { sshKeySigning } = useCapabilities();

const sources = [{ value: 'generate', label: 'Generate a key' }, { value: 'import', label: 'Import a key' }] as const;
const isOpen = ref(false);
const existing = ref<SshKey | null>(null);
const added = ref<AddedSshKey | null>(null);
const form = ref<SshKeyForm>(emptySshKeyForm());
const problems = ref<SshKeyProblems>({});
const error = ref('');
const errorEl = ref<HTMLElement | null>(null);
const isSaving = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

const locked = computed(() => form.value.source === 'import' && isLockedKey(form.value.privateKey));
const hasOthers = computed(() => props.keys.some(k => k.id !== existing.value?.id));

/** `procy ssh` can use keys here: the server signs, and (for an edit) reports the key's choice. */
const cliSupported = computed(() => sshKeySigning.value && (!existing.value || typeof existing.value.cli === 'boolean'));
/**
 * Whether to warn that the key may open other servers too: a key being imported, or a saved key that isn't on yet (where
 * it came from isn't known).
 */
const imported = computed(() => (existing.value ? !existing.value.cli : form.value.source === 'import'));
/** Follows the source until the user chooses. */
const cli = computed({
	get: () => usesCli(form.value),
	set: (on: boolean) => {
		form.value.cli = on;
	},
});

const open = (key: SshKey | null) => {
	existing.value = key;
	added.value = null;
	form.value = { ...emptySshKeyForm(), ...(key ? { name: key.name, username: key.username, default: key.default, cli: key.cli ?? null } : {}) };
	problems.value = {};
	error.value = '';
	isOpen.value = true;
};
watch(isOpen, (now) => {
	if (!now) form.value = emptySshKeyForm();
});

const MAX_KEY_FILE = 64 * 1024;
const readKeyFile = async (event: Event) => {
	const input = event.target as HTMLInputElement;
	const file = input.files?.[0];
	input.value = '';
	if (!file) return;
	if (file.size > MAX_KEY_FILE) {
		problems.value = { ...problems.value, privateKey: 'This file is too large for a private key.' };
		return;
	}
	const filling = form.value;
	const text = await file.text();
	if (form.value !== filling) return; // closed meanwhile
	form.value.privateKey = text;
	const { privateKey } = sshKeyProblems(form.value);
	problems.value = { ...problems.value, privateKey };
	form.value.name ||= file.name;
};

const save = async () => {
	if (isSaving.value) return;
	if (added.value) {
		isOpen.value = false;
		return;
	}
	const found = sshKeyProblems(form.value, props.passphraseRule);
	problems.value = existing.value ? { name: found.name } : found;
	if (Object.values(problems.value).some(Boolean)) {
		await nextTick();
		document.querySelector<HTMLElement>(`[id^="${uid}"][aria-invalid="true"]`)?.focus();
		return;
	}
	isSaving.value = true;
	error.value = '';
	try {
		if (existing.value) {
			await $api.sshKeys.update(existing.value.id, sshKeyChange(form.value, cliSupported.value));
			isOpen.value = false;
			snackbar.add({ type: 'success', text: 'SSH key saved' });
		}
		else {
			added.value = await $api.sshKeys.create(sshKeyInput(form.value, cliSupported.value));
			form.value = emptySshKeyForm();
		}
		emit('saved');
	}
	catch (e) {
		error.value = sshKeyErrorMessage(e);
		await nextTick();
		errorEl.value?.scrollIntoView({ block: 'nearest' });
	}
	finally {
		isSaving.value = false;
	}
};

const showRemovePassword = () => {
	isOpen.value = false;
	document.getElementById('remove-password')?.scrollIntoView({ behavior: 'smooth' });
};

const copyPublic = async (text: string) => {
	if (await copyText(text)) snackbar.add({ type: 'success', text: 'Public key copied' });
	else snackbar.add({ type: 'error', text: 'The browser didn’t allow copying. Select the text and copy it.' });
};

defineExpose({ openForCreate: () => open(null), openForEdit: (key: SshKey) => open(key), copyPublic });
</script>

<template>
	<!--
		Saved sign-ins of a device. People with the tunnels permission see which there are; adding, changing and
		seeing a password need the vault permission.
	-->
	<AppCard
		v-if="visible"
		flush
		title="Credentials"
		:description="`Anyone who can open tunnels to ${clientName} can connect with these. Seeing a password needs the vault permission.`"
	>
		<template
			v-if="canManage"
			#actions
		>
			<AppButton
				size="sm"
				@click="modal?.openForCreate(mainType)"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				Add
			</AppButton>
		</template>

		<div
			v-if="legacyUsername && canManage"
			class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-app-border-subtle bg-app-surface-2 px-4 py-3"
		>
			<p class="min-w-0 flex-1 basis-60 text-[13px] text-app-text-2">
				This device still signs in with its <code class="font-mono text-app-text">ssh-user</code> entry,
				<span class="break-all font-mono text-app-text">{{ legacyUsername }}</span>.
			</p>
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="checkingLegacy"
				@click="checkLegacy"
			>
				{{ checkingLegacy ? 'Checking…' : 'Move to credentials' }}
			</AppButton>
		</div>

		<p
			v-if="state === 'loading'"
			class="px-4 py-8 text-center text-sm text-app-text-3"
		>
			Loading credentials…
		</p>
		<div
			v-else-if="state === 'error'"
			class="flex flex-col items-center gap-3 px-4 py-8 text-center"
		>
			<p class="text-sm text-app-text-2">
				Couldn’t load the credentials: {{ errorText }}
			</p>
			<AppButton
				variant="secondary"
				size="sm"
				@click="load"
			>
				Try again
			</AppButton>
		</div>
		<div
			v-else-if="credentials.length === 0"
			class="flex flex-col items-center gap-1.5 px-4 py-8 text-center"
		>
			<p class="text-sm font-medium text-app-text">
				No credentials yet
			</p>
			<p class="text-[13px] text-app-text-3">
				{{ canManage ? 'Save a sign-in, and people can connect without typing it.' : 'You sign in with your own username and password when connecting.' }}
			</p>
		</div>
		<ul
			v-else
			class="divide-y divide-app-border-subtle"
		>
			<li
				v-for="credential in credentials"
				:key="credential.id"
				class="flex items-start gap-2 px-4 py-3 sm:gap-3 md:items-center"
			>
				<div class="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1.5 md:flex-row md:items-center">
					<div class="min-w-0 md:flex-1">
						<div class="flex flex-wrap items-center gap-2">
							<span class="rounded-md bg-app-chip px-2 py-0.5 text-xs font-medium text-app-text-2">{{ typeLabel(credential.type) }}</span>
							<span class="min-w-0 break-all font-mono text-[13px] font-medium text-app-text">{{ accountName(credential) }}</span>
							<span
								v-if="credential.default"
								class="rounded-md bg-app-ok-bg px-2 py-0.5 text-xs font-medium text-app-ok"
							>default</span>
						</div>
						<p
							v-if="details(credential)"
							class="mt-1 break-words text-xs text-app-text-3"
						>
							{{ details(credential) }}
						</p>
					</div>
					<div class="flex min-h-9 min-w-0 items-center gap-2 text-[13px] text-app-text-2 md:flex-1">
						<template v-if="shown[credential.id] !== undefined">
							<code class="min-w-0 flex-1 whitespace-pre-wrap rounded-lg [overflow-wrap:anywhere] bg-app-muted px-2.5 py-1.5 font-mono text-[13px] text-app-text">{{ shown[credential.id] }}</code>
						</template>
						<template v-else>
							<span class="shrink-0">{{ secretSummary(credential) }}</span>
							<span
								v-if="credential.secret_kind === 'password'"
								class="font-mono tracking-widest text-app-text-4"
								aria-hidden="true"
							>••••••••</span>
							<span
								v-else-if="credential.fingerprint"
								class="min-w-0 truncate font-mono text-xs text-app-text-3"
								:title="credential.fingerprint"
							>{{ credential.fingerprint }}</span>
						</template>
					</div>
				</div>
				<div
					v-if="canManage"
					class="flex shrink-0 items-center justify-end gap-1 md:w-[116px]"
				>
					<template v-if="credential.secret_kind === 'password'">
						<button
							v-if="shown[credential.id] !== undefined"
							type="button"
							class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
							:aria-label="`Copy the password of ${accountName(credential)}`"
							@click="copyPassword(credential)"
						>
							<Copy
								class="h-4 w-4"
								aria-hidden="true"
							/>
						</button>
						<button
							type="button"
							class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent disabled:opacity-50"
							:aria-label="`${shown[credential.id] !== undefined ? 'Hide' : 'Show'} the password of ${accountName(credential)}`"
							:disabled="revealing === credential.id"
							@click="togglePassword(credential)"
						>
							<component
								:is="shown[credential.id] !== undefined ? EyeOff : Eye"
								class="h-4 w-4"
								aria-hidden="true"
							/>
						</button>
					</template>
					<SettingsRowActions
						:items="rowActions(credential)"
						:label="`Actions for ${accountName(credential)}`"
					/>
				</div>
			</li>
		</ul>

		<CredentialModal
			ref="modal"
			:client-id="clientId"
			:credentials="credentials"
			@saved="load"
		/>

		<Modal
			v-model="deleteOpen"
			title="Delete credential?"
			ok-text="Delete"
			cancel-text="Cancel"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				Delete the {{ pendingDelete ? typeLabel(pendingDelete.type) : '' }} credential
				<span class="break-all font-mono font-semibold text-app-text">{{ pendingDelete ? accountName(pendingDelete) : '' }}</span>
				from {{ clientName }}? Nobody can connect with it any more. This can’t be undone.
			</p>
		</Modal>

		<SettingsDialog
			v-model="convertOpen"
			title="Move to credentials"
			:submit-text="converting ? 'Moving…' : 'Move to credentials'"
			:submit-disabled="converting"
			@submit="convertLegacy"
		>
			<template v-if="conversion && 'converted' in conversion">
				<p class="text-sm text-app-text-2">
					This creates the default SSH credential for {{ clientName }}:
				</p>
				<dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-[10px] border border-app-border bg-app-surface-2 px-4 py-3 text-sm">
					<dt class="text-app-text-3">
						Username
					</dt>
					<dd class="break-all font-mono text-app-text">
						{{ conversion.converted.username }}
					</dd>
					<dt class="text-app-text-3">
						Password
					</dt>
					<dd class="text-app-text">
						{{ conversion.converted.has_password ? 'Yes, from ssh-pass' : 'None' }}
					</dd>
					<template v-if="conversion.converted.required_group">
						<dt class="text-app-text-3">
							User group
						</dt>
						<dd class="text-app-text">
							{{ conversion.converted.required_group }}
						</dd>
					</template>
				</dl>
				<div
					:class="[
						'flex items-start gap-3 rounded-[10px] border border-app-border p-3.5 text-[13px] text-app-text-2',
						conversion.converted.has_password ? 'bg-app-warn-row' : 'bg-app-surface-2',
					]"
				>
					<Users
						:class="['mt-px h-[18px] w-[18px] shrink-0', conversion.converted.has_password ? 'text-app-warn' : 'text-app-text-3']"
						aria-hidden="true"
					/>
					<p>{{ conversionNote(conversion.converted) }}</p>
				</div>
				<p class="text-[13px] text-app-text-3">
					The old entries stay under Notes and secrets, because scripts may still read them.
				</p>
			</template>
			<p
				v-else-if="conversion"
				class="text-sm text-app-text-2"
			>
				{{ conversion.skipped }} Nothing was changed.
			</p>
			<p
				v-if="convertError"
				class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger"
				role="alert"
			>
				{{ convertError }}
			</p>
			<template
				v-if="conversion && 'skipped' in conversion"
				#footer
			>
				<div class="flex-1" />
				<AppButton @click="convertOpen = false">
					Close
				</AppButton>
			</template>
		</SettingsDialog>
	</AppCard>
</template>

<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { Copy, Eye, EyeOff, Pencil, Plus, Star, Trash2, Users } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import CredentialModal from '~/components/device/CredentialModal.vue';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	accountName, addressText, conversionFor, conversionNote, credentialErrorMessage, defaultInput, secretSummary, typeLabel,
} from '~/utils/credentials';
import { createTimedSecrets } from '~/utils/timedSecrets';
import type { Credential, CredentialType } from '~/types';

const props = defineProps<{
	clientId: string;
	clientName: string;
	/** What a new credential is for unless the person says otherwise: remote desktop on Windows. */
	mainType: CredentialType;
}>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { copy } = useClipboard({ legacy: true });
const { credentials: offered } = useCapabilities();
const { can } = usePermissions();

const canManage = computed(() => can('vault'));
const visible = computed(() => offered.value && (canManage.value || can('tunnels')));

const state = ref<'loading' | 'error' | 'ready'>('loading');
const errorText = ref('');
const credentials = ref<Credential[]>([]);
/** The username of an ssh-user entry that is still in use, else ''. */
const legacyUsername = ref('');

// Passwords on screen: in this component only, hidden again after 30 seconds and when it goes away.
const shown = ref<Record<number, string>>({});
const secrets = createTimedSecrets({
	onChange: (next) => {
		shown.value = next;
	},
});
const revealing = ref<number | null>(null);
onBeforeUnmount(secrets.clear);

// Answers for a device that is no longer shown are dropped.
let asked = 0;

/** Whether an ssh-user entry is in use. Also called by the tab when the vault was unlocked or an entry changed. */
const loadLegacy = async () => {
	if (!visible.value || !canManage.value) return;
	const current = asked;
	try {
		const { username, source } = await $api.credentials.sshUsername(props.clientId);
		if (current === asked) legacyUsername.value = source === 'ssh-user' ? username : '';
	}
	catch {
		// A locked vault, for example: nothing to offer.
		if (current === asked) legacyUsername.value = '';
	}
};

const load = async () => {
	const current = ++asked;
	secrets.clear();
	errorText.value = '';
	try {
		const list = await $api.credentials.list(props.clientId);
		if (current !== asked) return;
		credentials.value = list;
		state.value = 'ready';
		await loadLegacy();
	}
	catch (e) {
		if (current !== asked) return;
		errorText.value = credentialErrorMessage(e);
		state.value = 'error';
	}
};

watch([visible, () => props.clientId], ([isVisible]) => {
	credentials.value = [];
	legacyUsername.value = '';
	state.value = 'loading';
	if (isVisible) void load();
}, { immediate: true });

const details = (c: Credential) => [
	c.label,
	addressText(c),
	c.required_group ? `Only members of ${c.required_group} can use this` : '',
].filter(Boolean).join(' · ');

const togglePassword = async (c: Credential) => {
	if (shown.value[c.id] !== undefined) {
		secrets.hide(c.id);
		return;
	}
	revealing.value = c.id;
	try {
		await secrets.reveal(c.id, () => $api.credentials.reveal(props.clientId, c.id));
	}
	catch (e) {
		snackbar.add({ type: 'error', text: credentialErrorMessage(e) });
	}
	finally {
		revealing.value = null;
	}
};

const copyPassword = async (c: Credential) => {
	const value = shown.value[c.id];
	if (value === undefined) return;
	await copy(value);
	snackbar.add({ type: 'success', text: 'Password copied' });
};

const modal = ref<InstanceType<typeof CredentialModal> | null>(null);
const deleteOpen = ref(false);
const pendingDelete = ref<Credential | null>(null);
const deleting = ref(false);

const confirmDelete = async () => {
	if (!pendingDelete.value || deleting.value) return;
	deleting.value = true;
	try {
		await $api.credentials.delete(props.clientId, pendingDelete.value.id);
		snackbar.add({ type: 'success', text: 'Credential deleted' });
		deleteOpen.value = false;
		await load();
	}
	catch (e) {
		// Somebody else deleted it already: show what is left.
		if (httpStatusOf(e) === 404) {
			deleteOpen.value = false;
			await load();
		}
		else snackbar.add({ type: 'error', text: credentialErrorMessage(e) });
	}
	finally {
		deleting.value = false;
	}
};

const makeDefault = async (c: Credential) => {
	try {
		await $api.credentials.update(props.clientId, c.id, defaultInput(c));
		snackbar.add({ type: 'success', text: `${accountName(c)} is now the default for ${typeLabel(c.type)}` });
	}
	catch (e) {
		snackbar.add({ type: 'error', text: credentialErrorMessage(e) });
	}
	await load();
};

const rowActions = (c: Credential) => [
	{ label: 'Edit', icon: Pencil, action: () => modal.value?.openForEdit(c) },
	...(c.default ? [] : [{ label: 'Make default', icon: Star, action: () => void makeDefault(c) }]),
	{
		label: 'Delete',
		icon: Trash2,
		danger: true,
		action: () => {
			pendingDelete.value = c;
			deleteOpen.value = true;
		},
	},
];

// ---- Moving ssh-user and ssh-pass: the dry run is shown first ----
const checkingLegacy = ref(false);
const converting = ref(false);
const convertOpen = ref(false);
const convertError = ref('');
const conversion = ref<ReturnType<typeof conversionFor> | null>(null);

const checkLegacy = async () => {
	checkingLegacy.value = true;
	convertError.value = '';
	try {
		conversion.value = conversionFor(await $api.credentials.convertLegacy(props.clientId, true), props.clientId);
		convertOpen.value = true;
	}
	catch (e) {
		snackbar.add({ type: 'error', text: credentialErrorMessage(e) });
	}
	finally {
		checkingLegacy.value = false;
	}
};

const convertLegacy = async () => {
	if (converting.value) return;
	converting.value = true;
	convertError.value = '';
	try {
		const result = conversionFor(await $api.credentials.convertLegacy(props.clientId, false), props.clientId);
		if ('skipped' in result) {
			// Something changed since the dry run.
			conversion.value = result;
		}
		else {
			convertOpen.value = false;
			snackbar.add({ type: 'success', text: `${result.converted.username} is now a credential` });
		}
		await load();
	}
	catch (e) {
		convertError.value = credentialErrorMessage(e);
	}
	finally {
		converting.value = false;
	}
};

defineExpose({ loadLegacy });
</script>

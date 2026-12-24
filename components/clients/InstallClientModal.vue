<template>
	<Modal
		v-model="isOpen"
		:title="t('Install client')"
		:ok-text="t('Close')"
		:cancel-text="t('Cancel')"
		:show-cancel="true"
		@close="close"
		@ok="close"
	>
		<div
			v-if="isLoading"
			class="flex min-h-[200px] items-center justify-center"
			role="status"
		>
			<Loader2
				class="h-8 w-8 animate-spin text-app-accent"
				aria-hidden="true"
			/>
			<span class="sr-only">{{ t('Loading installer…') }}</span>
		</div>
		<div
			v-else
			class="flex flex-col gap-5"
		>
			<p
				v-if="installError"
				role="alert"
				class="rounded-xl border border-app-danger/30 bg-app-danger-bg px-4 py-3 text-sm text-app-danger"
			>
				{{ installError }}
			</p>
			<dl class="grid grid-cols-1 gap-2 rounded-lg border border-app-border bg-app-surface-2 p-3 sm:grid-cols-2">
				<div class="flex min-w-0 items-center gap-2">
					<dt class="text-[13px] text-app-text-3">
						ID
					</dt>
					<dd class="min-w-0 truncate font-mono text-[13px] text-app-text">
						{{ client?.id }}
					</dd>
					<button
						type="button"
						class="inline-flex h-9 w-9 flex-none items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
						:aria-label="t('Copy client ID')"
						@click="copyValue(client?.id)"
					>
						<Copy
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
				</div>
				<div
					v-if="!needsNewPassword"
					class="flex min-w-0 items-center gap-2 sm:justify-end"
				>
					<dt class="text-[13px] text-app-text-3">
						{{ t('Password') }}
					</dt>
					<dd class="min-w-0 truncate font-mono text-[13px] text-app-text">
						{{ client?.password }}
					</dd>
					<button
						type="button"
						class="inline-flex h-9 w-9 flex-none items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
						:aria-label="t('Copy client password')"
						@click="copyValue(client?.password)"
					>
						<Copy
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
				</div>
			</dl>
			<p
				v-if="passwordGenerated && !needsNewPassword"
				class="-mt-3 text-xs text-app-text-3"
			>
				{{ t('Copy the new password now: it can\'t be shown again.') }}
			</p>
			<div
				v-if="needsNewPassword"
				class="flex flex-col gap-3 rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
				role="note"
			>
				<p class="flex items-start gap-2.5">
					<AlertTriangle
						class="mt-px h-4 w-4 shrink-0"
						aria-hidden="true"
					/>
					<span class="min-w-0 flex-1">
						{{ t('The password of this client access is stored only as a hash, so it can\'t be shown again. A new password replaces it. Any device already using the old password stops connecting until it is reinstalled or reconfigured with the new one.') }}
					</span>
				</p>
				<p
					v-if="newPasswordError"
					role="alert"
					class="rounded-xl border border-app-danger/30 bg-app-danger-bg px-4 py-3 text-sm text-app-danger"
				>
					{{ newPasswordError }}
				</p>
				<div>
					<AppButton
						size="sm"
						:disabled="generatingPassword"
						@click="generateNewPassword"
					>
						<Loader2
							v-if="generatingPassword"
							class="h-4 w-4 animate-spin"
							aria-hidden="true"
						/>
						{{ t('Generate a new password') }}
					</AppButton>
				</div>
			</div>
			<template v-else>
				<div class="flex flex-col gap-1.5">
					<p class="text-[13px] font-medium text-app-text-2">
						{{ t('How does the client connect?') }}
					</p>
					<CustomThemedSelect
						v-model="selectedConnectUrl"
						:label="t('Connect URL')"
						:placeholder="t('Select...')"
						:options="connectUrlOptions"
					/>
				</div>
				<fieldset class="flex flex-col gap-1">
					<legend class="mb-1 text-[13px] font-medium text-app-text-2">
						{{ t('Installer options') }}
					</legend>
					<label
						v-for="option in INSTALLER_OPTIONS"
						:key="option.id"
						class="flex min-h-9 cursor-pointer select-none items-center gap-2.5 text-sm text-app-text"
					>
						<input
							v-model="selectedOptions[option.id]"
							type="checkbox"
							class="h-[18px] w-[18px] flex-none cursor-pointer rounded border-app-border-strong accent-app-accent"
						>
						<span v-if="option.id !== 'tacoscript'">{{ optionLabel(option) }}</span>
						<span v-else>{{ t('Install Tacoscript along with the RPort client') }}</span>
					</label>
					<p class="mt-1 text-xs text-app-text-3">
						{{ t('The install link is only valid for a limited time.') }}
					</p>
				</fieldset>
				<ClientsInstallationCommand
					:linux-code="linuxCode"
					:windows-code="windowsCode"
					:disabled="false"
				/>
				<div
					class="-mt-2 flex flex-col gap-1 text-xs text-app-text-3"
					role="note"
				>
					<p>
						<AppRich :text="t('The installer also adds the {command} command. On the device:')">
							<template #command>
								<code class="font-mono">procy</code>
							</template>
						</AppRich>
					</p>
					<p
						v-for="hint in PROCY_SERVICE_HINTS"
						:key="hint.platform"
						class="flex flex-wrap items-center gap-x-1.5 gap-y-1"
					>
						<span class="font-medium text-app-text-2">{{ t('{platform}:', { platform: hint.label }) }}</span>
						<span
							v-for="command in hint.commands"
							:key="command"
							class="inline-flex items-center gap-0.5"
						>
							<code class="rounded bg-app-surface-2 px-1.5 py-0.5 font-mono text-app-text">{{ command }}</code>
							<button
								type="button"
								class="inline-flex h-7 w-7 flex-none items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
								:aria-label="t('Copy {command}', { command })"
								@click="copyValue(command)"
							>
								<Copy
									class="h-3.5 w-3.5"
									aria-hidden="true"
								/>
							</button>
						</span>
					</p>
				</div>
			</template>
		</div>
	</Modal>
</template>

<script setup lang="ts">
import { AlertTriangle, Copy, Loader2 } from 'lucide-vue-next';
import { useClipboard } from '@vueuse/core';
import type { ClientAuth, INstallerOptionId, InstallerOption, ServerStatus } from '~/types';
import { INSTALLER_OPTIONS } from '~/constants';
import Modal from '~/components/Modal.vue';
import AppRich from '~/components/app/AppRich.vue';
import { t } from '~/utils/i18n';
import { PROCY_SERVICE_HINTS, useInstaller } from '~/composables/useInstaller';
import { installPasswordStep, newPasswordErrorMessage, newPasswordOf } from '~/utils/installPassword';

const isOpen = ref(false);
const client = ref<Partial<ClientAuth> | null>(null);
const status = ref<ServerStatus | null>(null);
const selectedConnectUrl = ref('');
// a credential whose password the UI doesn't know (stored only as a hash) needs a new one before pairing
const needsNewPassword = computed(() => !!client.value && installPasswordStep(client.value.password) === 'offer-new-password');
const generatingPassword = ref(false);
const passwordGenerated = ref(false);
const newPasswordError = ref<string | null>(null);

const { $api } = useNuxtApp();
const { isLoading, error: installError, installers, fetchInstaller } = useInstaller();
const { has } = useCapabilities();
const { copy } = useClipboard({ legacy: true });
const snackbar = useSnackbar();

const copyValue = async (value?: string) => {
	if (!value) return;
	await copy(value);
	snackbar.add({ type: 'success', text: t('Copied to clipboard') });
};

/** The label of an installer option, in the current language. */
const optionLabel = (option: InstallerOption): string => ({
	remote: t('Enable remote script and command'),
	sudoright: t('Give remote scripts and command sudo rights'),
	filetransfer: t('Enable file transfer'),
	sudotransfer: t('Enable file transfer sudo rights'),
	tacoscript: t('Install Tacoscript along with the RPort client'),
} as Partial<Record<INstallerOptionId, string>>)[option.id] ?? option.label;

const selectedOptions = ref<Partial<Record<INstallerOptionId, boolean>>>({});
const connectUrlOptions = computed(() => (status.value?.connect_url ?? []).map((connect: string) => ({ value: connect, label: connect })));
const emit = defineEmits(['close', 'save']);

const close = () => {
	emit('close');
	isOpen.value = false;
	client.value = null;
	status.value = null;
	selectedConnectUrl.value = '';
	resetNewPassword();
};
const resetNewPassword = () => {
	generatingPassword.value = false;
	passwordGenerated.value = false;
	newPasswordError.value = null;
};
const open = async (clientAccess: Partial<ClientAuth> | undefined, statusServer: ServerStatus) => {
	isOpen.value = true;
	resetNewPassword();
	installError.value = null;
	client.value = clientAccess ?? null;
	status.value = statusServer;
	const [firstUrl] = statusServer.connect_url ?? [];
	if (firstUrl) {
		selectedConnectUrl.value = firstUrl;
		await updateInstaller();
	}
};

const generateCommand = (platform: 'linux' | 'windows') => {
	return computed(() =>
		Object.entries(selectedOptions.value)
			.filter(([id, isSelected]) => {
				if (!isSelected) return false;
				const option = INSTALLER_OPTIONS.find(opt => opt.id === id);
				return platform === 'windows'
					? option?.platformSupport === 'all'
					: true;
			})
			.map(([id]) => {
				const option = INSTALLER_OPTIONS.find(opt => opt.id === id);
				return `-${option?.flag}`;
			})
			.join(' '),
	);
};

const linuxCommand = generateCommand('linux');

const windowsCommand = generateCommand('windows');

const linuxCode = computed(() => `${installers.linux} ${linuxCommand.value}`);
const windowsCode = computed(() => `${installers.windows} ${windowsCommand.value}`);
function initializeOptions() {
	INSTALLER_OPTIONS.forEach((option) => {
		selectedOptions.value[option.id] = true;
	});
}

// generateNewPassword replaces the credential's password with one the server generates, shows it and requests the
// pairing code with it.
async function generateNewPassword() {
	const id = client.value?.id;
	if (!id || generatingPassword.value) return;
	generatingPassword.value = true;
	newPasswordError.value = null;
	try {
		const password = newPasswordOf(await $api.clientAuth.newPassword(id));
		if (client.value?.id !== id) return; // the dialog was closed or reopened meanwhile
		client.value = { ...client.value, password };
		passwordGenerated.value = true;
	}
	catch (e) {
		newPasswordError.value = newPasswordErrorMessage(e);
		return;
	}
	finally {
		generatingPassword.value = false;
	}
	await updateInstaller();
}

async function updateInstaller() {
	if (!client.value?.id || !selectedConnectUrl.value || !status.value?.fingerprint) {
		return;
	}
	if (needsNewPassword.value) {
		// pairing needs the password: the dialog offers a new one first
		return;
	}
	if (!has('pairing')) {
		installError.value = t('This server does not offer client pairing.');
		return;
	}

	await fetchInstaller({
		client_id: client.value.id,
		connect_url: selectedConnectUrl.value,
		fingerprint: status.value.fingerprint,
		password: client.value.password ?? '',
	}, status.value.pairing_url, status.value.pairing_builtin === true);
}

onMounted(() => {
	initializeOptions();
});

watch(() => selectedConnectUrl.value, updateInstaller);

onUnmounted(() => {
	client.value = null;
	status.value = null;
	selectedConnectUrl.value = '';
});
defineExpose({ open, close });
</script>

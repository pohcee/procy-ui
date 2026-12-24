<template>
	<!-- The user's own SSH keys. Nobody else can use them, and nobody sees the private half again. -->
	<div
		id="ssh-keys"
		class="scroll-mt-20"
	>
		<AppCard
			flush
			title="SSH keys"
			description="Sign in to your devices as yourself. Only you can use your keys."
		>
			<template #actions>
				<AppButton
					size="sm"
					@click="modal?.openForCreate()"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					Add
				</AppButton>
			</template>

			<p
				v-if="!keys && !error"
				class="px-4 py-8 text-center text-sm text-app-text-3"
			>
				Loading SSH keys…
			</p>
			<div
				v-else-if="!keys"
				class="flex flex-col items-center gap-3 px-4 py-8 text-center"
			>
				<p class="text-sm text-app-text-2">
					Couldn’t load your SSH keys: {{ error }}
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
				v-else-if="keys.length === 0"
				class="flex flex-col items-center gap-1.5 px-4 py-8 text-center"
			>
				<p class="text-sm font-medium text-app-text">
					No SSH keys yet
				</p>
				<p class="max-w-md text-[13px] text-app-text-3">
					With a key, terminals sign you in as yourself, and no password is shared.
				</p>
			</div>
			<ul
				v-else
				class="divide-y divide-app-border-subtle"
			>
				<li
					v-for="key in keys"
					:key="key.id"
					class="flex items-start gap-3 px-4 py-3"
				>
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-2">
							<span class="min-w-0 truncate text-sm font-medium text-app-text">{{ key.name }}</span>
							<span
								v-if="key.default"
								class="rounded-md bg-app-ok-bg px-2 py-0.5 text-xs font-medium text-app-ok"
							>default</span>
							<span
								v-if="key.has_passphrase"
								class="rounded-md bg-app-chip px-2 py-0.5 text-xs font-medium text-app-text-2"
							>passphrase</span>
							<span
								v-if="key.cli && sshKeySigning"
								class="rounded-md bg-app-chip px-2 py-0.5 font-mono text-xs font-medium text-app-text-2"
								title="procy ssh can sign in with this key"
							>procy ssh</span>
						</div>
						<p class="mt-1 truncate font-mono text-xs text-app-text-3">
							{{ key.fingerprint }}
						</p>
						<p class="mt-1 text-xs text-app-text-3">
							{{ loginText(key) }} · {{ key.last_used_at ? `last used ${timeAgo(key.last_used_at)}` : 'never used' }}
						</p>
					</div>
					<SettingsRowActions
						:items="rowActions(key)"
						:label="`Actions for ${key.name}`"
					/>
				</li>
			</ul>
		</AppCard>

		<SshKeyModal
			ref="modal"
			:keys="keys ?? []"
			:other-organizations="otherOrganizations"
			:passphrase-rule="passphraseRule"
			:password-removable="passwordRemovable"
			@saved="load"
		/>
		<Modal
			v-model="deleteOpen"
			title="Delete SSH key?"
			ok-text="Delete"
			cancel-text="Cancel"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				Delete <span class="break-words font-semibold text-app-text">{{ pendingDelete?.name }}</span>{{ otherOrganizations ? ' in this organization' : '' }}?
				You can’t sign in with it any more. Devices keep the public key until you remove it there.
			</p>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import { Copy, Pencil, Plus, Star, Trash2 } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import SshKeyModal from '~/components/settings/SshKeyModal.vue';
import type { PassphraseRule, SshKey } from '~/types';
import { timeAgo } from '~/utils/operatorConsole';
import { loginText, sshKeyErrorMessage } from '~/utils/sshKeys';

defineProps<{ otherOrganizations: boolean; passwordRemovable?: boolean }>();
/** Null until they are loaded. */
const keys = defineModel<SshKey[] | null>('keys', { required: true });
/** See SshKeyOverview. */
const endElsewhere = defineModel<number>('endElsewhere', { required: true });
/** Whether new keys need a passphrase. */
const passphraseRule = defineModel<PassphraseRule>('passphraseRule', { required: true });

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { sshKeySigning } = useCapabilities();
const modal = ref<InstanceType<typeof SshKeyModal> | null>(null);
const error = ref('');

const load = async () => {
	error.value = '';
	try {
		({ keys: keys.value, endElsewhere: endElsewhere.value, passphrase: passphraseRule.value } = await $api.sshKeys.overview());
	}
	catch (e) {
		keys.value = null;
		error.value = sshKeyErrorMessage(e);
	}
};
onMounted(load);

const makeDefault = async (key: SshKey) => {
	try {
		await $api.sshKeys.update(key.id, { name: key.name, username: key.username, default: true });
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn’t change the default: ${sshKeyErrorMessage(e)}` });
	}
};

const deleteOpen = ref(false);
const pendingDelete = ref<SshKey | null>(null);
const confirmDelete = async () => {
	const key = pendingDelete.value;
	deleteOpen.value = false;
	if (!key) return;
	try {
		await $api.sshKeys.delete(key.id);
		snackbar.add({ type: 'success', text: `Deleted ${key.name}` });
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn’t delete the key: ${sshKeyErrorMessage(e)}` });
	}
	await load();
};

const rowActions = (key: SshKey) => [
	{ label: 'Copy public key', icon: Copy, action: () => modal.value?.copyPublic(key.public_key) },
	{ label: 'Edit', icon: Pencil, action: () => modal.value?.openForEdit(key) },
	...(key.default ? [] : [{ label: 'Make default', icon: Star, action: () => makeDefault(key) }]),
	{
		label: 'Delete', icon: Trash2, danger: true, action: () => {
			pendingDelete.value = key;
			deleteOpen.value = true;
		},
	},
];
</script>

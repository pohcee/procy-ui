<template>
	<!-- The SSH keys of a user, for administrators: they can see and remove them, but not use them. -->
	<SettingsDialog
		v-model="isOpen"
		:title="`SSH keys of ${owner}`"
	>
		<p class="text-[13px] text-app-text-2">
			Only {{ owner }} can use these keys. Removing one doesn’t end open terminals, and devices keep its public half.
		</p>
		<div
			v-if="!keys && !error"
			class="py-6 text-center text-sm text-app-text-3"
		>
			Loading SSH keys…
		</div>
		<p
			v-else-if="error"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
		</p>
		<p
			v-else-if="!keys?.length"
			class="rounded-[10px] border border-dashed border-app-border px-3 py-5 text-center text-[13px] text-app-text-3"
		>
			No SSH keys.
		</p>
		<ul
			v-else
			class="divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
		>
			<li
				v-for="key in keys"
				:key="key.id"
				class="flex flex-wrap items-center gap-3 px-3 py-2.5"
			>
				<div class="min-w-0 flex-1 basis-52">
					<p class="break-words text-sm font-medium text-app-text">
						{{ key.name }}
					</p>
					<p class="mt-0.5 break-all font-mono text-xs text-app-text-3">
						{{ key.fingerprint }}
					</p>
					<p class="mt-0.5 text-xs text-app-text-3">
						{{ key.last_used_at ? `Last used ${timeAgo(key.last_used_at)}` : 'Never used' }}
					</p>
				</div>
				<template v-if="confirming === key.id">
					<AppButton
						variant="secondary"
						@click="confirming = null"
					>
						Keep
					</AppButton>
					<AppButton
						variant="danger"
						:disabled="removing"
						@click="remove(key)"
					>
						Remove
					</AppButton>
				</template>
				<AppButton
					v-else
					variant="secondary"
					:aria-label="`Remove ${key.name}`"
					@click="confirming = key.id"
				>
					<Trash2
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</AppButton>
			</li>
		</ul>
		<template #footer>
			<div class="flex-1" />
			<AppButton @click="isOpen = false">
				Done
			</AppButton>
		</template>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import type { SshKeySummary } from '~/types';
import { timeAgo } from '~/utils/operatorConsole';
import { sshKeyErrorMessage } from '~/utils/sshKeys';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const isOpen = ref(false);
const owner = ref('');
const keys = ref<SshKeySummary[] | null>(null);
const error = ref('');
const confirming = ref<number | null>(null);
const removing = ref(false);

const load = async () => {
	const who = owner.value;
	try {
		const list = await $api.sshKeys.listOf(who);
		if (owner.value === who) keys.value = list;
	}
	catch (e) {
		if (owner.value === who) error.value = `Couldn’t load the SSH keys: ${sshKeyErrorMessage(e)}`;
	}
};

const remove = async (key: SshKeySummary) => {
	removing.value = true;
	try {
		await $api.sshKeys.deleteOf(owner.value, key.id);
		snackbar.add({ type: 'success', text: `Removed ${key.name}` });
		confirming.value = null;
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn’t remove the key: ${sshKeyErrorMessage(e)}` });
	}
	finally {
		removing.value = false;
	}
};

const open = (username: string) => {
	owner.value = username;
	keys.value = null;
	error.value = '';
	confirming.value = null;
	isOpen.value = true;
	load();
};
defineExpose({ open });
</script>

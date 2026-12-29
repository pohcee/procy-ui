<template>
	<!-- The SSH keys of a user, for administrators: they can see and remove them, but not use them. -->
	<SettingsDialog
		v-model="isOpen"
		:title="t('SSH keys of {user}', { user: owner })"
	>
		<p class="text-[13px] text-app-text-2">
			{{ t('Only {user} can use these keys.', { user: owner }) }}
			{{ t('Removing one doesn’t end open terminals, and devices keep its public half.') }}
		</p>
		<div
			v-if="!keys && !error"
			class="py-6 text-center text-sm text-app-text-3"
		>
			{{ t('Loading SSH keys…') }}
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
			{{ t('No SSH keys.') }}
		</p>
		<ul
			v-else
			v-list-scroll
			class="divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
		>
			<li
				v-for="key in keys"
				:key="key.id"
				class="flex flex-wrap items-center gap-3 px-3 py-2.5"
			>
				<div class="min-w-0 flex-1 basis-52">
					<p class="truncate text-sm font-medium text-app-text">
						{{ key.name }}
					</p>
					<p class="mt-0.5 truncate font-mono text-xs text-app-text-3">
						{{ key.fingerprint }}
					</p>
					<p class="mt-0.5 text-xs text-app-text-3">
						{{ key.last_used_at ? t('Last used {when}', { when: ago(key.last_used_at) }) : tc('SSH key', 'Never used') }}
					</p>
				</div>
				<template v-if="confirming === key.id">
					<AppButton
						variant="secondary"
						@click="confirming = null"
					>
						{{ t('Keep') }}
					</AppButton>
					<AppButton
						variant="danger"
						:disabled="removing"
						@click="remove(key)"
					>
						{{ t('Remove') }}
					</AppButton>
				</template>
				<AppButton
					v-else
					variant="secondary"
					:aria-label="tc('key', 'Remove {name}', { name: key.name })"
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
				{{ t('Done') }}
			</AppButton>
		</template>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import type { SshKeySummary } from '~/types';
import { ago } from '~/utils/ago';
import { t, tc } from '~/utils/i18n';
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
		if (owner.value === who) error.value = t('Couldn’t load the SSH keys: {message}', { message: sshKeyErrorMessage(e) });
	}
};

const remove = async (key: SshKeySummary) => {
	removing.value = true;
	try {
		await $api.sshKeys.deleteOf(owner.value, key.id);
		snackbar.add({ type: 'success', text: tc('SSH key', 'Removed {name}', { name: key.name }) });
		confirming.value = null;
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t remove the key: {message}', { message: sshKeyErrorMessage(e) }) });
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

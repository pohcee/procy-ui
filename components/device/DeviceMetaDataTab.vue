<template>
	<div class="flex flex-col gap-4">
		<DeviceCredentials
			ref="credentialsCard"
			:client-id="clientId"
			:client-name="clientName"
			:main-type="mainType"
		/>

		<!-- Entries need the vault permission. With the card above, its absence is no error worth showing. -->
		<template v-if="credentials && profileReady && !can('vault')" />
		<!-- Loading -->
		<AppCard v-else-if="state === 'loading'">
			<p class="py-8 text-center text-sm text-app-text-3">
				{{ t('Checking the vault…') }}
			</p>
		</AppCard>

		<!-- Status could not be read (e.g. no permission) -->
		<AppCard v-else-if="state === 'error'">
			<div class="flex flex-col items-center gap-3 px-4 py-10 text-center">
				<p class="text-sm font-medium text-app-text">
					{{ t('Couldn’t read the vault status.') }}
				</p>
				<p class="max-w-md text-[13px] text-app-text-3">
					{{ errorText }}
				</p>
				<AppButton
					variant="secondary"
					@click="load"
				>
					{{ t('Try again') }}
				</AppButton>
			</div>
		</AppCard>

		<!-- Locked or not set up on a server that doesn't unlock the vault by passphrase -->
		<AppCard v-else-if="(state === 'uninitialized' || state === 'locked') && !has('vault_passphrase')">
			<div class="flex flex-col items-center px-4 py-10 text-center">
				<span class="inline-flex h-14 w-14 items-center justify-center rounded-full bg-app-muted text-app-text-2">
					<Lock
						class="h-6 w-6"
						aria-hidden="true"
					/>
				</span>
				<h3 class="mt-4 text-lg font-semibold text-app-text">
					{{ t('The vault isn’t available') }}
				</h3>
				<p class="mt-1.5 max-w-md text-sm text-app-text-3">
					{{ state === 'locked'
						? t('The vault is locked. This server does not unlock it with a passphrase.')
						: t('The vault is not set up. This server does not set it up with a passphrase.') }}
				</p>
			</div>
		</AppCard>

		<!-- Vault not set up yet -->
		<AppCard v-else-if="state === 'uninitialized'">
			<div class="flex flex-col items-center px-4 py-10 text-center">
				<span class="inline-flex h-14 w-14 items-center justify-center rounded-full bg-app-muted text-app-text-2">
					<KeyRound
						class="h-6 w-6"
						aria-hidden="true"
					/>
				</span>
				<h3 class="mt-4 text-lg font-semibold text-app-text">
					{{ t('The vault isn’t set up yet') }}
				</h3>
				<p class="mt-1.5 max-w-md text-sm text-app-text-3">
					{{ t('Set a passphrase in Settings → Vault to start storing metadata and secrets for your devices.') }}
				</p>
				<AppButton
					class="mt-5"
					to="/vault"
				>
					{{ t('Set up the vault') }}
				</AppButton>
			</div>
		</AppCard>

		<!-- Locked: unlock inline -->
		<AppCard v-else-if="state === 'locked'">
			<form
				class="mx-auto flex max-w-sm flex-col items-center px-4 py-8 text-center"
				@submit.prevent="unlock"
			>
				<span class="inline-flex h-14 w-14 items-center justify-center rounded-full bg-app-muted text-app-text-2">
					<Lock
						class="h-6 w-6"
						aria-hidden="true"
					/>
				</span>
				<h3 class="mt-4 text-lg font-semibold text-app-text">
					{{ t('The vault is locked') }}
				</h3>
				<p class="mt-1.5 text-sm text-app-text-3">
					{{ t('Unlock it to see the metadata stored for {device}.', { device: clientName }) }}
				</p>
				<label
					for="meta-unlock-pass"
					class="sr-only"
				>{{ t('Vault passphrase') }}</label>
				<input
					id="meta-unlock-pass"
					v-model="passphrase"
					type="password"
					autocomplete="current-password"
					:placeholder="t('Vault passphrase')"
					class="mt-5 h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 text-sm text-app-text"
				>
				<AppButton
					type="submit"
					class="mt-3 w-full"
					:disabled="!passphrase || unlocking"
				>
					{{ unlocking ? t('Unlocking…') : t('Unlock vault') }}
				</AppButton>
			</form>
		</AppCard>

		<!-- Unlocked: this device's entries -->
		<AppCard
			v-else
			flush
			:title="t('Notes and secrets')"
			:description="t('Stored in the vault for {device}.', { device: clientName })"
		>
			<template #actions>
				<AppButton
					size="sm"
					variant="secondary"
					to="/vault"
				>
					{{ t('All entries') }}
				</AppButton>
				<AppButton
					size="sm"
					@click="itemModal?.openForCreate(clientId)"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Add entry') }}
				</AppButton>
			</template>

			<p
				v-if="itemsLoading"
				class="px-4 py-10 text-center text-sm text-app-text-3"
			>
				{{ t('Loading entries…') }}
			</p>
			<div
				v-else-if="items.length === 0"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
			>
				<p class="text-sm font-medium text-app-text">
					{{ t('Nothing stored for this device yet') }}
				</p>
				<p class="text-[13px] text-app-text-3">
					{{ credentials ? t('Add licence keys or notes that belong to {device}.', { device: clientName }) : t('Add credentials, licence keys or notes that belong to {device}.', { device: clientName }) }}
				</p>
			</div>
			<ul
				v-else
				v-list-scroll
				class="divide-y divide-app-border-subtle"
			>
				<li
					v-for="item in items"
					:key="item.id"
					class="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3"
				>
					<div class="min-w-0 flex-1 basis-56">
						<div class="flex flex-wrap items-center gap-2">
							<span class="font-mono text-[13px] font-medium text-app-text">{{ item.key }}</span>
							<span
								v-if="item.type"
								class="rounded-md bg-app-chip px-2 py-0.5 text-xs font-medium text-app-text-2"
							>{{ item.type }}</span>
						</div>
						<p class="mt-1 text-xs text-app-text-3">
							{{ item.created_by || '—' }} · {{ formatDate(item.updated_at ?? item.created_at) }}
						</p>
					</div>
					<div class="flex min-w-0 flex-[2] basis-64 items-center gap-2">
						<code
							v-if="revealed[item.id] !== undefined"
							class="min-w-0 flex-1 whitespace-pre-wrap break-all rounded-lg bg-app-muted px-2.5 py-1.5 font-mono text-[13px] text-app-text"
						>{{ revealed[item.id] || t('(empty)') }}</code>
						<span
							v-else
							class="flex-1 font-mono text-[13px] tracking-widest text-app-text-4"
							:aria-label="t('Hidden value')"
						>••••••••</span>
						<button
							type="button"
							class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
							:aria-label="revealed[item.id] !== undefined ? t('Hide {key}', { key: item.key }) : t('Show {key}', { key: item.key })"
							@click="toggleReveal(item)"
						>
							<EyeOff
								v-if="revealed[item.id] !== undefined"
								class="h-4 w-4"
								aria-hidden="true"
							/>
							<Eye
								v-else
								class="h-4 w-4"
								aria-hidden="true"
							/>
						</button>
						<button
							type="button"
							class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
							:aria-label="t('Copy {key}', { key: item.key })"
							@click="copyValue(item)"
						>
							<Copy
								class="h-4 w-4"
								aria-hidden="true"
							/>
						</button>
						<SettingsRowActions
							:items="rowActions(item)"
							:label="t('Actions for {name}', { name: item.key })"
						/>
					</div>
				</li>
			</ul>
		</AppCard>

		<VaultItemModal
			ref="itemModal"
			@saved="onEntriesChanged"
		/>
		<Modal
			v-model="deleteOpen"
			:title="t('Delete vault entry?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich
					:text="t('Delete {key} from {device}? This can’t be undone.')"
					:params="{ device: clientName }"
				>
					<template #key>
						<span class="font-mono font-semibold text-app-text">{{ pendingDelete?.key }}</span>
					</template>
				</AppRich>
			</p>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import { intlLocale, t } from '~/utils/i18n';
import { useClipboard } from '@vueuse/core';
import { Copy, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, Trash2 } from 'lucide-vue-next';
import DeviceCredentials from '~/components/device/DeviceCredentials.vue';
import VaultItemModal from '~/components/vault/VaultItemModal.vue';
import type { CredentialType, VaultItem } from '~/types';

const props = defineProps<{
	clientId: string;
	clientName: string;
	mainType: CredentialType;
}>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { copy } = useClipboard();
const { has, credentials } = useCapabilities();
const { can, profileReady } = usePermissions();
const credentialsCard = ref<InstanceType<typeof DeviceCredentials> | null>(null);

type State = 'loading' | 'error' | 'uninitialized' | 'locked' | 'unlocked';
const state = ref<State>('loading');
const errorText = ref('');
const passphrase = ref('');
const unlocking = ref(false);

const items = ref<VaultItem[]>([]);
const itemsLoading = ref(false);
/** Revealed values by entry ID (undefined = hidden). */
const revealed = ref<Record<number, string>>({});

const itemModal = ref<InstanceType<typeof VaultItemModal> | null>(null);
const deleteOpen = ref(false);
const pendingDelete = ref<VaultItem | null>(null);

const apiError = (error: unknown, fallback: string): string => {
	const err = error as { data?: { errors?: { title?: string; detail?: string }[] } } | null;
	const first = err?.data?.errors?.[0];
	return first?.detail || first?.title || fallback;
};

const loadItems = async () => {
	itemsLoading.value = true;
	revealed.value = {};
	try {
		const response = await $api.vault.listItems();
		items.value = (response.data ?? [])
			.filter(item => item.client_id === props.clientId)
			.sort((a, b) => a.key.localeCompare(b.key));
	}
	catch (error) {
		snackbar.add({ type: 'error', text: apiError(error, t('Failed to load vault entries')) });
	}
	finally {
		itemsLoading.value = false;
	}
};

/** An entry was added, changed or deleted: it may have been ssh-user, which the credentials card offers to move. */
const onEntriesChanged = async () => {
	void credentialsCard.value?.loadLegacy();
	await loadItems();
};

const load = async () => {
	state.value = 'loading';
	try {
		const status = await $api.vault.status();
		if (status.init === 'uninitialized') {
			state.value = 'uninitialized';
		}
		else if (status.status === 'unlocked') {
			state.value = 'unlocked';
			await loadItems();
		}
		else {
			state.value = 'locked';
		}
	}
	catch (error) {
		errorText.value = apiError(error, t('The server didn’t return the vault status.'));
		state.value = 'error';
	}
};

const unlock = async () => {
	if (!passphrase.value) return;
	unlocking.value = true;
	try {
		await $api.vault.unlock(passphrase.value);
		passphrase.value = '';
		snackbar.add({ type: 'success', text: t('Vault unlocked') });
		void credentialsCard.value?.loadLegacy();
		await load();
	}
	catch (error) {
		snackbar.add({ type: 'error', text: apiError(error, t('Failed to unlock the vault. Check the passphrase.')) });
	}
	finally {
		unlocking.value = false;
	}
};

const fetchValue = async (item: VaultItem): Promise<string | null> => {
	try {
		const { data } = await $api.vault.showItem(item.id);
		return data.value ?? '';
	}
	catch (error) {
		snackbar.add({ type: 'error', text: apiError(error, t('Failed to read {key}', { key: item.key })) });
		return null;
	}
};

const toggleReveal = async (item: VaultItem) => {
	if (revealed.value[item.id] !== undefined) {
		revealed.value = Object.fromEntries(
			Object.entries(revealed.value).filter(([id]) => Number(id) !== item.id),
		);
		return;
	}
	const value = await fetchValue(item);
	if (value !== null) revealed.value = { ...revealed.value, [item.id]: value };
};

const copyValue = async (item: VaultItem) => {
	const value = revealed.value[item.id] ?? await fetchValue(item);
	if (value === null) return;
	await copy(value);
	snackbar.add({ type: 'success', text: t('{key} copied', { key: item.key }) });
};

const confirmDelete = async () => {
	if (!pendingDelete.value) return;
	try {
		await $api.vault.deleteItem(pendingDelete.value.id);
		snackbar.add({ type: 'success', text: t('Vault entry deleted') });
		deleteOpen.value = false;
		await onEntriesChanged();
	}
	catch (error) {
		snackbar.add({ type: 'error', text: apiError(error, t('Failed to delete the entry')) });
	}
};

const rowActions = (item: VaultItem) => [
	{ label: t('Edit'), icon: Pencil, action: () => itemModal.value?.openForEdit(item) },
	{
		label: t('Delete'),
		icon: Trash2,
		danger: true,
		action: () => {
			pendingDelete.value = item;
			deleteOpen.value = true;
		},
	},
];

const formatDate = (value: string | Date | null | undefined) => {
	if (!value) return '—';
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' });
};

onMounted(load);
watch(() => props.clientId, load);
</script>

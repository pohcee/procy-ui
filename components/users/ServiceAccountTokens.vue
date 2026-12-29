<template>
	<!-- A service account's API tokens (administrators): it never signs in, so it can't manage them itself. -->
	<SettingsDialog
		v-model="isOpen"
		:title="t('API tokens of {user}', { user: owner ?? '' })"
		@close="close"
	>
		<p class="text-[13px] text-app-text-2">
			<AppRich :text="t('A service account never signs in. Jobs send one of its tokens with basic authentication as {format}.')">
				<template #format>
					<code class="font-mono text-app-text">{{ owner }}:&lt;token&gt;</code>
				</template>
			</AppRich>
			{{ t('To rotate, create a new token, switch the job to it, then revoke the old one.') }}
		</p>

		<div
			v-if="loading && !tokens"
			class="py-6 text-center text-sm text-app-text-3"
		>
			{{ t('Loading tokens…') }}
		</div>
		<p
			v-else-if="error"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
		</p>
		<p
			v-else-if="!tokens?.length"
			class="rounded-[10px] border border-dashed border-app-border px-3 py-5 text-center text-[13px] text-app-text-3"
		>
			{{ t('No tokens yet. Create one for the job that uses this account.') }}
		</p>
		<ul
			v-else
			v-list-scroll
			class="divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
		>
			<li
				v-for="token in tokens"
				:key="token.prefix"
				class="flex items-center gap-3 px-3 py-2.5"
			>
				<div class="min-w-0 flex-1">
					<div class="flex flex-wrap items-center gap-2">
						<span class="truncate text-sm font-medium text-app-text">{{ token.name }}</span>
						<span class="st-chip font-mono">{{ token.scope }}</span>
					</div>
					<p class="mt-0.5 text-xs text-app-text-3">
						<span class="font-mono">{{ token.prefix }}</span> · {{ expiryText(token.expires_at) }}
					</p>
				</div>
				<template v-if="confirming === token.prefix">
					<AppButton
						variant="secondary"
						@click="confirming = null"
					>
						{{ t('Keep') }}
					</AppButton>
					<AppButton
						variant="danger"
						:disabled="revoking"
						@click="revoke(token)"
					>
						{{ t('Revoke') }}
					</AppButton>
				</template>
				<AppButton
					v-else
					variant="secondary"
					:aria-label="t('Revoke {name}', { name: token.name })"
					@click="confirming = token.prefix"
				>
					<Trash2
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</AppButton>
			</li>
		</ul>

		<template #footer>
			<AppButton
				variant="secondary"
				@click="tokenModal?.openForCreate()"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('New token') }}
			</AppButton>
			<div class="flex-1" />
			<AppButton @click="close">
				{{ t('Done') }}
			</AppButton>
		</template>
	</SettingsDialog>
	<ApiTokenModal
		ref="tokenModal"
		:owner="owner ?? undefined"
		@saved="load"
	/>
</template>

<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next';
import ApiTokenModal from '~/components/custom/ApiTokenModal.vue';
import type { APIToken } from '~/types';
import { t } from '~/utils/i18n';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const isOpen = ref(false);
const owner = ref<string | null>(null);
const tokens = ref<APIToken[] | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const confirming = ref<string | null>(null);
const revoking = ref(false);
const tokenModal = ref<InstanceType<typeof ApiTokenModal> | null>(null);

const load = async () => {
	if (!owner.value) return;
	const who = owner.value;
	loading.value = true;
	error.value = null;
	try {
		const res = await $api.users.tokens(who);
		if (owner.value === who) tokens.value = res.data ?? [];
	}
	catch (e) {
		if (owner.value === who) error.value = t('Couldn\'t load the tokens: {message}', { message: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
};

const expiryText = (value: Date | string | null | undefined): string => {
	if (!value) return t('never expires');
	const d = new Date(value);
	if (Number.isNaN(d.getTime())) return '';
	const day = d.toISOString().slice(0, 10);
	return d.getTime() < Date.now() ? t('expired {date}', { date: day }) : t('expires {date}', { date: day });
};

const revoke = async (token: APIToken) => {
	if (!owner.value) return;
	revoking.value = true;
	try {
		await $api.users.deleteToken(owner.value, token.prefix);
		snackbar.add({ type: 'success', text: t('Revoked {name}', { name: token.name }) });
		confirming.value = null;
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn\'t revoke the token: {message}', { message: apiErrorMessage(e) }) });
	}
	finally {
		revoking.value = false;
	}
};

/** Opens the tokens of the service account username; create: start with a new token. */
const open = (username: string, create = false) => {
	owner.value = username;
	tokens.value = null;
	confirming.value = null;
	isOpen.value = true;
	load();
	if (create) nextTick(() => tokenModal.value?.openForCreate());
};

const close = () => {
	isOpen.value = false;
};

defineExpose({ open });
</script>

<template>
	<!--
		An administrator's view of a user's linked sign-in identities, each unlinked on its own
		(DELETE /users/{id}/oidc-identity?provider=). Older servers have no list: open() unlinks at once, as before.
	-->
	<Modal
		v-model="isOpen"
		:title="t('Ways to sign in of {user}', { user: username })"
		:ok-text="t('Done')"
		@ok="isOpen = false"
	>
		<div class="flex flex-col gap-3">
			<p class="text-sm text-app-text-2">
				{{ t('Unlink an account when it no longer belongs to this person, for example after their organization moved to another directory.') }}
				{{ t('Their next sign-in with that provider links an account again.') }}
			</p>
			<p
				v-if="loading"
				class="text-sm text-app-text-3"
				role="status"
			>
				{{ t('Loading…') }}
			</p>
			<p
				v-else-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
			<LinkedIdentities
				v-else
				:identities="identities"
				:busy="busy"
				can-unlink
				@unlink="unlink"
			/>
			<!-- An identity of a provider no longer configured can only go with all the others. -->
			<div
				v-if="!loading && identities.some(i => !i.provider)"
				class="flex flex-col gap-2 text-[13px] text-app-text-3"
			>
				<p>{{ t('An account of a provider this server no longer offers can only be unlinked together with all the others.') }}</p>
				<div>
					<AppButton
						variant="secondary"
						:disabled="busy !== ''"
						@click="unlinkEverything"
					>
						{{ t('Unlink all sign-in accounts') }}
					</AppButton>
				</div>
			</div>
		</div>
	</Modal>
</template>

<script setup lang="ts">
import Modal from '~/components/Modal.vue';
import LinkedIdentities from '~/components/users/LinkedIdentities.vue';
import { t } from '~/utils/i18n';
import type { OidcIdentity } from '~/utils/oidc';

const emit = defineEmits<{ (e: 'changed'): void }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { ssoName } = useSignInProviders();

const isOpen = ref(false);
const username = ref('');
const identities = ref<OidcIdentity[]>([]);
const loading = ref(false);
const error = ref('');
const busy = ref('');

/** The server before per-provider identities: unlink all at once, as before. */
const unlinkAll = async (user: string) => {
	const name = ssoName.value;
	try {
		await $api.users.unlinkOidc(user);
		snackbar.add({ type: 'success', text: t('Unlinked the {name} account of {user}. Their next {name} sign-in links one again.', { name, user }) });
		emit('changed');
	}
	catch (e) {
		const message = apiErrorTitle(e);
		snackbar.add({ type: 'error', text: message
			? t('Couldn\'t unlink the {name} account: {message}', { name, message })
			: t('Couldn\'t unlink the {name} account', { name }) });
	}
};

const open = async (user: string) => {
	username.value = user;
	identities.value = [];
	error.value = '';
	loading.value = true;
	let list: OidcIdentity[] | null;
	try {
		// An older server doesn't list identities (its status says so): unlink them all, without a 404 first.
		list = useStatusStore().isEnabled('oidc_identities') ? await $api.users.oidcIdentities(user) : null;
	}
	catch (e) {
		list = [];
		error.value = t('Couldn\'t load the sign-in accounts: {message}', { message: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
	if (list === null) {
		await unlinkAll(user);
		return;
	}
	identities.value = list;
	isOpen.value = true;
};

const unlink = async (identity: OidcIdentity) => {
	busy.value = identity.provider;
	try {
		await $api.users.unlinkOidc(username.value, identity.provider);
		identities.value = identities.value.filter(i => i.provider !== identity.provider);
		snackbar.add({ type: 'success', text: t('Unlinked the {name} account of {user}. Their next {name} sign-in links one again.', { name: identity.providerLabel, user: username.value }) });
		emit('changed');
	}
	catch (e) {
		const message = apiErrorTitle(e);
		snackbar.add({ type: 'error', text: message
			? t('Couldn\'t unlink the {name} account: {message}', { name: identity.providerLabel, message })
			: t('Couldn\'t unlink the {name} account', { name: identity.providerLabel }) });
	}
	finally {
		busy.value = '';
	}
};

const unlinkEverything = async () => {
	busy.value = '*';
	try {
		await $api.users.unlinkOidc(username.value);
		identities.value = [];
		snackbar.add({ type: 'success', text: t('Unlinked every sign-in account of {user}.', { user: username.value }) });
		emit('changed');
	}
	catch (e) {
		const message = apiErrorTitle(e);
		snackbar.add({ type: 'error', text: message
			? t('Couldn\'t unlink the sign-in accounts: {message}', { message })
			: t('Couldn\'t unlink the sign-in accounts') });
	}
	finally {
		busy.value = '';
	}
};

defineExpose({ open });
</script>

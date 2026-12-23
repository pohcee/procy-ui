<!--
	The end of a sign-in with a provider: the server's callback sends the browser here with a one-time sign-in code
	(#code=…&return_to=…), the reason it failed (#error=…&error_description=…), or the end of a Microsoft
	administrator's approval (#admin_consent=granted|failed); newer servers add &provider=<id>. Newer servers also
	ask for a code sent to the email address (#confirm=<token>&email=…, or &needs_email=1 for an address typed here) and end connecting another provider to the
	signed-in account here (#connect=<code>&return_to=…, or #error=…&connect=1): never a sign-in.
-->
<template>
	<OidcEmailConfirm
		v-if="confirm"
		:token="confirm.token"
		:email="confirm.email"
		:needs-email="confirm.needsEmail"
		:provider-label="providerLabel"
		restart-to="/auth"
	/>
	<SignupLinkResult
		v-else-if="connecting"
		:state="connectFailure ? 'error' : 'working'"
		:title="`Connecting ${providerLabel} didn’t work`"
		working-text="Connecting the account…"
	>
		{{ connectFailure }}
		<template #actions>
			<AppButton
				v-if="connectNeedsSignIn"
				:to="`/auth?next=${encodeURIComponent(CONNECT_RETURN_TO)}`"
			>
				Sign in
			</AppButton>
			<AppButton
				v-else
				:to="CONNECT_RETURN_TO"
			>
				Back to your profile
			</AppButton>
		</template>
	</SignupLinkResult>
	<LoginOrgPicker
		v-else-if="orgChoices"
		:organizations="orgChoices"
		:loading="loading"
		:errors="errors"
		@pick="pickOrg"
		@cancel="backToSignIn"
	/>
	<SignupLinkResult
		v-else-if="consent"
		:state="consent.granted ? 'done' : 'error'"
		:title="consent.granted ? 'Procy is approved' : 'Procy wasn’t approved'"
		working-text=""
	>
		<template v-if="consent.granted">
			Your organization approved Procy in Microsoft Entra. Everyone in it can sign in with {{ providerLabel }} now.
		</template>
		<template v-else>
			The approval in Microsoft Entra didn’t finish, so people in your organization can’t sign in with
			{{ providerLabel }} yet. An administrator of your organization can try again.
		</template>
		<template #actions>
			<AppButton to="/auth">
				{{ consent.granted ? 'Sign in' : 'Back to sign in' }}
			</AppButton>
		</template>
	</SignupLinkResult>
	<SignupLinkResult
		v-else
		:state="failure ? 'error' : 'working'"
		:title="`Signing in with ${providerLabel} didn’t work`"
		working-text="Signing you in…"
	>
		{{ failure }}
		<template #actions>
			<AdminConsentLink
				v-if="consentHref"
				:href="consentHref"
			/>
			<AppButton to="/auth">
				Back to sign in
			</AppButton>
		</template>
	</SignupLinkResult>
</template>

<script setup lang="ts">
import LoginOrgPicker from '~/components/LoginOrgPicker.vue';
import AdminConsentLink from '~/components/signup/AdminConsentLink.vue';
import OidcEmailConfirm from '~/components/signup/OidcEmailConfirm.vue';
import SignupLinkResult from '~/components/signup/SignupLinkResult.vue';
import { apiBaseUrl } from '~/utils/apiBase';
import { httpStatusOf } from '~/utils/apiStatus';
import { readAuthToken } from '~/utils/authToken';
import {
	adminConsentHref, adminConsentProvider, CONNECT_RETURN_TO, connectedMessage, connectFinishErrorMessage, firstApiError, lifetimeParam,
	OIDC_LIFETIME_KEY, oidcConnectErrorMessage, oidcErrorMessage, parseConnectedIdentity, parseOidcFragment, type OidcFragment,
} from '~/utils/oidc';

definePageMeta({ layout: 'auth' });
// The sign-in code is in the fragment (never sent to a server); still, no referrer for the pages linked from here.
useHead({ title: 'Signing in', meta: [{ name: 'referrer', content: 'no-referrer' }] });

const store = useTokenStore();
const { orgChoices, loading, errors } = storeToRefs(store);
const router = useRouter();
const config = useRuntimeConfig();
const signInProviders = useSignInProviders();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const failure = ref('');
const fragment = ref<OidcFragment>({ kind: 'none' });
let code = '';
let returnTo = '/dashboard';
let lifetime: string | null = null;

/** The fragment's provider (only looked up in GET /auth/provider), else the first one, else "single sign-on". */
const providerId = computed(() => (fragment.value.kind === 'none' ? '' : fragment.value.provider));
const providerLabel = computed(() => signInProviders.nameFor(providerId.value));
const consent = computed(() => (fragment.value.kind === 'admin_consent' ? fragment.value : null));
const confirm = computed(() => (fragment.value.kind === 'confirm' ? fragment.value : null));
const connecting = computed(() => fragment.value.kind === 'connect' || fragment.value.kind === 'connect_error');
const connectFailure = ref('');
/** Back from connecting an account, but this browser has no session (any more). */
const connectNeedsSignIn = ref(false);

/** Microsoft asked for an administrator's approval: the link to forward, for a Microsoft provider of the list only. */
const consentHref = computed(() => {
	if (fragment.value.kind !== 'error' || fragment.value.reason !== 'admin_consent_required') return null;
	try {
		return adminConsentHref(apiBaseUrl(config.public.apiUrl), adminConsentProvider(signInProviders.providers.value, providerId.value));
	}
	catch {
		return null;
	}
});

// The "remember me" choice of the sign-in page, kept in this tab across the round trip to the provider.
const takeLifetime = (): string | null => {
	try {
		const value = sessionStorage.getItem(OIDC_LIFETIME_KEY);
		sessionStorage.removeItem(OIDC_LIFETIME_KEY);
		return lifetimeParam(value);
	}
	catch {
		return null;
	}
};

const exchange = async (organization?: string) => {
	const ok = await store.exchangeOidcCode(code, organization, lifetime);
	if (ok) {
		await router.replace(returnTo);
		return;
	}
	// Several organizations: the picker shows (and shows a refused pick's error itself).
	if (!store.orgChoices) failure.value = errors.value[0] || `Signing in with ${providerLabel.value} failed. Please try again.`;
};

const pickOrg = (organization: string) => exchange(organization);

/** Links the provider's identity to the signed-in account (POST /me/oidc-connect/finish), then goes back. */
const finishConnect = async (connectCode: string, to: string) => {
	if (!readAuthToken()) {
		connectNeedsSignIn.value = true;
		connectFailure.value = 'Sign in, then connect the account from your profile.';
		return;
	}
	try {
		const identity = parseConnectedIdentity(await $api.profile.oidcConnectFinish(connectCode));
		const name = identity?.providerLabel || providerLabel.value;
		snackbar.add({ type: 'success', text: connectedMessage(name, identity?.email ?? '') });
		await router.replace(to);
	}
	catch (e: unknown) {
		connectFailure.value = connectFinishErrorMessage(httpStatusOf(e), firstApiError(e).code, providerLabel.value);
	}
};

const backToSignIn = async () => {
	store.cancelOrgChoice();
	await router.replace('/auth');
};

onMounted(async () => {
	const f = parseOidcFragment(window.location.hash);
	fragment.value = f;
	// The one-time code must not stay in the address bar or the history.
	history.replaceState(history.state, '', `${location.pathname}${location.search}`);
	store.cancelOrgChoice();
	if (f.kind === 'code') {
		code = f.code;
		returnTo = f.returnTo;
		lifetime = takeLifetime();
		await exchange();
		return;
	}
	// The texts name the provider: its label comes from GET /auth/provider.
	await signInProviders.load();
	if (f.kind === 'connect') {
		await finishConnect(f.code, f.returnTo);
		return;
	}
	if (f.kind === 'connect_error') {
		connectFailure.value = oidcConnectErrorMessage(f.reason, f.description, providerLabel.value);
		return;
	}
	if (f.kind === 'error') {
		failure.value = oidcErrorMessage(f.reason, f.description, providerLabel.value);
		return;
	}
	if (f.kind === 'none') {
		failure.value = 'This page finishes a sign-in, but no sign-in code came with it. Please sign in again.';
	}
});
</script>

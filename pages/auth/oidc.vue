<!--
	The end of a sign-in with a provider: the server's callback sends the browser here with a one-time sign-in code
	(#code=…&return_to=…), the reason it failed (#error=…&error_description=…), or the end of a Microsoft
	administrator's approval (#admin_consent=granted|failed); newer servers add &provider=<id>. Newer servers also
	ask for a code sent to the email address (#confirm=<token>: the page asks the server who is signing in) and end
	connecting another provider to the signed-in account here (#connect=<code>&return_to=…, or #error=…&connect=1):
	never a sign-in. A connection is never finished from the fragment: the page shows the account the server says it
	would add (POST /me/oidc-connect/pending) and only the "Connect" click finishes it.
-->
<template>
	<OidcEmailConfirm
		v-if="confirm"
		:token="confirm.token"
		restart-to="/auth"
	/>
	<div
		v-else-if="connecting && pendingAccount && !connectFailure"
		class="flex w-full flex-col gap-6 rounded-2xl border border-app-border bg-app-surface p-6 shadow-xs sm:p-8"
	>
		<div>
			<span
				class="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-app-blue-bg text-app-blue"
				aria-hidden="true"
			>
				<Link2 class="h-6 w-6" />
			</span>
			<h1 class="text-2xl font-bold tracking-tight text-app-text">
				{{ t('Add this way to sign in?') }}
			</h1>
			<p
				class="mt-1.5 text-sm text-app-text-2"
				data-testid="oidc-connect-question"
			>
				{{ connectQuestion(pendingAccount, connectUsername) }}
			</p>
			<p class="mt-1.5 text-sm text-app-text-3">
				{{ connectUsername ? t('Once added, signing in with that account opens {user}. Add it only if it is yours.', { user: connectUsername }) : t('Once added, signing in with that account opens this Procy user. Add it only if it is yours.') }}
			</p>
		</div>
		<!-- Another address than the login: it may be someone else's user here (or another person's account). -->
		<div
			v-if="otherAddress"
			class="flex flex-col gap-3 rounded-[10px] border border-app-warn/30 bg-app-warn-bg p-3 text-[13px] text-app-warn"
			role="note"
		>
			<span>
				<AppRich
					:text="t('This account’s address is {address}, not {login}. Signing in with it will open {user}, not a Procy user of {other}.')"
					:params="{ user: connectUsername, other: otherAddress }"
				>
					<template #address>
						<span class="font-semibold">{{ otherAddress }}</span>
					</template>
					<template #login>
						<span class="font-semibold">{{ connectUsername }}</span>
					</template>
				</AppRich>
			</span>
			<label class="flex cursor-pointer items-start gap-2.5 text-app-text">
				<input
					v-model="otherAddressOk"
					type="checkbox"
					class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
				>
				<span>{{ t('Both addresses are mine, and I want this account to open {user}.', { user: connectUsername }) }}</span>
			</label>
		</div>
		<div class="flex flex-col gap-3">
			<AppButton
				:disabled="connectBusy || (!!otherAddress && !otherAddressOk)"
				@click="confirmConnect"
			>
				{{ connectBusy ? t('Adding…') : t('Add') }}
			</AppButton>
			<AppButton
				variant="ghost"
				:disabled="connectBusy"
				@click="cancelConnect"
			>
				{{ t('Cancel') }}
			</AppButton>
		</div>
	</div>
	<SignupLinkResult
		v-else-if="connecting"
		:state="connectFailure ? 'error' : 'working'"
		:title="t('Adding your {provider} account didn’t work', { provider: shownProvider })"
		:working-text="t('Checking the account…')"
	>
		{{ connectFailure }}
		<template #actions>
			<AppButton
				v-if="connectNeedsSignIn"
				@click="signInAgain"
			>
				{{ t('Sign in again') }}
			</AppButton>
			<AppButton
				:variant="connectNeedsSignIn ? 'ghost' : 'primary'"
				:to="connectReturnTo"
			>
				{{ t('Back to your profile') }}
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
		:title="consent.granted ? t('Procy is approved') : t('Procy wasn’t approved')"
		working-text=""
	>
		<template v-if="consent.granted">
			{{ t('Your organization approved Procy in Microsoft Entra. Everyone in it can sign in with {provider} now.', { provider: shownProvider }) }}
		</template>
		<template v-else>
			{{ t('The approval in Microsoft Entra didn’t finish, so people in your organization can’t sign in with {provider} yet. An administrator of your organization can try again.', { provider: shownProvider }) }}
		</template>
		<template #actions>
			<AppButton to="/auth">
				{{ consent.granted ? t('Sign in') : t('Back to sign in') }}
			</AppButton>
		</template>
	</SignupLinkResult>
	<SignupLinkResult
		v-else
		:state="failure ? 'error' : 'working'"
		:title="t('Signing in with {provider} didn’t work', { provider: shownProvider })"
		:working-text="t('Signing you in…')"
	>
		{{ failure }}
		<template #actions>
			<AdminConsentLink
				v-if="consentHref"
				:href="consentHref"
			/>
			<AppButton to="/auth">
				{{ t('Back to sign in') }}
			</AppButton>
		</template>
	</SignupLinkResult>
</template>

<script setup lang="ts">
import { Link2 } from 'lucide-vue-next';
import LoginOrgPicker from '~/components/LoginOrgPicker.vue';
import AdminConsentLink from '~/components/signup/AdminConsentLink.vue';
import OidcEmailConfirm from '~/components/signup/OidcEmailConfirm.vue';
import SignupLinkResult from '~/components/signup/SignupLinkResult.vue';
import AppRich from '~/components/app/AppRich.vue';
import { apiBaseUrl } from '~/utils/apiBase';
import { readAuthToken } from '~/utils/authToken';
import {
	adminConsentHref, adminConsentProvider, CONNECT_RETURN_TO, connectedMessage, lifetimeParam, OIDC_LIFETIME_KEY, oidcConnectErrorMessage,
	oidcErrorMessage, oidcFailedMessage, parseOidcFragment, shownProviderName, type OidcFragment,
} from '~/utils/oidc';
import { t } from '~/utils/i18n';
import { connectAddressMismatch, connectQuestion, finishConnect, loadPendingConnect, type ConnectFailure, type ProviderAccount } from '~/utils/oidcAccount';

definePageMeta({ layout: 'auth' });
// The sign-in code is in the fragment (never sent to a server); still, no referrer for the pages linked from here.
useHead({ title: () => t('Signing in'), meta: [{ name: 'referrer', content: 'no-referrer' }] });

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

/**
 * The fragment's provider (only looked up in GET /auth/provider, for the texts of errors), else the first one, else
 * "single sign-on". A confirmation's provider comes from the server only.
 */
const providerId = computed(() => (fragment.value.kind === 'none' || fragment.value.kind === 'confirm' ? '' : fragment.value.provider));
const providerLabel = computed(() => signInProviders.nameFor(providerId.value));
/** The provider's name in the texts ("single sign-on" in the language). */
const shownProvider = computed(() => shownProviderName(providerLabel.value));
const consent = computed(() => (fragment.value.kind === 'admin_consent' ? fragment.value : null));
const confirm = computed(() => (fragment.value.kind === 'confirm' ? fragment.value : null));
const connecting = computed(() => fragment.value.kind === 'connect' || fragment.value.kind === 'connect_error');
const connectFailure = ref('');
/** Only signing in again helps: no session here (any more), or not a recent sign-in on this website. */
const connectNeedsSignIn = ref(false);
/** The account the server says the connection would add: shown for the person to agree to, or not. */
const pendingAccount = ref<ProviderAccount | null>(null);
const connectUsername = ref('');
const connectBusy = ref(false);
/** The account's address when it isn't the login; the person confirms that both are theirs. */
const otherAddress = computed(() => (pendingAccount.value ? connectAddressMismatch(pendingAccount.value, connectUsername.value) : ''));
const otherAddressOk = ref(false);
const connectReturnTo = ref(CONNECT_RETURN_TO);
let connectCode = '';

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
	if (!store.orgChoices) failure.value = errors.value[0] || oidcFailedMessage(providerLabel.value);
};

const pickOrg = (organization: string) => exchange(organization);

const connectRefused = (failure: ConnectFailure) => {
	connectFailure.value = failure.message;
	connectNeedsSignIn.value = failure.signIn;
};

/** Asks the server which account the connection would add (POST /me/oidc-connect/pending). Connects nothing. */
const reviewConnect = async () => {
	if (!readAuthToken()) {
		connectRefused({ message: t('Sign in, then connect the account from your profile.'), signIn: true });
		return;
	}
	const profile = useProfile();
	const [result] = await Promise.all([loadPendingConnect($api.profile, connectCode, providerLabel.value), profile.ensureProfile()]);
	if (result.kind === 'failed') {
		connectRefused(result.failure);
		return;
	}
	connectUsername.value = profile.profile?.username ?? '';
	pendingAccount.value = result.account;
};

/** The person clicked "Connect": links the identity to the signed-in account (POST /me/oidc-connect/finish). */
const confirmConnect = async () => {
	if (connectBusy.value || !pendingAccount.value || (otherAddress.value && !otherAddressOk.value)) return;
	connectBusy.value = true;
	try {
		const result = await finishConnect($api.profile, connectCode, pendingAccount.value.providerLabel);
		if (result.kind === 'failed') {
			connectRefused(result.failure);
			return;
		}
		const name = result.identity?.providerLabel || pendingAccount.value.providerLabel;
		snackbar.add({ type: 'success', text: connectedMessage(name, result.identity?.email ?? '') });
		await router.replace(connectReturnTo.value);
	}
	finally {
		connectBusy.value = false;
	}
};

const cancelConnect = () => router.replace(connectReturnTo.value);

const signInAgain = async () => {
	await store.logOut();
	await navigateTo(`/auth?next=${encodeURIComponent(connectReturnTo.value)}`);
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
		connectCode = f.code;
		connectReturnTo.value = f.returnTo;
		await reviewConnect();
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
		failure.value = t('This page finishes a sign-in, but no sign-in code came with it. Please sign in again.');
	}
});
</script>

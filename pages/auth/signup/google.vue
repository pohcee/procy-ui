<!--
	The end of a signup with a provider (Google, Microsoft, …; the path keeps its first name): the server's callback
	sends the browser here with #status=awaiting_approval|completed (and the organization's name and the email) or
	#error=…&error_description=…; newer servers add &provider=<id>, and ask for a code sent to the email address when
	the provider didn't vouch for it (#confirm=<token>&email=…).
-->
<template>
	<div class="flex w-full flex-col gap-4">
		<PreviewNotice
			v-if="outcome.kind === 'awaiting_approval'"
			compact
		/>
		<OidcEmailConfirm
			v-if="outcome.kind === 'confirm'"
			:token="outcome.token"
			:email="outcome.email"
			:provider-label="providerLabel"
			restart-to="/signup"
		/>
		<SignupLinkResult
			v-else
			:state="state"
			:title="title"
			working-text="Finishing your signup…"
		>
			<template v-if="outcome.kind === 'awaiting_approval'">
				Thanks! We’ll review
				<span class="font-medium text-app-text">{{ outcome.organizationName || 'your organization' }}</span> and email
				<span class="font-medium text-app-text">{{ outcome.email || 'you' }}</span> when it’s ready. {{ providerLabel }} already
				confirmed the address, so there is no link to open.
			</template>
			<template v-else-if="outcome.kind === 'completed'">
				<span class="font-medium text-app-text">{{ outcome.organizationName || 'Your organization' }}</span> is ready.
				Sign in with the same {{ providerLabel }} account<template v-if="outcome.email">
					(<span class="font-medium text-app-text">{{ outcome.email }}</span>)
				</template>
				to start adding devices.
			</template>
			<template v-else-if="outcome.kind === 'error'">
				{{ googleSignupErrorMessage(outcome.reason, outcome.description, providerLabel) }}
			</template>
			<template v-else>
				This page finishes a signup with {{ providerLabel }}, but no result came with it. Start the signup again.
			</template>

			<template #actions>
				<template v-if="outcome.kind === 'completed'">
					<a
						:href="loginHref"
						class="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[10px] border border-app-border-strong bg-app-surface px-4 text-sm font-semibold text-app-text transition-colors hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					>
						<ProviderLogo :type="provider?.type ?? 'google'" />{{ provider?.buttonLabel ?? 'Sign in with Google' }}
					</a>
					<AppButton
						to="/auth"
						variant="ghost"
					>
						Go to sign in
					</AppButton>
				</template>
				<template v-else-if="outcome.kind === 'awaiting_approval'">
					<AppButton
						to="/"
						variant="secondary"
					>
						Back to home
					</AppButton>
				</template>
				<template v-else-if="outcome.kind === 'error' && outcome.reason === 'account_exists'">
					<AppButton to="/auth">
						Go to sign in
					</AppButton>
					<AppButton
						to="/signup"
						variant="ghost"
					>
						Back to signup
					</AppButton>
				</template>
				<template v-else>
					<AdminConsentLink
						v-if="consentHref"
						:href="consentHref"
					/>
					<AppButton
						v-if="outcome.kind !== 'pending'"
						to="/signup"
					>
						Back to signup
					</AppButton>
				</template>
			</template>
		</SignupLinkResult>
	</div>
</template>

<script setup lang="ts">
import PreviewNotice from '~/components/PreviewNotice.vue';
import ProviderLogo from '~/components/ProviderLogo.vue';
import AdminConsentLink from '~/components/signup/AdminConsentLink.vue';
import OidcEmailConfirm from '~/components/signup/OidcEmailConfirm.vue';
import SignupLinkResult from '~/components/signup/SignupLinkResult.vue';
import { apiBaseUrl } from '~/utils/apiBase';
import { adminConsentHref, adminConsentProvider, DEFAULT_OIDC_LOGIN_URL, googleSignupErrorMessage, oidcLoginHref, parseGoogleSignupFragment, providerName, type GoogleSignupFragment } from '~/utils/oidc';

definePageMeta({ layout: 'auth' });
// The fragment names the email address: no referrer for the pages linked from here.
useHead({ title: 'Sign up', meta: [{ name: 'referrer', content: 'no-referrer' }] });

const runtimeConfig = useRuntimeConfig();
const signInProviders = useSignInProviders();

/** pending: before the fragment is read (the page is prerendered, the fragment exists only in the browser). */
const outcome = ref<GoogleSignupFragment | { kind: 'pending' }>({ kind: 'pending' });

onMounted(() => {
	outcome.value = parseGoogleSignupFragment(window.location.hash);
	// Keep the email address out of the address bar and the history.
	history.replaceState(history.state, '', `${location.pathname}${location.search}`);
});

const state = computed(() => {
	switch (outcome.value.kind) {
		case 'pending': return 'working';
		case 'awaiting_approval': return 'waiting';
		case 'completed': return 'done';
		default: return 'error';
	}
});

/** The provider the fragment names (looked up in GET /auth/provider), else the first one; null while unknown. */
const fragmentProvider = computed(() => (outcome.value.kind === 'pending' || outcome.value.kind === 'none' ? '' : outcome.value.provider));
const provider = computed(() => signInProviders.byId(fragmentProvider.value));
/** Older servers, or the list not loaded: "Google", as before. */
const providerLabel = computed(() => (provider.value ? providerName(provider.value) : 'Google'));

const title = computed(() => {
	switch (outcome.value.kind) {
		case 'awaiting_approval': return 'Thanks for signing up';
		case 'completed': return 'Your organization is ready';
		case 'error': return outcome.value.reason === 'account_exists' ? 'You already have an account' : `Signing up with ${providerLabel.value} didn’t work`;
		default: return `Signing up with ${providerLabel.value} didn’t finish`;
	}
});

// The sign-in with the same provider (the server's default login URL from older servers), landing on the dashboard.
const loginHref = computed(() => oidcLoginHref(apiBaseUrl(runtimeConfig.public.apiUrl), provider.value?.loginUrl ?? DEFAULT_OIDC_LOGIN_URL, '/dashboard'));

// Microsoft asked for an administrator's approval: the link to forward, for a Microsoft provider of the list only.
const consentHref = computed(() => {
	if (outcome.value.kind !== 'error' || outcome.value.reason !== 'admin_consent_required') return null;
	try {
		return adminConsentHref(apiBaseUrl(runtimeConfig.public.apiUrl), adminConsentProvider(signInProviders.providers.value, fragmentProvider.value));
	}
	catch {
		return null;
	}
});
</script>

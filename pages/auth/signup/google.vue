<!--
	The end of a signup with a provider (Google, Microsoft, …; the path keeps its first name): the server's callback
	sends the browser here with #status=awaiting_approval|completed (and the organization's name and the email) or
	#error=…&error_description=…; newer servers add &provider=<id> (and &organization_name= to errors, to fill the form
	again), ask for a code sent to the email address when the provider didn't vouch for it (#confirm=<token>: the page
	asks the server who is signing up, never the fragment), and end a Microsoft administrator's approval started from
	the signup here (#admin_consent=granted|failed).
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
			:restart-to="signupPath"
		/>
		<SignupLinkResult
			v-else
			:state="state"
			:title="title"
			:working-text="t('Finishing your signup…')"
		>
			<template v-if="outcome.kind === 'awaiting_approval'">
				<AppRich :text="waitingText">
					<template #organization>
						<span class="font-medium text-app-text">{{ outcome.organizationName }}</span>
					</template>
					<template #email>
						<span class="font-medium text-app-text">{{ outcome.email }}</span>
					</template>
				</AppRich>
			</template>
			<template v-else-if="outcome.kind === 'completed'">
				<AppRich :text="completedText">
					<template #organization>
						<span class="font-medium text-app-text">{{ outcome.organizationName }}</span>
					</template>
					<template #email>
						<span class="font-medium text-app-text">{{ outcome.email }}</span>
					</template>
				</AppRich>
			</template>
			<template v-else-if="outcome.kind === 'admin_consent'">
				<template v-if="outcome.granted">
					{{ t('Your administrator approved Procy in Microsoft Entra. Continue your signup.') }}
				</template>
				<template v-else>
					{{ t('The approval in Microsoft Entra didn’t finish, so you can’t sign up with {provider} yet. Ask your IT administrator to try again, then continue your signup.', { provider: shownLabel }) }}
				</template>
			</template>
			<template v-else-if="outcome.kind === 'error'">
				{{ googleSignupErrorMessage(outcome.reason, outcome.description, providerLabel) }}
			</template>
			<template v-else>
				{{ t('This page finishes a signup with {provider}, but no result came with it. Start the signup again.', { provider: shownLabel }) }}
			</template>

			<template #actions>
				<template v-if="outcome.kind === 'completed'">
					<a
						v-if="provider"
						:href="loginHref"
						class="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[10px] border border-app-border-strong bg-app-surface px-4 text-sm font-semibold text-app-text transition-colors hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					>
						<ProviderLogo :type="provider.type" />{{ shownButtonLabel(provider.buttonLabel) }}
					</a>
					<AppButton
						to="/auth"
						variant="ghost"
					>
						{{ t('Go to sign in') }}
					</AppButton>
				</template>
				<template v-else-if="outcome.kind === 'awaiting_approval'">
					<AppButton
						:to="homePath(language())"
						variant="secondary"
					>
						{{ t('Back to home') }}
					</AppButton>
				</template>
				<template v-else-if="outcome.kind === 'admin_consent'">
					<SignupContinue
						:provider-id="outcome.provider"
						:initial-organization="outcome.organizationName"
					/>
					<AppButton
						:to="signupPath"
						variant="ghost"
					>
						{{ t('Back to signup') }}
					</AppButton>
				</template>
				<template v-else-if="outcome.kind === 'error' && outcome.reason === 'admin_consent_required'">
					<AdminConsentLink
						v-if="consentHref"
						:href="consentHref"
					/>
					<SignupContinue
						:provider-id="outcome.provider"
						:initial-organization="outcome.organizationName"
						:button-text="t('Try again with {provider}', { provider: shownLabel })"
					/>
					<AppButton
						:to="signupPath"
						variant="ghost"
					>
						{{ t('Back to signup') }}
					</AppButton>
				</template>
				<template v-else-if="outcome.kind === 'error' && outcome.reason === 'account_exists'">
					<AppButton to="/auth">
						{{ t('Go to sign in') }}
					</AppButton>
					<AppButton
						:to="signupPath"
						variant="ghost"
					>
						{{ t('Back to signup') }}
					</AppButton>
				</template>
				<template v-else>
					<AppButton
						v-if="outcome.kind !== 'pending'"
						:to="signupPath"
					>
						{{ t('Back to signup') }}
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
import SignupContinue from '~/components/signup/SignupContinue.vue';
import SignupLinkResult from '~/components/signup/SignupLinkResult.vue';
import { apiBaseUrl } from '~/utils/apiBase';
import { homePath } from '~/utils/homePath';
import { language, t } from '~/utils/i18n';
import { clearSavedOrganization, saveOrganization } from '~/utils/signup';
import {
	adminConsentHref, adminConsentProvider, DEFAULT_OIDC_LOGIN_URL, googleSignupErrorMessage, oidcLoginHref, parseGoogleSignupFragment, providerName, shownButtonLabel,
	shownProviderName, type GoogleSignupFragment,
} from '~/utils/oidc';

definePageMeta({ layout: 'auth' });
// The fragment names the email address: no referrer for the pages linked from here.
useHead({ title: () => t('Sign up'), meta: [{ name: 'referrer', content: 'no-referrer' }] });

const runtimeConfig = useRuntimeConfig();
const signInProviders = useSignInProviders();
const { $trackKeyEvent } = useNuxtApp();

/** pending: before the fragment is read (the page is prerendered, the fragment exists only in the browser). */
const outcome = ref<GoogleSignupFragment | { kind: 'pending' }>({ kind: 'pending' });

const storage = (): Storage | null => {
	try {
		return window.localStorage;
	}
	catch {
		return null;
	}
};

onMounted(() => {
	const f = parseGoogleSignupFragment(window.location.hash);
	outcome.value = f;
	// Keep the email address out of the address bar and the history.
	history.replaceState(history.state, '', `${location.pathname}${location.search}`);
	// The organization name typed on /signup is kept until the signup is through (also across an admin's approval).
	if (f.kind === 'completed' || f.kind === 'awaiting_approval') {
		clearSavedOrganization(storage());
		void trackSignup(f.provider);
	}
	else if ((f.kind === 'error' || f.kind === 'confirm' || f.kind === 'admin_consent') && f.organizationName) saveOrganization(storage(), f.organizationName);
});

const trackSignup = async (id: string) => {
	await signInProviders.load();
	void $trackKeyEvent({ event: 'procy_sign_up', method: signInProviders.byId(id)?.type ?? 'generic' });
};

/** The signup form, with the organization name filled again when the fragment has it. */
const signupPath = computed(() => {
	const o = outcome.value;
	const org = o.kind === 'error' || o.kind === 'confirm' || o.kind === 'admin_consent' ? o.organizationName : '';
	return org ? `/signup?${new URLSearchParams({ organization: org }).toString()}` : '/signup';
});

const state = computed(() => {
	switch (outcome.value.kind) {
		case 'pending': return 'working';
		case 'awaiting_approval': return 'waiting';
		case 'completed': return 'done';
		case 'admin_consent': return outcome.value.granted ? 'done' : 'error';
		default: return 'error';
	}
});

/**
 * The provider the fragment names (looked up in GET /auth/provider), else the first one; null while unknown. A
 * confirmation's provider comes from the server only.
 */
const fragmentProvider = computed(() => {
	const o = outcome.value;
	return o.kind === 'pending' || o.kind === 'none' || o.kind === 'confirm' ? '' : o.provider;
});
const provider = computed(() => signInProviders.byId(fragmentProvider.value));
/** Older servers list one Google entry; while the list loads (or a provider is unknown): "single sign-on". */
const providerLabel = computed(() => providerName(provider.value));
/** providerLabel as shown ("single sign-on" in the current language). */
const shownLabel = computed(() => shownProviderName(providerLabel.value));

/** Whole sentences, with and without the organization's name and the address (shown in bold through the slots). */
const waitingText = computed(() => {
	const o = outcome.value;
	if (o.kind !== 'awaiting_approval') return '';
	if (o.organizationName) {
		return o.email
			? t('Thanks! We’ll review {organization} and email {email} when it’s ready. Your address is already confirmed, so there is no link to open.')
			: t('Thanks! We’ll review {organization} and email you when it’s ready. Your address is already confirmed, so there is no link to open.');
	}
	return o.email
		? t('Thanks! We’ll review your organization and email {email} when it’s ready. Your address is already confirmed, so there is no link to open.')
		: t('Thanks! We’ll review your organization and email you when it’s ready. Your address is already confirmed, so there is no link to open.');
});
const completedText = computed(() => {
	const o = outcome.value;
	if (o.kind !== 'completed') return '';
	// {provider} is filled here; {organization} and {email} are AppRich's slots.
	const provider = shownLabel.value;
	if (o.organizationName) {
		return o.email
			? t('{organization} is ready. Sign in with the same {provider} account ({email}) to start adding devices.', { provider })
			: t('{organization} is ready. Sign in with the same {provider} account to start adding devices.', { provider });
	}
	return o.email
		? t('Your organization is ready. Sign in with the same {provider} account ({email}) to start adding devices.', { provider })
		: t('Your organization is ready. Sign in with the same {provider} account to start adding devices.', { provider });
});

const title = computed(() => {
	switch (outcome.value.kind) {
		case 'awaiting_approval': return t('Thanks for signing up');
		case 'completed': return t('Your organization is ready');
		case 'admin_consent': return outcome.value.granted ? t('Procy is approved') : t('Procy wasn’t approved');
		case 'error': return outcome.value.reason === 'account_exists' ? t('You already have an account') : t('Signing up with {provider} didn’t work', { provider: shownLabel.value });
		default: return t('Signing up with {provider} didn’t finish', { provider: shownLabel.value });
	}
});

// The sign-in with the same provider (the server's default login URL from older servers), landing on the dashboard.
const loginHref = computed(() => oidcLoginHref(apiBaseUrl(runtimeConfig.public.apiUrl), provider.value?.loginUrl ?? DEFAULT_OIDC_LOGIN_URL, '/dashboard'));

// Microsoft asked for an administrator's approval: the link to forward, for a Microsoft provider of the list only.
const consentHref = computed(() => {
	if (outcome.value.kind !== 'error' || outcome.value.reason !== 'admin_consent_required') return null;
	try {
		return adminConsentHref(apiBaseUrl(runtimeConfig.public.apiUrl), adminConsentProvider(signInProviders.providers.value, fragmentProvider.value), true);
	}
	catch {
		return null;
	}
});
</script>

<!--
	The link of an email-confirmation mail (<public_url>/auth/confirm-email?token=...): the link proves the mailbox,
	the session the account, so it needs a sign-in as the account that asked for it.
-->
<template>
	<SignupLinkResult
		:state="state"
		:title="title"
		:working-text="t('Confirming your email address…')"
	>
		<template v-if="state === 'error'">
			{{ error }}
		</template>
		<template v-else-if="needsSignIn">
			{{ t('Sign in as the account that asked for this link, and you’ll come back here to finish.') }}
		</template>
		<template v-else>
			<AppRich
				v-if="login"
				:text="t('{address} is confirmed. You can now be invited into other organizations and accept their invitations.')"
			>
				<template #address>
					<span class="font-medium text-app-text">{{ login }}</span>
				</template>
			</AppRich>
			<AppRich
				v-else
				:text="tc('the address is “Your email address”', '{address} is confirmed. You can now be invited into other organizations and accept their invitations.')"
			>
				<template #address>
					<span class="font-medium text-app-text">{{ t('Your email address') }}</span>
				</template>
			</AppRich>
		</template>
		<template #actions>
			<AppButton
				v-if="needsSignIn"
				:to="signInLink"
			>
				{{ t('Sign in to confirm') }}
			</AppButton>
			<AppButton
				v-else-if="state === 'error'"
				to="/profile"
				variant="secondary"
			>
				{{ t('Send a new link from your profile') }}
			</AppButton>
			<AppButton
				v-else
				to="/dashboard"
			>
				{{ t('Continue') }}
			</AppButton>
		</template>
	</SignupLinkResult>
</template>

<script setup lang="ts">
import SignupLinkResult from '~/components/signup/SignupLinkResult.vue';
import { readAuthToken } from '~/utils/authToken';
import AppRich from '~/components/app/AppRich.vue';
import { t, tc } from '~/utils/i18n';
import { emailConfirmErrorMessage } from '~/utils/signup';

definePageMeta({ layout: 'auth' });
// The link's token must not leak to other sites.
useHead({ title: () => t('Confirm email'), meta: [{ name: 'referrer', content: 'no-referrer' }] });

const { $api } = useNuxtApp();
const route = useRoute();

const token = typeof route.query.token === 'string' ? route.query.token : '';
const needsSignIn = ref(false);
const login = ref('');
/** What went wrong, as a message made when shown (the language can change). */
const failure = ref<(() => string) | null>(null);
const error = computed(() => failure.value?.() ?? '');
const done = ref(false);
const state = computed(() => (error.value ? 'error' : done.value || needsSignIn.value ? (needsSignIn.value ? 'waiting' : 'done') : 'working'));
const title = computed(() => (error.value ? t('This link didn’t work') : needsSignIn.value ? t('Sign in to confirm your email') : t('Email address confirmed')));
// Back here after signing in (the sign-in page follows a local `next`).
const signInLink = computed(() => `/auth?${new URLSearchParams({ next: `/auth/confirm-email?token=${encodeURIComponent(token)}` }).toString()}`);

onMounted(async () => {
	if (!token) {
		failure.value = () => t('This link has no token. Open the link from the email again, or copy all of it into the address bar.');
		return;
	}
	if (!readAuthToken()) {
		needsSignIn.value = true;
		return;
	}
	try {
		login.value = (await $api.account.confirmEmail(token)).login;
		done.value = true;
		history.replaceState(history.state, '', location.pathname);
	}
	catch (e) {
		const status = httpStatusOf(e);
		const title = apiErrorTitle(e);
		failure.value = () => emailConfirmErrorMessage(status, title, 'confirm');
	}
});
</script>

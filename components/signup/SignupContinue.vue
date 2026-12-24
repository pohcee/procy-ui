<template>
	<!--
		Continue a signup with a provider from its callback page (after a Microsoft administrator's approval, or when
		that approval is still needed): the organization name, filled from the fragment or what this browser kept,
		and the provider's button, which starts the same signup again.
	-->
	<form
		class="flex flex-col gap-3"
		novalidate
		@submit.prevent="go"
	>
		<div class="flex flex-col gap-1.5">
			<label
				for="signup-continue-org"
				class="text-[13px] font-medium text-app-text-2"
			>{{ t('Organization name') }}</label>
			<input
				id="signup-continue-org"
				v-model="organization"
				type="text"
				autocomplete="organization"
				maxlength="200"
				:class="['h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 text-[15px] text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25 sm:text-sm', orgError && touched ? '!border-app-danger' : '']"
				:aria-invalid="(orgError && touched) || undefined"
				:aria-describedby="orgError && touched ? 'signup-continue-org-error' : undefined"
				@blur="touched = true"
			>
			<span
				v-if="orgError && touched"
				id="signup-continue-org-error"
				class="text-[13px] text-app-danger"
			>{{ orgError }}</span>
		</div>
		<button
			v-if="signupProvider"
			type="submit"
			:disabled="leaving"
			class="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[10px] border border-app-border-strong bg-app-surface px-4 text-sm font-semibold text-app-text transition-colors hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-60"
		>
			<LoaderCircle
				v-if="leaving"
				class="h-4 w-4 animate-spin"
				aria-hidden="true"
			/>
			<ProviderLogo
				v-else
				:type="signupProvider.type"
			/>
			{{ buttonText || shownSignupLabel(signupProvider.buttonLabel) }}
		</button>
	</form>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { LoaderCircle } from 'lucide-vue-next';
import ProviderLogo from '~/components/ProviderLogo.vue';
import { apiBaseUrl } from '~/utils/apiBase';
import { language, t } from '~/utils/i18n';
import { googleSignupHref } from '~/utils/oidc';
import {
	readSavedOrganization, saveOrganization, shownSignupLabel, signupProviderFor, signupProviders, validateSignup, withSignupLanguage, type SignupProvider,
} from '~/utils/signup';

const props = defineProps<{
	/** The fragment's provider id ('' from an older server). */
	providerId: string;
	/** The fragment's organization name; else what this browser kept. */
	initialOrganization: string;
	/** "Try again with Microsoft"; the provider's own label when empty. */
	buttonText?: string;
}>();

const { $api } = useNuxtApp();
const runtimeConfig = useRuntimeConfig();
const organization = ref(props.initialOrganization);
const touched = ref(false);
const leaving = ref(false);
const signupProvider = ref<SignupProvider | null>(null);
const orgError = computed(() => validateSignup({ email: 'x@example.com', organization: organization.value }).organization ?? '');

const storage = (): Storage | null => {
	try {
		return window.localStorage;
	}
	catch {
		return null;
	}
};

onMounted(async () => {
	if (!organization.value) organization.value = readSavedOrganization(storage());
	try {
		signupProvider.value = signupProviderFor(signupProviders(await $api.signup.config()), props.providerId);
	}
	catch {
		signupProvider.value = null;
	}
});

watch(organization, value => saveOrganization(storage(), value));

const go = () => {
	touched.value = true;
	const p = signupProvider.value;
	if (orgError.value || !p || leaving.value) return;
	saveOrganization(storage(), organization.value);
	leaving.value = true;
	window.location.assign(withSignupLanguage(googleSignupHref(apiBaseUrl(runtimeConfig.public.apiUrl), p.signupUrl, organization.value), language()));
};

// Back from the provider with the browser's back button (page cache): the button works again.
useEventListener('pageshow', () => {
	leaving.value = false;
});
</script>

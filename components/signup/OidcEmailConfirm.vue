<template>
	<!--
		A provider didn't vouch for the email address of a sign-in or signup: the server sent a code to it. When the
		provider sent no address at all (`needsEmail`), the person types their work address first (POST
		/oidc/confirm/email), which is only where the code goes: it is confirmed by the code alone. The code and the
		fragment's token go to POST /oidc/confirm (with the browser-binding cookie), whose answer is the next page of
		the callback (a sign-in code, a signup status or an error) on this site.
	-->
	<form
		class="flex w-full flex-col gap-6 rounded-2xl border border-app-border bg-app-surface p-6 shadow-xs sm:p-8"
		novalidate
		@submit.prevent="step === 'email' ? sendEmail() : submit()"
	>
		<div>
			<span
				class="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-app-blue-bg text-app-blue"
				aria-hidden="true"
			>
				<MailCheck class="h-6 w-6" />
			</span>
			<h1 class="text-2xl font-bold tracking-tight text-app-text">
				Confirm your email address
			</h1>
			<p class="mt-1.5 text-sm text-app-text-3">
				{{ prompt }}
			</p>
		</div>
		<div
			v-if="!restart && step === 'email'"
			class="flex flex-col gap-1.5"
		>
			<label
				for="oidc-confirm-email"
				class="text-[13px] font-medium text-app-text-2"
			>Work email address</label>
			<input
				id="oidc-confirm-email"
				v-model="typed"
				name="email"
				type="email"
				autocomplete="email"
				autocapitalize="none"
				spellcheck="false"
				maxlength="254"
				:class="[inputClass, refusal ? '!border-app-danger' : '']"
				:aria-invalid="!!refusal || undefined"
				:aria-describedby="refusal ? 'oidc-confirm-error' : undefined"
			>
		</div>
		<div
			v-else-if="!restart"
			class="flex flex-col gap-1.5"
		>
			<label
				for="oidc-confirm-code"
				class="text-[13px] font-medium text-app-text-2"
			>Code</label>
			<input
				id="oidc-confirm-code"
				v-model="code"
				name="code"
				type="text"
				inputmode="numeric"
				autocomplete="one-time-code"
				pattern="[0-9]*"
				maxlength="16"
				spellcheck="false"
				:class="[inputClass, 'tracking-widest', refusal ? '!border-app-danger' : '']"
				:aria-invalid="!!refusal || undefined"
				:aria-describedby="refusal ? 'oidc-confirm-error' : undefined"
			>
		</div>
		<div
			v-if="refusal"
			id="oidc-confirm-error"
			class="flex items-start gap-2.5 rounded-[10px] border border-app-border bg-app-danger-bg p-3 text-sm text-app-danger"
			role="alert"
		>
			<CircleAlert
				class="mt-px h-[18px] w-[18px] shrink-0"
				aria-hidden="true"
			/>
			<span>{{ refusal }}</span>
		</div>
		<AppButton
			v-if="restart"
			:to="restartTo"
		>
			Start again
		</AppButton>
		<button
			v-else
			type="submit"
			:disabled="sending || !(step === 'email' ? typedEmailReady(typed) : confirmCodeReady(code))"
			class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-app-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-60"
		>
			<LoaderCircle
				v-if="sending"
				class="h-4 w-4 animate-spin"
				aria-hidden="true"
			/>
			<template v-if="step === 'email'">
				{{ sending ? 'Sending…' : 'Send the code' }}
			</template>
			<template v-else>
				{{ sending ? 'Confirming…' : 'Confirm' }}
			</template>
		</button>
	</form>
</template>

<script setup lang="ts">
import { CircleAlert, LoaderCircle, MailCheck } from 'lucide-vue-next';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	confirmCodeReady, confirmEmailFailure, confirmEmailSent, confirmFailure, confirmLocation, confirmPrompt, firstApiError, needsEmailPrompt,
	normalizeConfirmCode, typedConfirmPrompt, typedEmailReady, type ConfirmFailure,
} from '~/utils/oidc';

const props = defineProps<{
	/** The fragment's confirmation token: only ever sent in the request body. */
	token: string;
	email: string;
	providerLabel: string;
	/** The provider sent no address: ask for one first. */
	needsEmail?: boolean;
	/** The sign-in or signup page, for "Start again". */
	restartTo: string;
}>();

const { $api } = useNuxtApp();
const step = ref<'email' | 'code'>(props.needsEmail ? 'email' : 'code');
const typed = ref('');
/** The typed address the code was sent to (never shown as confirmed). */
const sentTo = ref('');
const code = ref('');
const sending = ref(false);
const refusal = ref('');
/** The code expired or too many were tried: only starting again helps. */
const restart = ref(false);

const prompt = computed(() => {
	if (step.value === 'email') return needsEmailPrompt(props.providerLabel);
	return props.needsEmail ? typedConfirmPrompt(sentTo.value) : confirmPrompt(props.email, props.providerLabel);
});

const refused = (failure: ConfirmFailure) => {
	refusal.value = failure.message;
	restart.value = failure.kind === 'restart';
};

const sendEmail = async () => {
	if (sending.value || restart.value || !typedEmailReady(typed.value)) return;
	sending.value = true;
	refusal.value = '';
	try {
		sentTo.value = confirmEmailSent(await $api.auth.oidcConfirmEmail(props.token, typed.value.trim()), typed.value);
		step.value = 'code';
	}
	catch (e: unknown) {
		const { code: errorCode, title } = firstApiError(e);
		refused(confirmEmailFailure(httpStatusOf(e), errorCode, title));
	}
	finally {
		sending.value = false;
	}
};

const submit = async () => {
	if (sending.value || restart.value || !confirmCodeReady(code.value)) return;
	sending.value = true;
	refusal.value = '';
	try {
		const answer = await $api.auth.oidcConfirm(props.token, normalizeConfirmCode(code.value));
		const location = confirmLocation(answer, window.location.href);
		if (location) {
			// The same kind of page the callback ends at: its handler takes over. A fragment-only change of this
			// page doesn't load it again, so reload it then.
			window.location.assign(location);
			if (new URL(location).pathname === window.location.pathname) window.location.reload();
			return;
		}
		refusal.value = 'The address couldn’t be confirmed. Please try again later.';
	}
	catch (e: unknown) {
		const { code: errorCode, title } = firstApiError(e);
		const failure = confirmFailure(httpStatusOf(e), errorCode, title);
		refused(failure);
		if (failure.kind === 'retry') code.value = '';
	}
	finally {
		sending.value = false;
	}
};

const inputClass = 'h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 text-[15px] text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25 sm:text-sm';
</script>

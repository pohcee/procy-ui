<template>
	<!--
		A provider didn't vouch for the email address of a sign-in or signup: the server sent a code to it. The code
		and the fragment's token go to POST /oidc/confirm (with the browser-binding cookie), whose answer is the next
		page of the callback (a sign-in code, a signup status or an error) on this site.
	-->
	<form
		class="flex w-full flex-col gap-6 rounded-2xl border border-app-border bg-app-surface p-6 shadow-xs sm:p-8"
		novalidate
		@submit.prevent="submit"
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
				{{ confirmPrompt(email, providerLabel) }}
			</p>
		</div>
		<div
			v-if="!restart"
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
				:class="['h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 text-[15px] tracking-widest text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25 sm:text-sm', refusal ? '!border-app-danger' : '']"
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
			:disabled="sending || !confirmCodeReady(code)"
			class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-app-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-60"
		>
			<LoaderCircle
				v-if="sending"
				class="h-4 w-4 animate-spin"
				aria-hidden="true"
			/>
			{{ sending ? 'Confirming…' : 'Confirm' }}
		</button>
	</form>
</template>

<script setup lang="ts">
import { CircleAlert, LoaderCircle, MailCheck } from 'lucide-vue-next';
import { httpStatusOf } from '~/utils/apiStatus';
import { confirmCodeReady, confirmFailure, confirmLocation, confirmPrompt, firstApiError, normalizeConfirmCode } from '~/utils/oidc';

const props = defineProps<{
	/** The fragment's confirmation token: only ever sent in the request body. */
	token: string;
	email: string;
	providerLabel: string;
	/** The sign-in or signup page, for "Start again". */
	restartTo: string;
}>();

const { $api } = useNuxtApp();
const code = ref('');
const sending = ref(false);
const refusal = ref('');
/** The code expired or too many were tried: only starting again helps. */
const restart = ref(false);

const submit = async () => {
	if (sending.value || restart.value || !confirmCodeReady(code.value)) return;
	sending.value = true;
	refusal.value = '';
	try {
		const answer = await $api.auth.oidcConfirm(props.token, normalizeConfirmCode(code.value));
		const location = confirmLocation(answer, window.location.href);
		if (location) {
			// The same kind of page the callback ends at: its handler takes over (a hash-only change doesn't reload).
			window.location.assign(location);
			if (new URL(location).pathname === window.location.pathname) window.location.reload();
			return;
		}
		refusal.value = 'The address couldn’t be confirmed. Please try again later.';
	}
	catch (e: unknown) {
		const { code: errorCode, title } = firstApiError(e);
		const failure = confirmFailure(httpStatusOf(e), errorCode, title);
		refusal.value = failure.message;
		restart.value = failure.kind === 'restart';
		if (failure.kind === 'retry') code.value = '';
	}
	finally {
		sending.value = false;
	}
};
</script>

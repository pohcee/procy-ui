<template>
	<!--
		A provider didn't vouch for the email address of a sign-in or signup: the server sends a code to it. The fragment
		that brought the browser here can be crafted by anyone, so only its token is used: the provider account that
		asks, the address and whether one must be typed first come from POST /oidc/confirm/info, and the page says
		plainly that the code lets that account sign in as the owner of the address. A typed address (POST
		/oidc/confirm/email) is only where the code goes: it is confirmed by the code alone. The code and the token go
		to POST /oidc/confirm (with the browser-binding cookie), whose answer is the next page of the callback (a
		sign-in code, a signup status or an error) on this site. The provider's values are shown as text only.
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
				{{ t('Confirm your email address') }}
			</h1>
			<p
				v-if="!info && !restart"
				class="mt-1.5 flex items-center gap-2 text-sm text-app-text-3"
			>
				<LoaderCircle
					class="h-4 w-4 animate-spin"
					aria-hidden="true"
				/>
				{{ t('Checking this sign-in…') }}
			</p>
		</div>
		<div
			v-if="info && !restart"
			class="flex items-start gap-2.5 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-sm text-app-text"
			role="note"
			data-testid="oidc-confirm-statement"
		>
			<ShieldAlert
				class="mt-px h-[18px] w-[18px] shrink-0 text-app-text-3"
				aria-hidden="true"
			/>
			<span>{{ statement }}</span>
		</div>
		<div
			v-if="info && !restart && step === 'email'"
			class="flex flex-col gap-1.5"
		>
			<label
				for="oidc-confirm-email"
				class="text-[13px] font-medium text-app-text-2"
			>{{ t('Work email address') }}</label>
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
			v-else-if="info && !restart"
			class="flex flex-col gap-1.5"
		>
			<label
				for="oidc-confirm-code"
				class="text-[13px] font-medium text-app-text-2"
			>{{ t('Code') }}</label>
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
			{{ t('Start again') }}
		</AppButton>
		<button
			v-else-if="info"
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
				{{ sending ? t('Sending…') : t('Send the code') }}
			</template>
			<template v-else>
				{{ sending ? t('Confirming…') : t('Confirm') }}
			</template>
		</button>
	</form>
</template>

<script setup lang="ts">
import { CircleAlert, LoaderCircle, MailCheck, ShieldAlert } from 'lucide-vue-next';
import { httpStatusOf } from '~/utils/apiStatus';
import { t } from '~/utils/i18n';
import {
	confirmCodeReady, confirmEmailFailure, confirmFailure, confirmLocation, firstApiError, normalizeConfirmCode, typedEmailReady, type ConfirmFailure,
} from '~/utils/oidc';
import { confirmStatement, confirmStep, loadConfirmInfo, type ConfirmInfo } from '~/utils/oidcAccount';

const props = defineProps<{
	/** The fragment's confirmation token: only ever sent in request bodies. */
	token: string;
	/** The sign-in or signup page, for "Start again". */
	restartTo: string;
}>();

const { $api } = useNuxtApp();
/** The server's answer about the token: null until it came. */
const info = ref<ConfirmInfo | null>(null);
const step = computed(() => (info.value ? confirmStep(info.value) : 'code'));
const statement = computed(() => (info.value ? confirmStatement(info.value) : ''));
const typed = ref('');
const code = ref('');
const sending = ref(false);
const refusal = ref('');
/** The sign-in expired, or too many codes were tried: only starting again helps. */
const restart = ref(false);

const refused = (failure: ConfirmFailure) => {
	refusal.value = failure.message;
	restart.value = failure.kind === 'restart';
};

/** Asks the server who the token's sign-in is; the page shows nothing else about it. */
const loadInfo = async (): Promise<boolean> => {
	const result = await loadConfirmInfo($api.auth, props.token);
	if (result.kind === 'failed') {
		info.value = null;
		refused(result.failure);
		return false;
	}
	info.value = result.info;
	return true;
};

onMounted(loadInfo);

const sendEmail = async () => {
	if (sending.value || restart.value || !typedEmailReady(typed.value)) return;
	sending.value = true;
	refusal.value = '';
	try {
		await $api.auth.oidcConfirmEmail(props.token, typed.value.trim());
		// The address the code went to, from the server.
		if (await loadInfo() && step.value === 'email') refusal.value = t('The code couldn’t be sent. Please try again later.');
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
	if (sending.value || restart.value || !info.value || step.value !== 'code' || !confirmCodeReady(code.value)) return;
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
		refusal.value = t('The address couldn’t be confirmed. Please try again later.');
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

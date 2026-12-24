<!--
	`procy login` (pohcee/procy#27): the CLI shows a code and opens /cli-login?code=ABCD-EFGH. Signed out, the auth
	middleware sends the visitor to sign in and back here with the code (utils/cliLogin.ts signInPathFor). Signed in,
	the request is shown and the user approves or denies it for the login and organization of this session.
-->
<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Sign in the Procy CLI')"
			:description="t('Approve a sign-in that procy login started in a terminal. The CLI gets a session for your login in the current organization.')"
		>
			<div class="flex w-full max-w-[640px] flex-col gap-4">
				<!-- No code yet (or not a valid one): type it. -->
				<AppCard
					v-if="!code"
					:title="t('Enter the code')"
					:description="t('The code the CLI shows, such as ABCD-EFGH.')"
				>
					<form
						class="flex flex-col gap-3 sm:flex-row sm:items-end"
						novalidate
						@submit.prevent="submitCode"
					>
						<div class="flex min-w-0 flex-1 flex-col gap-1.5">
							<label
								for="cli-code"
								class="text-[13px] font-medium text-app-text-2"
							>{{ t('Code') }}</label>
							<input
								id="cli-code"
								ref="codeInput"
								:value="typed"
								name="code"
								type="text"
								inputmode="text"
								autocomplete="one-time-code"
								autocapitalize="characters"
								spellcheck="false"
								maxlength="9"
								placeholder="ABCD-EFGH"
								:aria-invalid="typedError ? 'true' : undefined"
								:aria-describedby="typedError ? 'cli-code-error' : undefined"
								:class="inputClass"
								@input="onType"
							>
						</div>
						<AppButton type="submit">
							{{ t('Continue') }}
						</AppButton>
					</form>
					<p
						v-if="typedError"
						id="cli-code-error"
						class="mt-2 text-[13px] text-app-danger"
						role="alert"
					>
						{{ typedError }}
					</p>
				</AppCard>

				<!-- Loading the request. -->
				<AppCard v-else-if="phase === 'loading'">
					<div
						class="flex items-center justify-center gap-2 py-8 text-sm text-app-text-3"
						role="status"
					>
						<LoaderCircle
							class="h-4 w-4 animate-spin"
							aria-hidden="true"
						/>
						{{ t('Loading the sign-in request…') }}
					</div>
				</AppCard>

				<!-- Done, refused, expired or failed: one result card. -->
				<AppCard v-else-if="result">
					<div class="flex items-start gap-4">
						<span
							:class="['inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', resultTone]"
							aria-hidden="true"
						>
							<CircleCheck
								v-if="result.kind === 'approved'"
								class="h-6 w-6"
							/>
							<CircleX
								v-else-if="result.kind === 'denied'"
								class="h-6 w-6"
							/>
							<CircleAlert
								v-else
								class="h-6 w-6"
							/>
						</span>
						<div
							class="min-w-0"
							:role="result.kind === 'error' ? 'alert' : 'status'"
						>
							<h2 class="text-lg font-semibold text-app-text">
								{{ result.title }}
							</h2>
							<p class="mt-1 text-sm text-app-text-3">
								{{ result.text }}
							</p>
						</div>
					</div>
					<div
						v-if="result.kind === 'error'"
						class="mt-5 flex flex-wrap gap-2"
					>
						<AppButton
							v-if="result.retry"
							variant="secondary"
							@click="load"
						>
							{{ t('Try again') }}
						</AppButton>
						<AppButton
							variant="secondary"
							@click="enterAnother"
						>
							{{ t('Enter another code') }}
						</AppButton>
					</div>
				</AppCard>

				<!-- A pending request: who asks, and approve or deny. -->
				<AppCard v-else-if="request">
					<h2
						id="cli-login-question"
						class="text-lg font-semibold text-app-text"
					>
						{{ question }}
					</h2>
					<p class="mt-1 text-sm text-app-text-3">
						{{ t('Approve only if you started procy login yourself and the code matches the one in your terminal.') }}
					</p>
					<p class="mt-1 text-sm font-medium text-app-text">
						{{ t('Never approve a code that someone else sent you.') }}
					</p>

					<div
						v-if="mustType"
						class="mt-4 flex gap-3 rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-4 text-sm text-app-warn"
						role="alert"
					>
						<TriangleAlert
							class="mt-0.5 h-5 w-5 shrink-0"
							aria-hidden="true"
						/>
						<p>
							{{ request.ip
								? t('This sign-in was started from a different network (IP {ip}). Only approve if you started procy login yourself on that machine. Never approve a code someone sent you.', { ip: request.ip })
								: t('This sign-in was started from a different network (IP unknown). Only approve if you started procy login yourself on that machine. Never approve a code someone sent you.') }}
						</p>
					</div>

					<dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[10px] bg-app-surface-2 p-4 text-[13px]">
						<dt class="text-app-text-3">
							{{ t('Code') }}
						</dt>
						<dd class="font-mono text-[15px] font-semibold tracking-wider text-app-text">
							{{ request.userCode }}
						</dd>
						<dt class="text-app-text-3">
							{{ t('Client') }}
						</dt>
						<dd class="break-words text-app-text">
							{{ request.clientName || 'Procy CLI' }}
						</dd>
						<dt class="text-app-text-3">
							{{ t('IP address') }}
						</dt>
						<dd class="font-mono text-app-text">
							{{ request.ip || '—' }}
						</dd>
						<dt class="text-app-text-3">
							{{ t('User agent') }}
						</dt>
						<dd class="break-all font-mono text-app-text">
							{{ request.userAgent || '—' }}
						</dd>
						<dt class="text-app-text-3">
							{{ t('Requested') }}
						</dt>
						<dd class="text-app-text">
							<time :datetime="request.createdAt">{{ formatRequestTime(request.createdAt, intlLocale()) || '—' }}</time>
						</dd>
						<template v-if="orgName">
							<dt class="text-app-text-3">
								{{ t('Organization') }}
							</dt>
							<dd class="text-app-text">
								{{ orgName }}
							</dd>
						</template>
					</dl>

					<div
						v-if="mustType"
						class="mt-4 flex flex-col gap-1.5"
					>
						<label
							for="cli-confirm-code"
							class="text-[13px] font-medium text-app-text-2"
						>{{ t('Type the code shown in your terminal to approve') }}</label>
						<input
							id="cli-confirm-code"
							:value="confirmTyped"
							name="confirm-code"
							type="text"
							autocomplete="off"
							autocapitalize="characters"
							spellcheck="false"
							maxlength="9"
							placeholder="XXXX-XXXX"
							aria-describedby="cli-confirm-code-hint"
							:aria-invalid="confirmMismatch ? 'true' : undefined"
							:class="inputClass"
							@input="onConfirmType"
						>
						<p
							id="cli-confirm-code-hint"
							:class="['text-[13px]', confirmMismatch ? 'text-app-danger' : 'text-app-text-3']"
							aria-live="polite"
						>
							{{ confirmMismatch ? t('That isn’t the code of this request. Type the code your terminal shows.') : t('Approve is enabled once the code matches.') }}
						</p>
					</div>

					<p
						v-if="actionError"
						class="mt-4 rounded-[10px] bg-app-danger-bg px-3 py-2 text-[13px] text-app-danger"
						role="alert"
					>
						{{ actionError }}
					</p>

					<div
						class="mt-5 flex flex-wrap justify-end gap-2"
						role="group"
						aria-labelledby="cli-login-question"
					>
						<AppButton
							variant="secondary"
							:disabled="!!busy"
							@click="answer('deny')"
						>
							{{ busy === 'deny' ? t('Denying…') : t('Deny') }}
						</AppButton>
						<AppButton
							:disabled="!!busy || !canApprove"
							@click="answer('approve')"
						>
							{{ busy === 'approve' ? t('Approving…') : t('Approve') }}
						</AppButton>
					</div>
				</AppCard>
			</div>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { CircleAlert, CircleCheck, CircleX, LoaderCircle, TriangleAlert } from 'lucide-vue-next';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	CLI_LOGIN_PATH, cliLoginErrorMessage, closedMessage, formatCodeInput, formatRequestTime, needsTypedCode,
	normalizeUserCode, typedCodeMatches, type CliLoginRequest,
} from '~/utils/cliLogin';
import { intlLocale, t } from '~/utils/i18n';

// The code is a one-time secret: no referrer for anything linked from here.
useHead({ title: () => t('Sign in the Procy CLI'), meta: [{ name: 'referrer', content: 'no-referrer' }] });

const route = useRoute();
const router = useRouter();
const { $api } = useNuxtApp();
const profileStore = useProfile();
const { current } = useMembership();

const inputClass = 'h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 font-mono text-[15px] uppercase tracking-wider text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25 sm:text-sm';

/** The code of the address (`?code=`), normalized, or null. */
const code = computed(() => normalizeUserCode(route.query.code));

const login = computed(() => profileStore.profile?.username || '');
const orgName = computed(() => current.value?.name || '');
const question = computed(() => {
	const who = login.value;
	if (orgName.value) {
		return who
			? t('Sign in the Procy CLI as {login} in {organization}?', { login: who, organization: orgName.value })
			: t('Sign in the Procy CLI as your login in {organization}?', { organization: orgName.value });
	}
	return who ? t('Sign in the Procy CLI as {login}?', { login: who }) : t('Sign in the Procy CLI as your login?');
});

type Result = { kind: 'approved' | 'denied' | 'closed' | 'error'; title: string; text: string; retry?: boolean };

const phase = ref<'loading' | 'ready'>('loading');
const request = ref<CliLoginRequest | null>(null);
const result = ref<Result | null>(null);
const busy = ref<'approve' | 'deny' | null>(null);
const actionError = ref('');

// A prefilled link is no proof the user started the sign-in (someone may have sent it): from another network the
// code must be typed from the terminal before Approve is enabled.
const confirmTyped = ref('');
const mustType = computed(() => !!request.value && needsTypedCode(request.value));
const confirmMatches = computed(() => !!request.value && typedCodeMatches(confirmTyped.value, request.value.userCode));
const confirmMismatch = computed(() => confirmTyped.value.replace(/[^A-Za-z0-9]/g, '').length === 8 && !confirmMatches.value);
const canApprove = computed(() => !mustType.value || confirmMatches.value);
const onConfirmType = (ev: Event) => {
	const el = ev.target as HTMLInputElement;
	confirmTyped.value = formatCodeInput(el.value);
	el.value = confirmTyped.value;
};

const resultTone = computed(() => {
	switch (result.value?.kind) {
		case 'approved': return 'bg-app-ok-bg text-app-ok';
		case 'denied': return 'bg-app-muted text-app-text-3';
		case 'closed': return 'bg-app-warn-bg text-app-warn';
		default: return 'bg-app-danger-bg text-app-danger';
	}
});

const failWith = (e: unknown, retry = false) => {
	const status = httpStatusOf(e);
	const gone = status === 404 || status === 410;
	result.value = {
		kind: 'error',
		title: gone ? t('Code not found or expired') : t('Couldn’t load the sign-in request'),
		text: cliLoginErrorMessage(status, apiErrorTitle(e)),
		retry: retry && !gone && status !== 400,
	};
};

const load = async () => {
	const c = code.value;
	if (!c) return;
	phase.value = 'loading';
	result.value = null;
	request.value = null;
	actionError.value = '';
	confirmTyped.value = '';
	try {
		const req = await $api.cliLogin.get(c);
		if (!req) {
			result.value = { kind: 'error', title: t('Couldn’t load the sign-in request'), text: t('The server sent an answer this page doesn’t understand.'), retry: true };
			return;
		}
		const closed = closedMessage(req);
		if (closed) result.value = { kind: 'closed', ...closed };
		else request.value = req;
	}
	catch (e) {
		failWith(e, true);
	}
	finally {
		phase.value = 'ready';
	}
};

const answer = async (action: 'approve' | 'deny') => {
	const req = request.value;
	if (!req || busy.value) return;
	if (action === 'approve' && !canApprove.value) return;
	busy.value = action;
	actionError.value = '';
	try {
		if (action === 'approve') {
			await $api.cliLogin.approve(req.userCode);
			result.value = { kind: 'approved', title: t('The CLI is signed in'), text: t('The CLI is signed in. You can close this tab.') };
		}
		else {
			await $api.cliLogin.deny(req.userCode);
			result.value = { kind: 'denied', title: t('Denied'), text: t('Denied. The CLI was not signed in. You can close this tab.') };
		}
	}
	catch (e) {
		const status = httpStatusOf(e);
		// Gone meanwhile (expired, answered elsewhere): the request can't be answered any more.
		if (status === 404 || status === 410 || status === 409) failWith(e);
		else {
			const message = cliLoginErrorMessage(status, apiErrorTitle(e));
			actionError.value = action === 'approve'
				? t('Couldn’t approve the sign-in: {error}', { error: message })
				: t('Couldn’t deny the sign-in: {error}', { error: message });
		}
	}
	finally {
		busy.value = null;
	}
};

// Typing a code.
const typed = ref(typeof route.query.code === 'string' ? formatCodeInput(route.query.code) : '');
/** What is wrong with the typed code: an incomplete one of the address, or none typed when sent. */
const typedProblem = ref<'incomplete' | 'missing' | ''>(typeof route.query.code === 'string' && route.query.code && !normalizeUserCode(route.query.code) ? 'incomplete' : '');
const typedError = computed(() => {
	if (typedProblem.value === 'incomplete') return t('That isn’t a complete code. A code has 8 letters and digits, such as ABCD-EFGH.');
	if (typedProblem.value === 'missing') return t('Enter the 8 letters and digits the CLI shows, such as ABCD-EFGH.');
	return '';
});
const codeInput = ref<HTMLInputElement | null>(null);

const onType = (ev: Event) => {
	const el = ev.target as HTMLInputElement;
	typed.value = formatCodeInput(el.value);
	el.value = typed.value;
	typedProblem.value = '';
};

const submitCode = async () => {
	const c = normalizeUserCode(typed.value);
	if (!c) {
		typedProblem.value = 'missing';
		codeInput.value?.focus();
		return;
	}
	await router.replace({ path: CLI_LOGIN_PATH, query: { code: c } });
};

const enterAnother = async () => {
	typed.value = '';
	typedProblem.value = '';
	await router.replace({ path: CLI_LOGIN_PATH });
	await nextTick();
	codeInput.value?.focus();
};

watch(code, (c) => {
	if (c) load();
	else {
		request.value = null;
		result.value = null;
	}
}, { immediate: true });

onMounted(() => {
	if (!profileStore.profile?.username) profileStore.fetchProfile();
	if (!code.value) codeInput.value?.focus();
});
</script>

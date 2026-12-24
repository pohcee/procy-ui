<!--
	On the device page, for a device in a client group that needs approved access requests: the form to ask, the request
	that waits, or the running approval with its countdown. Nothing for other devices. Administrators keep their access.
-->
<template>
	<section
		v-if="device"
		id="access-request"
		ref="root"
		tabindex="-1"
		:aria-labelledby="`${uid}-title`"
		:class="['rounded-xl border p-5 outline-hidden', running ? 'border-app-ok/40 bg-app-ok-bg/40' : 'border-app-warn/40 bg-app-warn-bg/40']"
	>
		<!-- Administrators keep their access. -->
		<template v-if="isAdmin">
			<h2
				:id="`${uid}-title`"
				class="flex items-center gap-2 text-[15px] font-semibold text-app-text"
			>
				<ShieldCheck
					class="h-4 w-4 text-app-ok"
					aria-hidden="true"
				/>
				{{ t('People need an approved request to use this device') }}
			</h2>
			<p class="mt-1 text-[13px] text-app-text-3">
				<AppRich :text="t('You keep your access as an administrator. Requests for it are on the {link} page.')">
					<template #link>
						<NuxtLink
							to="/access-requests"
							class="text-app-link hover:underline"
						>{{ t('Access requests') }}</NuxtLink>
					</template>
				</AppRich>
			</p>
			<HeldDevices
				class="mt-3"
				:items="access.heldOf(clientId)"
				by="group"
			/>
		</template>

		<!-- A running approval. -->
		<template v-else-if="running">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<h2
						:id="`${uid}-title`"
						class="flex items-center gap-2 text-[15px] font-semibold text-app-text"
					>
						<ShieldCheck
							class="h-4 w-4 text-app-ok"
							aria-hidden="true"
						/>
						{{ t('Approved until {time}', { time: formatWhen(device.approved_until, now) }) }}
					</h2>
					<p class="mt-1 text-[13px] text-app-text-3">
						<AppRich :text="t('{time} left · {scope}. Open sessions end when the approval ends.')">
							<template #time>
								<span class="font-mono text-app-text-2">{{ formatCountdown(left) }}</span>
							</template>
							<template #scope>
								<span>{{ runningScope }}</span>
							</template>
						</AppRich>
					</p>
					<p
						v-if="isRecordedKind(device.scope)"
						class="mt-1 text-[13px] text-app-text-3"
					>
						<template v-if="groupNarrowed(device)">
							{{ groupNarrowed(device) }}
						</template>
						{{ kindAllows(device.scope) }}
					</p>
				</div>
				<AppButton
					v-if="device.request_id"
					variant="secondary"
					size="sm"
					:disabled="busy"
					@click="end(device.request_id)"
				>
					{{ busy ? t('Ending…') : t('End now') }}
				</AppButton>
			</div>
		</template>

		<!-- A request that waits. -->
		<template v-else-if="device.pending_request_id">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<h2
						:id="`${uid}-title`"
						class="flex items-center gap-2 text-[15px] font-semibold text-app-text"
					>
						<Clock
							class="h-4 w-4 text-app-warn"
							aria-hidden="true"
						/>
						{{ t('Your request is waiting for approval') }}
					</h2>
					<p class="mt-1 text-[13px] text-app-text-3">
						{{ t('The approvers got an email. You can use the device once one of them approves it.') }}
						<NuxtLink
							:to="requestPath(device.pending_request_id)"
							class="text-app-link hover:underline"
						>{{ t('See the request') }}</NuxtLink>
					</p>
				</div>
				<AppButton
					variant="secondary"
					size="sm"
					:disabled="busy"
					@click="end(device.pending_request_id)"
				>
					{{ busy ? t('Cancelling…') : t('Cancel request') }}
				</AppButton>
			</div>
		</template>

		<!-- Ask. -->
		<template v-else>
			<h2
				:id="`${uid}-title`"
				class="flex items-center gap-2 text-[15px] font-semibold text-app-text"
			>
				<ShieldAlert
					class="h-4 w-4 text-app-warn"
					aria-hidden="true"
				/>
				{{ t('This device needs an approved access request') }}
			</h2>
			<p
				v-if="nothingTogether"
				class="mt-1 text-[13px] text-app-text-3"
			>
				{{ groupsAllowNothing() }}
			</p>
			<p
				v-else
				class="mt-1 text-[13px] text-app-text-3"
			>
				{{ t('Ask for the time you need. An approver allows it, and you can use the device until it ends. Open sessions end when the approval ends.') }}
			</p>
			<form
				v-if="!nothingTogether"
				class="mt-4 flex flex-col gap-4"
				novalidate
				@submit.prevent="submit"
			>
				<div
					role="radiogroup"
					:aria-labelledby="`${uid}-what`"
					class="flex flex-col gap-2"
				>
					<span
						:id="`${uid}-what`"
						class="st-label"
					>{{ t('What you need') }}</span>
					<label class="flex min-h-[44px] cursor-pointer items-center gap-3">
						<input
							v-model="wholeDevice"
							type="radio"
							:name="`${uid}-scope`"
							:value="true"
							class="h-4 w-4 accent-app-accent"
						>
						<span class="text-sm text-app-text">{{ t('The whole device') }}</span>
					</label>
					<label class="flex min-h-[44px] cursor-pointer items-center gap-3">
						<input
							v-model="wholeDevice"
							type="radio"
							:name="`${uid}-scope`"
							:value="false"
							class="h-4 w-4 accent-app-accent"
						>
						<span class="text-sm text-app-text">{{ t('One service on it') }}</span>
					</label>
				</div>
				<div
					v-if="recordedDesktopAccess"
					role="radiogroup"
					:aria-labelledby="`${uid}-how`"
					class="flex flex-col gap-1"
				>
					<span
						:id="`${uid}-how`"
						class="st-label"
					>{{ t('How you’ll use it') }}</span>
					<label
						v-for="k in askable"
						:key="k"
						:class="['flex min-h-[44px] items-start gap-3 py-1', kindUnavailable(kindChoices, k) ? 'cursor-not-allowed' : 'cursor-pointer']"
					>
						<input
							v-model="kind"
							type="radio"
							:name="`${uid}-kind`"
							:value="k"
							class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
							:disabled="!!kindUnavailable(kindChoices, k)"
							:aria-describedby="`${uid}-kind-${k}`"
						>
						<span class="min-w-0">
							<span :class="['block text-sm', kindUnavailable(kindChoices, k) ? 'text-app-text-3' : 'text-app-text']">{{ askKindLabel(k) }}</span>
							<span
								:id="`${uid}-kind-${k}`"
								class="block text-[13px] text-app-text-3"
							>{{ kindUnavailable(kindChoices, k) || (isRecordedKind(k) && k === kind ? kindAllows(k) : '') }}</span>
						</span>
					</label>
				</div>
				<div
					v-else-if="recordedTerminalAccess"
					class="flex items-start gap-3"
				>
					<input
						:id="`${uid}-recorded`"
						v-model="recordedTerminal"
						type="checkbox"
						class="mt-1 h-4 w-4 accent-app-accent"
						:disabled="device.recorded_terminal_only"
						:aria-describedby="`${uid}-recorded-help`"
					>
					<div class="min-w-0">
						<label
							:for="`${uid}-recorded`"
							class="text-sm text-app-text"
						>{{ t('Recorded terminal only') }}</label>
						<p
							:id="`${uid}-recorded-help`"
							class="mt-0.5 text-[13px] text-app-text-3"
						>
							<template v-if="device.recorded_terminal_only">
								{{ t('This device allows only this.') }}
							</template>
							{{ recordedTerminalAllows() }}
						</p>
					</div>
				</div>
				<div
					v-if="!wholeDevice"
					class="grid grid-cols-[1fr_auto] gap-3"
				>
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-host`"
						>{{ t('Address, as the device sees it') }}</label>
						<input
							:id="`${uid}-host`"
							v-model="host"
							class="st-ctl font-mono"
							type="text"
							autocomplete="off"
							spellcheck="false"
						>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							:for="`${uid}-port`"
						>{{ t('Port') }}</label>
						<input
							:id="`${uid}-port`"
							v-model="port"
							class="st-ctl w-28 font-mono"
							type="number"
							min="1"
							max="65535"
							inputmode="numeric"
						>
					</div>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						:for="`${uid}-reason`"
					>{{ t('Reason') }}</label>
					<textarea
						:id="`${uid}-reason`"
						ref="reasonInput"
						v-model="reason"
						class="st-ctl min-h-[80px] py-2"
						:maxlength="MAX_REASON_LENGTH"
						rows="3"
						:aria-describedby="`${uid}-reason-help`"
					/>
					<span
						:id="`${uid}-reason-help`"
						class="st-help"
					>{{ t('The approvers see it in Procy. No passwords or other secrets.') }} {{ reason.length }}/{{ MAX_REASON_LENGTH }}</span>
				</div>
				<div class="st-field">
					<span
						:id="`${uid}-duration`"
						class="st-label"
					>{{ t('For how long') }}</span>
					<div
						class="flex items-center gap-2"
						role="group"
						:aria-labelledby="`${uid}-duration`"
					>
						<input
							:value="split.hours"
							class="st-ctl w-24"
							type="number"
							min="0"
							inputmode="numeric"
							:aria-label="t('Hours')"
							@input="minutes = joinMinutes(($event.target as HTMLInputElement).value, split.minutes)"
						>
						<span class="text-sm text-app-text-3">{{ tc('hours, after a number', 'h') }}</span>
						<input
							:value="split.minutes"
							class="st-ctl w-24"
							type="number"
							min="0"
							max="59"
							inputmode="numeric"
							:aria-label="t('Minutes')"
							@input="minutes = joinMinutes(split.hours, ($event.target as HTMLInputElement).value)"
						>
						<span class="text-sm text-app-text-3">{{ tc('minutes, after a number', 'min') }}</span>
					</div>
					<span class="st-help">{{ t('At most {duration}. It starts when it is approved.', { duration: formatAccessDuration(device.max_minutes) }) }}</span>
				</div>
				<p
					v-if="formError"
					class="rounded-[10px] bg-app-danger-bg px-3 py-2 text-[13px] text-app-danger"
					role="alert"
				>
					{{ formError }}
				</p>
				<div>
					<AppButton
						type="submit"
						:disabled="busy"
					>
						{{ busy ? t('Sending…') : t('Ask for access') }}
					</AppButton>
				</div>
			</form>
		</template>

		<p
			v-if="actionError && (running || device.pending_request_id)"
			class="mt-3 rounded-[10px] bg-app-danger-bg px-3 py-2 text-[13px] text-app-danger"
			role="alert"
		>
			{{ actionError }}
		</p>
	</section>
</template>

<script setup lang="ts">
import { useIntervalFn, useNow } from '@vueuse/core';
import { Clock, ShieldAlert, ShieldCheck } from 'lucide-vue-next';
import HeldDevices from '~/components/accessRequests/HeldDevices.vue';
import {
	KIND_DEVICE, KIND_NONE, MAX_REASON_LENGTH, askableKinds, defaultRequestMinutes, deviceScopeLabel,
	durationProblem, formatCountdown, formatAccessDuration, formatWhen, isRecordedKind, joinMinutes, kindAllows, kindUnavailable, msLeft, groupNarrowed, groupsAllowNothing,
	reasonProblem, recordedTerminalAllows, requestBody, requestPath, serviceProblem, splitMinutes, type AccessKind, type KindChoice,
} from '~/utils/accessRequests';
import { t, tc } from '~/utils/i18n';

const props = defineProps<{ clientId: string }>();

const uid = useId();
const route = useRoute();
const snackbar = useSnackbar();
const { $api } = useNuxtApp();
const access = useAccessRequests();
const { isAdmin } = useIsAdmin();
const { recordedTerminalAccess, recordedDesktopAccess } = useCapabilities();

const device = computed(() => access.deviceOf(props.clientId));
const nowRef = useNow({ scheduler: cb => useIntervalFn(cb, 1000) });
const now = computed(() => nowRef.value.getTime());
const left = computed(() => msLeft(device.value?.approved_until, now.value));
const running = computed(() => left.value > 0);

// The approval ran out: the server has ended it.
watch(running, (is, was) => {
	if (was && !is) void access.refreshDevices();
});

const runningScope = computed(() => (device.value ? deviceScopeLabel(device.value) : ''));

const wholeDevice = ref(true);
/** Only a recorded terminal in the browser (on a server that has them); a device that requires it is always so. */
const recordedTerminal = ref(false);
watch(() => device.value?.recorded_terminal_only, (only) => {
	if (only) recordedTerminal.value = true;
}, { immediate: true });
/** What the person asks for, on a server with recorded desktops: what the device's groups allow. */
const askKindLabel = (k: AccessKind): string => ({
	device: () => t('Everything I may do on it'),
	recorded_terminal: () => t('A recorded terminal in the browser only'),
	recorded_desktop: () => t('A recorded remote desktop on the website only'),
	recorded_session: () => t('A recorded terminal and remote desktop only'),
}[k])();
const askable = computed(() => askableKinds(device.value?.recorded_kind ?? ''));
/** The groups allow different recorded sessions: nothing can be asked for. */
const nothingTogether = computed(() => recordedDesktopAccess.value && device.value?.recorded_kind === KIND_NONE);
const kindChoices = ref<KindChoice[] | null>(null);
const kind = ref<AccessKind>(KIND_DEVICE);
watch([askable, kindChoices], ([list]) => {
	if (!list.includes(kind.value) || kindUnavailable(kindChoices.value, kind.value)) {
		kind.value = list.find(k => !kindUnavailable(kindChoices.value, k)) ?? list[0] ?? KIND_DEVICE;
	}
}, { immediate: true });
const host = ref('127.0.0.1');
const port = ref<number | string>('');
const reason = ref('');
const minutes = ref(60);
const split = computed(() => splitMinutes(minutes.value));
watch(() => device.value?.max_minutes, (max) => {
	if (max) minutes.value = defaultRequestMinutes(max);
}, { immediate: true });

const busy = ref(false);
const formError = ref('');
const actionError = ref('');
// A problem is shown after a try to send, until the form changes; never before.
watch([wholeDevice, host, port, reason, minutes, kind, () => device.value?.pending_request_id, running], () => {
	formError.value = '';
});

const submit = async () => {
	const d = device.value;
	if (!d || busy.value) return;
	formError.value = (!wholeDevice.value && serviceProblem(host.value, port.value))
		|| reasonProblem(reason.value)
		|| durationProblem(minutes.value, d.max_minutes);
	if (formError.value) return;
	busy.value = true;
	try {
		await $api.accessRequests.create(requestBody({
			clientId: d.client_id, wholeDevice: wholeDevice.value, host: host.value, port: port.value, reason: reason.value, minutes: minutes.value,
			...(recordedDesktopAccess.value
				? { kind: kind.value }
				: { recordedTerminal: recordedTerminalAccess.value && (recordedTerminal.value || d.recorded_terminal_only) }),
		}));
		snackbar.add({ type: 'success', text: t('Request sent to the approvers') });
		reason.value = '';
		await access.refreshDevices();
	}
	catch (e) {
		formError.value = t('Couldn’t send the request: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		busy.value = false;
	}
};

const end = async (id: string) => {
	if (busy.value) return;
	busy.value = true;
	actionError.value = '';
	try {
		await $api.accessRequests.end(id);
		await access.refreshDevices();
	}
	catch (e) {
		actionError.value = apiErrorMessage(e);
	}
	finally {
		busy.value = false;
	}
};

// The terminal and desktop buttons lead here (#access-request) when the device needs a request.
const root = ref<HTMLElement | null>(null);
const reasonInput = ref<HTMLTextAreaElement | null>(null);
const focusIfAsked = async () => {
	if (route.hash !== '#access-request' || !device.value) return;
	await nextTick();
	root.value?.scrollIntoView({ block: 'start', behavior: 'smooth' });
	(reasonInput.value ?? root.value)?.focus({ preventScroll: true });
};
watch([() => route.hash, () => !!device.value], focusIfAsked);
onMounted(() => {
	void access.load().then(access.refreshDevices).then(focusIfAsked);
});
// Which kinds can be chosen now, once the server says it has them; unknown, the server decides.
watch(recordedDesktopAccess, (has) => {
	if (!has || kindChoices.value) return;
	$api.accessRequests.kinds().then((k) => {
		kindChoices.value = k;
	}).catch(() => {});
}, { immediate: true });
</script>

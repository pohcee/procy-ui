<!--
	One access request: who asks for what and why, its state, and what this user may do with it. Approvers approve
	(possibly for less time, possibly as a recorded terminal only) or deny a pending request, never their own (the server
	sends can_decide). The requester
	cancels it, and the requester or an approver ends a running approval. Nothing happens without a click.
	An AI agent's request is decided only on its page, below what the agent asks to run (AgentRequestDetails): the list
	offers Review, and Approve stays off until the details are shown, whose hash it sends.
-->
<template>
	<article
		:aria-labelledby="`${uid}-title`"
		class="rounded-xl border border-app-border bg-app-surface p-4 sm:p-5"
	>
		<div class="flex flex-wrap items-start justify-between gap-2">
			<div class="min-w-0">
				<h3
					:id="`${uid}-title`"
					class="text-[15px] font-semibold text-app-text"
				>
					<NuxtLink
						v-if="link"
						:to="requestPath(request.id)"
						class="hover:underline"
					>{{ title }}</NuxtLink>
					<template v-else>
						{{ title }}
					</template>
				</h3>
				<p class="mt-0.5 text-[13px] text-app-text-3">
					{{ request.requested_by || 'Someone' }} asked {{ formatWhen(request.created_at, now) }}
					{{ askedFor(request) }}
				</p>
			</div>
			<span :class="['inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold', toneClass]">
				{{ status.label }}
			</span>
		</div>

		<p class="mt-3 whitespace-pre-wrap break-words rounded-[10px] bg-app-surface-2 px-3 py-2 text-sm text-app-text">
			{{ request.reason }}
		</p>

		<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
			<dt class="text-app-text-3">
				Device
			</dt>
			<dd class="min-w-0 truncate text-app-text">
				<NuxtLink
					:to="`/dashboard/${encodeURIComponent(request.client_id)}`"
					class="text-app-link hover:underline"
				>
					{{ request.client_name || request.client_id }}
				</NuxtLink>
			</dd>
			<dt class="text-app-text-3">
				Access to
			</dt>
			<dd :class="isRecordedKind(request.kind) ? 'text-app-text' : 'font-mono text-app-text'">
				{{ scopeLabel(request) }}
			</dd>
			<template v-if="isRecordedKind(request.kind)">
				<dt class="sr-only">
					What it allows
				</dt>
				<dd class="col-span-2 text-app-text-3">
					{{ kindAllows(request.kind) }} {{ kindLimits(request.kind) }}
					<NuxtLink
						v-if="showRecordings"
						:to="approvalRecordingsPath(request.id)"
						class="text-app-link hover:underline"
					>Its recordings</NuxtLink>
				</dd>
			</template>
			<template v-if="request.decided_by">
				<dt class="text-app-text-3">
					{{ request.state === 'denied' ? 'Denied by' : 'Approved by' }}
				</dt>
				<dd class="text-app-text">
					{{ request.decided_by }}{{ request.decided_at ? `, ${formatWhen(request.decided_at, now)}` : '' }}
				</dd>
			</template>
			<template v-if="request.comment">
				<dt class="text-app-text-3">
					Comment
				</dt>
				<dd class="whitespace-pre-wrap break-words text-app-text">
					{{ request.comment }}
				</dd>
			</template>
			<template v-if="request.state === 'approved' && request.active && request.ends_at">
				<dt class="text-app-text-3">
					Ends
				</dt>
				<dd class="text-app-text">
					{{ formatWhen(request.ends_at, now) }}
					<span class="font-mono text-app-text-3">({{ formatCountdown(msLeft(request.ends_at, now)) }} left)</span>
				</dd>
			</template>
			<template v-else-if="request.ended_at">
				<dt class="text-app-text-3">
					Ended
				</dt>
				<dd class="text-app-text">
					{{ formatWhen(request.ended_at, now) }}<template v-if="request.ended_by && request.end_reason !== 'expired'">
						by {{ request.ended_by }}
					</template>
				</dd>
			</template>
		</dl>

		<AgentRequestDetails
			v-if="isAgent && !link"
			:key="request.state"
			class="mt-4"
			:request-id="request.id"
			@loaded="onDetails"
		/>
		<div
			v-if="isAgent && link && request.state === 'pending' && request.can_decide"
			class="mt-4 flex flex-wrap items-center gap-3 border-t border-app-border pt-4"
		>
			<AppButton :to="requestPath(request.id)">
				Review
			</AppButton>
			<span class="text-[13px] text-app-text-3">An AI agent’s request is decided on its page, after reading what it would run.</span>
		</div>

		<!-- Approvers decide a pending request. -->
		<form
			v-else-if="request.state === 'pending' && request.can_decide"
			class="mt-4 flex flex-col gap-3 border-t border-app-border pt-4"
			novalidate
			@submit.prevent="decide('approve')"
		>
			<div class="flex flex-wrap items-end gap-3">
				<div class="st-field">
					<span
						:id="`${uid}-minutes`"
						class="st-label"
					>Approve for</span>
					<div
						class="flex items-center gap-2"
						role="group"
						:aria-labelledby="`${uid}-minutes`"
					>
						<input
							:value="split.hours"
							class="st-ctl w-20"
							type="number"
							min="0"
							inputmode="numeric"
							aria-label="Hours"
							:disabled="!!busy"
							@input="minutes = joinMinutes(($event.target as HTMLInputElement).value, split.minutes)"
						>
						<span class="text-sm text-app-text-3">h</span>
						<input
							:value="split.minutes"
							class="st-ctl w-20"
							type="number"
							min="0"
							max="59"
							inputmode="numeric"
							aria-label="Minutes"
							:disabled="!!busy"
							@input="minutes = joinMinutes(split.hours, ($event.target as HTMLInputElement).value)"
						>
						<span class="text-sm text-app-text-3">min</span>
					</div>
				</div>
				<div class="st-field min-w-[200px] flex-1">
					<label
						class="st-label"
						:for="`${uid}-comment`"
					>Comment (optional)</label>
					<input
						:id="`${uid}-comment`"
						v-model="comment"
						class="st-ctl"
						type="text"
						maxlength="500"
						autocomplete="off"
						:disabled="!!busy"
					>
				</div>
			</div>
			<div
				v-if="narrowTo.length > 1"
				role="radiogroup"
				:aria-labelledby="`${uid}-as`"
				class="flex flex-col gap-1"
			>
				<span
					:id="`${uid}-as`"
					class="st-label"
				>Approve as</span>
				<label
					v-for="k in narrowTo"
					:key="k"
					class="flex min-h-[44px] cursor-pointer items-start gap-3 py-1"
				>
					<input
						v-model="approveAs"
						type="radio"
						:name="`${uid}-as-kind`"
						:value="k"
						class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
						:disabled="!!busy || !!unavailableAs(k)"
					>
					<span class="min-w-0">
						<span class="block text-sm text-app-text">{{ k === request.kind ? `As asked: ${kindLabel(k)}` : kindLabel(k) }}</span>
						<span
							v-if="unavailableAs(k) || (k === approveAs && k !== request.kind && isRecordedKind(k))"
							class="block text-[13px] text-app-text-3"
						>{{ unavailableAs(k) || (isRecordedKind(k) ? `${kindAllows(k)} ${kindLimits(k)}` : '') }}</span>
					</span>
				</label>
			</div>
			<div
				v-else-if="canNarrow"
				class="flex items-start gap-3"
			>
				<input
					:id="`${uid}-recorded`"
					v-model="recordedOnly"
					type="checkbox"
					class="mt-1 h-4 w-4 accent-app-accent"
					:disabled="!!busy"
					:aria-describedby="`${uid}-recorded-help`"
				>
				<div class="min-w-0">
					<label
						:for="`${uid}-recorded`"
						class="text-sm text-app-text"
					>Allow a recorded terminal only</label>
					<p
						:id="`${uid}-recorded-help`"
						class="mt-0.5 text-[13px] text-app-text-3"
					>
						{{ RECORDED_TERMINAL_ALLOWS }} {{ RECORDED_TERMINAL_LIMITS }}
					</p>
				</div>
			</div>
			<p class="text-[13px] text-app-text-3">
				{{ durationError || `As long as asked, or less. It starts now, and open sessions end when it ends.` }}
			</p>
			<p
				v-if="agentBlock"
				class="rounded-[10px] bg-app-warn-bg px-3 py-2 text-[13px] text-app-warn"
				role="alert"
			>
				{{ agentBlock }}
			</p>
			<div class="flex flex-wrap gap-2">
				<AppButton
					type="submit"
					:disabled="!!busy || !!durationError || !!agentBlock"
				>
					{{ busy === 'approve' ? 'Approving…' : 'Approve' }}
				</AppButton>
				<AppButton
					type="button"
					variant="secondary"
					:disabled="!!busy"
					@click="decide('deny')"
				>
					{{ busy === 'deny' ? 'Denying…' : 'Deny' }}
				</AppButton>
			</div>
		</form>
		<p
			v-else-if="request.state === 'pending' && !request.can_end"
			class="mt-4 text-[13px] text-app-text-3"
		>
			Waiting for an approver.
		</p>

		<div
			v-if="canEndNow"
			class="mt-4 flex flex-wrap items-center gap-3"
		>
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="!!busy"
				@click="end"
			>
				{{ busy === 'end' ? (request.state === 'pending' ? 'Cancelling…' : 'Ending…') : (request.state === 'pending' ? 'Cancel request' : 'End now') }}
			</AppButton>
			<span
				v-if="request.state === 'approved'"
				class="text-[13px] text-app-text-3"
			>Open sessions end within half a minute.</span>
		</div>

		<p
			v-if="error"
			class="mt-3 rounded-[10px] bg-app-danger-bg px-3 py-2 text-[13px] text-app-danger"
			role="alert"
		>
			{{ error }}
		</p>
	</article>
</template>

<script setup lang="ts">
import { useIntervalFn, useNow } from '@vueuse/core';
import AgentRequestDetails from '~/components/agentAccess/AgentRequestDetails.vue';
import { agentApproveBlock, type AgentRequestDetails as Details } from '~/utils/agentAccess';
import {
	RECORDED_TERMINAL_ALLOWS, RECORDED_TERMINAL_LIMITS, approvableKinds, approveBody, askedFor, durationProblem, formatCountdown, formatWhen,
	isRecordedKind, joinMinutes, kindAllows, kindLimits, kindName, kindUnavailable, msLeft, requestPath, scopeLabel, splitMinutes, stateLabel,
	type AccessKind, type AccessRequest, type KindChoice,
} from '~/utils/accessRequests';
import { approvalRecordingsPath } from '~/utils/recordings';

const props = defineProps<{ request: AccessRequest; link?: boolean }>();
const emit = defineEmits<{ (e: 'changed', request: AccessRequest | null): void }>();

const uid = useId();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const nowRef = useNow({ scheduler: cb => useIntervalFn(cb, 1000) });
const now = computed(() => nowRef.value.getTime());

const title = computed(() => `${props.request.client_name || props.request.client_id}: ${props.request.kind === 'device' && !props.request.service ? 'whole device' : scopeLabel(props.request)}`);

const { recordedTerminalAccess, recordedDesktopAccess, sessionRecording } = useCapabilities();
const { can } = usePermissions();
/** An approver may approve a request of the device as a recorded terminal only (never the other way). */
// not an AI agent's request: an approval of a recorded terminal would give an agent nothing
const canNarrow = computed(() => recordedTerminalAccess.value && props.request.kind === 'device' && !props.request.from_agent);
const recordedOnly = ref(false);
/**
 * On a server with recorded desktops: what an approver may approve the request as, what was asked or narrower (not
 * an AI agent's request, which a recorded kind would give nothing).
 */
const narrowTo = computed((): AccessKind[] => (recordedDesktopAccess.value && !props.request.from_agent && props.request.state === 'pending'
	? approvableKinds(props.request.kind)
	: []));
const approveAs = ref<AccessKind>(props.request.kind);
const kindLabel = (k: AccessKind) => (isRecordedKind(k) ? kindName(k) : props.request.service ? 'Only this service' : 'Whole device');
const kindChoices = ref<KindChoice[] | null>(null);
/** Why it can't be approved as a kind now ('' for what was asked: the server says why, if so). */
const unavailableAs = (k: AccessKind) => (k === props.request.kind ? '' : kindUnavailable(kindChoices.value, k));
watch(() => narrowTo.value.length > 1, (offer) => {
	if (!offer || kindChoices.value) return;
	$api.accessRequests.kinds().then((k) => {
		kindChoices.value = k;
	}).catch(() => {});
}, { immediate: true });
/** Its recordings, for those who may replay them (the server checks again). */
const showRecordings = computed(() => sessionRecording.value && can('recordings') && props.request.state === 'approved');
const status = computed(() => stateLabel(props.request));
const toneClass = computed(() => ({
	pending: 'bg-app-warn-bg text-app-warn',
	active: 'bg-app-ok-bg text-app-ok',
	ok: 'bg-app-ok-bg text-app-ok',
	muted: 'bg-app-chip text-app-text-3',
	danger: 'bg-app-danger-bg text-app-danger',
}[status.value.tone]));

const minutes = ref(props.request.minutes);
watch(() => props.request.minutes, (m) => {
	minutes.value = m;
});
const split = computed(() => splitMinutes(minutes.value));
const comment = ref('');
const durationError = computed(() => durationProblem(minutes.value, props.request.minutes));
const canEndNow = computed(() => props.request.can_end && (props.request.state === 'pending' || (props.request.state === 'approved' && props.request.active)));

// an agent's request: what its page showed, which approving needs
const isAgent = computed(() => props.request.from_agent);
const details = ref<Details | null>(null);
const detailsError = ref('loading');
const onDetails = (d: Details | null, err: string) => {
	details.value = d;
	detailsError.value = d || err ? err : 'loading';
};
const agentBlock = computed(() => {
	if (!isAgent.value) return '';
	if (detailsError.value === 'loading') return 'Approve is off until the details below have loaded.';
	return agentApproveBlock(details.value, detailsError.value);
});

const busy = ref<'approve' | 'deny' | 'end' | null>(null);
const error = ref('');

const run = async (what: 'approve' | 'deny' | 'end', call: () => Promise<AccessRequest | null>, done: string) => {
	if (busy.value) return;
	busy.value = what;
	error.value = '';
	try {
		const updated = await call();
		snackbar.add({ type: 'success', text: done });
		emit('changed', updated);
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		busy.value = null;
	}
};

const decide = (what: 'approve' | 'deny') => {
	const id = props.request.id;
	const note = comment.value.trim();
	if (what === 'approve') {
		if (durationError.value || agentBlock.value) return;
		return run('approve', () => $api.accessRequests.approve(id, approveBody({
			minutes: minutes.value !== props.request.minutes ? minutes.value : undefined,
			comment: note,
			...(narrowTo.value.length > 1
				? { kind: approveAs.value !== props.request.kind && isRecordedKind(approveAs.value) ? approveAs.value : undefined }
				: { recordedTerminal: canNarrow.value && recordedOnly.value }),
			detailsHash: isAgent.value && details.value ? details.value.details_hash : undefined,
		})), approvedText());
	}
	return run('deny', () => $api.accessRequests.deny(id, note ? { comment: note } : {}), 'Denied');
};

const approvedText = () => {
	if (narrowTo.value.length > 1) return approveAs.value !== props.request.kind && isRecordedKind(approveAs.value) ? `Approved as ${kindName(approveAs.value).toLowerCase()}` : 'Approved';
	return recordedOnly.value ? 'Approved as a recorded terminal only' : 'Approved';
};

const end = () => run('end', () => $api.accessRequests.end(props.request.id), props.request.state === 'pending' ? 'Request cancelled' : 'Access ended');
</script>

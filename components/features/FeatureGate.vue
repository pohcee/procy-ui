<!--
	In front of a feature that only Procy's operators turn on (utils/features.ts): while it is off, says so and lets an
	administrator ask for it (with an optional message), withdraw the request, or ask again after a refusal. When the
	feature is on, on a standalone server, or on a server without operator-enabled features, it shows its slot.
-->
<template>
	<slot v-if="view.kind === 'on'" />
	<div
		v-else
		class="flex flex-col gap-3 rounded-[10px] border border-app-border bg-app-surface-2 p-3.5 text-[13px] text-app-text-2"
		role="status"
	>
		<div class="flex items-start gap-2.5">
			<Lock
				class="mt-px h-4 w-4 shrink-0 text-app-text-3"
				aria-hidden="true"
			/>
			<div class="min-w-0 flex-1">
				<p class="font-medium text-app-text">
					{{ lines.title }}
				</p>
				<p
					v-if="what"
					class="mt-0.5"
				>
					{{ what }}
				</p>
				<p class="mt-0.5 [overflow-wrap:anywhere]">
					{{ lines.detail }}
				</p>
				<p
					v-if="view.kind === 'asked' && view.request.message"
					class="mt-1 italic text-app-text-3 [overflow-wrap:anywhere]"
				>
					“{{ view.request.message }}”
				</p>
			</div>
			<AppButton
				v-if="isAdmin"
				size="sm"
				:variant="view.kind === 'asked' ? 'secondary' : 'sky'"
				:disabled="busy"
				@click="view.kind === 'asked' ? withdraw() : openAsk()"
			>
				{{ lines.action }}
			</AppButton>
		</div>
		<p
			v-if="!isAdmin"
			class="text-app-text-3"
		>
			{{ t('Only administrators can ask for it.') }}
		</p>
		<p
			v-if="error"
			role="alert"
			class="text-app-danger [overflow-wrap:anywhere]"
		>
			{{ error }}
		</p>

		<Modal
			v-model="askOpen"
			:title="t('Ask Procy’s operators to turn it on')"
			:ok-text="busy ? t('Sending…') : t('Send request')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="busy"
			@ok="ask"
		>
			<div class="flex flex-col gap-2">
				<p
					v-if="what"
					class="text-sm text-app-text-2"
				>
					{{ what }}
				</p>
				<label
					:for="`${uid}-message`"
					class="text-sm font-medium text-app-text"
				>{{ t('Message') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
				<textarea
					:id="`${uid}-message`"
					v-model="message"
					rows="3"
					maxlength="1000"
					class="st-ctl"
					:placeholder="t('What you need it for')"
				/>
				<p class="text-[13px] text-app-text-3">
					{{ t('The operators are emailed. You and the other administrators get their answer by email.') }}
				</p>
			</div>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import { Lock } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import type { FeatureKey } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { gateLines, gateView } from '~/utils/features';
import { t } from '~/utils/i18n';

const props = defineProps<{
	feature: FeatureKey;
	isAdmin: boolean;
	/** What the feature is, in one sentence, for the notice and the request. */
	what?: string;
}>();

const uid = useId();
const snackbar = useSnackbar();
const { $api } = useNuxtApp();
const { stateOf, load } = useFeatures();

const view = computed(() => gateView(stateOf(props.feature)));
const lines = computed(() => gateLines(view.value));

const askOpen = ref(false);
const message = ref('');
const busy = ref(false);
const error = ref('');

const openAsk = () => {
	message.value = '';
	error.value = '';
	askOpen.value = true;
};

const ask = async () => {
	busy.value = true;
	error.value = '';
	try {
		await $api.features.request(props.feature, message.value.trim());
		askOpen.value = false;
		snackbar.add({ type: 'success', text: t('Request sent to Procy’s operators') });
		await load(true);
	}
	catch (e) {
		askOpen.value = false;
		error.value = t('Couldn’t send the request: {reason}', { reason: apiErrorMessage(e) });
		await load(true);
	}
	finally {
		busy.value = false;
	}
};

const withdraw = async () => {
	busy.value = true;
	error.value = '';
	try {
		await $api.features.withdraw(props.feature);
		snackbar.add({ type: 'success', text: t('Request withdrawn') });
	}
	catch (e) {
		error.value = t('Couldn’t withdraw the request: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		await load(true);
		busy.value = false;
	}
};
</script>

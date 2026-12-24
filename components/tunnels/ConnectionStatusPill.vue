<template>
	<!-- A tunnel connection's outcome: allowed / denied by the ACL / failed to reach the device. Icon + label, never colour alone. -->
	<span
		:class="[
			'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-semibold',
			status === 'allowed' ? 'bg-app-ok-bg text-app-ok' : status === 'denied' ? 'bg-app-danger-bg text-app-danger' : status === 'failed' ? 'bg-app-warn-bg text-app-warn' : 'bg-app-chip text-app-text-3',
		]"
		:title="hint"
	>
		<component
			:is="status === 'allowed' ? CircleCheck : status === 'denied' ? Ban : status === 'failed' ? CircleAlert : CircleQuestionMark"
			class="h-3.5 w-3.5 shrink-0"
			:stroke-width="2.4"
			aria-hidden="true"
		/>
		<span class="sr-only">{{ t('Status:') }}</span>
		{{ status ? CONNECTION_STATUS_LABELS[status] : t('Unknown') }}
		<span
			v-if="status === 'denied' && attempts > 1"
			class="font-medium"
		>× {{ formatCount(attempts) }}</span>
	</span>
</template>

<script setup lang="ts">
import { Ban, CircleAlert, CircleCheck, CircleQuestionMark } from 'lucide-vue-next';
import { t, tc, tn } from '~/utils/i18n';
import { CONNECTION_STATUS_LABELS, type ConnectionStatus } from '~/utils/tunnelActivity';
import { formatCount } from '~/utils/usage';

const props = withDefaults(defineProps<{ status: ConnectionStatus | ''; attempts?: number; door?: boolean }>(), { attempts: 1, door: false });

const hint = computed(() => {
	if (props.door) {
		if (props.status === 'allowed') return t('The address is in the tunnel’s allowed sources');
		if (props.status === 'denied') return props.attempts > 1 ? tn('Refused, {n} attempt in this minute', 'Refused, {n} attempts in this minute', props.attempts) : tc('connection', 'Refused');
		if (props.status === 'failed') return t('Allowed, but the connection couldn’t be made');
	}
	if (props.status === 'allowed') return t('The tunnel’s IP allow-list let this address in');
	if (props.status === 'denied') {
		return props.attempts > 1
			? tn('Turned away by the IP allow-list, {n} attempt in this minute', 'Turned away by the IP allow-list, {n} attempts in this minute', props.attempts)
			: t('Turned away by the IP allow-list');
	}
	if (props.status === 'failed') return t('Allowed, but the device couldn’t be reached');
	return undefined;
});
</script>

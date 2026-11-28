<template>
	<!-- Whether a connection is still open, closed, or lost (its server restarted before it ended), and how long it lasted. -->
	<span class="inline-flex flex-col">
		<span
			class="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium"
			:class="state === 'active' ? 'text-app-ok' : state === 'lost' ? 'text-app-warn' : 'text-app-text-2'"
			:title="hint"
		>
			<span
				:class="['h-2 w-2 shrink-0 rounded-full', state === 'active' ? 'bg-app-ok' : state === 'lost' ? 'bg-app-warn' : 'bg-app-text-4']"
				aria-hidden="true"
			/>
			{{ state ? CONNECTION_STATE_LABELS[state] : '—' }}
		</span>
		<span
			v-if="duration && duration !== '—'"
			class="whitespace-nowrap text-xs text-app-text-3"
		>{{ live ? `for ${duration}` : duration }}</span>
	</span>
</template>

<script setup lang="ts">
import { CONNECTION_STATE_LABELS, type ConnectionState } from '~/utils/tunnelActivity';

const props = defineProps<{ state: ConnectionState | ''; duration?: string; live?: boolean }>();

const HINTS: Record<ConnectionState, string> = {
	active: 'Still open',
	closed: 'Ended',
	lost: 'No end was recorded: the server that carried it restarted or went away',
};
const hint = computed(() => (props.state ? HINTS[props.state] : undefined));
</script>

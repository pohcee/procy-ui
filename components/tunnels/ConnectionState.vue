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
		>{{ live ? t('for {duration}', { duration }) : duration }}</span>
	</span>
</template>

<script setup lang="ts">
import { t, tc } from '~/utils/i18n';
import { CONNECTION_STATE_LABELS, type ConnectionState } from '~/utils/tunnelActivity';

const props = defineProps<{ state: ConnectionState | ''; duration?: string; live?: boolean }>();

const hint = computed(() => (props.state
	? { active: tc('connection', 'Still open'), closed: tc('connection', 'Ended'), lost: t('No end was recorded: the server that carried it restarted or went away') }[props.state]
	: undefined));
</script>

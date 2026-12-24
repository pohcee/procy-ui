<template>
	<!-- How a tunnel is doing: for one to a device when it closes, for one between devices whether both ends work. -->
	<div
		v-if="row.kind === 'device'"
		class="flex min-w-0 flex-col items-start gap-1 text-xs text-app-text-3"
	>
		<span class="inline-flex items-center gap-1.5 rounded-md bg-app-ok-bg px-2 py-[3px] font-semibold text-app-ok">
			<CircleCheck
				class="h-3.5 w-3.5 shrink-0"
				:stroke-width="2.4"
				aria-hidden="true"
			/>
			<span class="sr-only">{{ t('Status:') }}</span>
			{{ tc('state', 'Open') }}
		</span>
		<span :class="row.tunnel.closes.never ? 'font-semibold text-app-warn' : 'text-app-text-2'">
			{{ row.tunnel.closes.text }}
		</span>
		<span class="[overflow-wrap:anywhere]">{{ row.tunnel.opened }}</span>
		<span
			v-if="bytes"
			:title="split"
		>{{ t('{bytes} transferred', { bytes: bytes.total }) }}<span class="sr-only"> ({{ split }})</span></span>
	</div>
	<div
		v-else
		class="min-w-0"
	>
		<DoorStatusPill :door="row.door" />
		<span
			v-if="detail"
			class="mt-1 line-clamp-3 text-xs text-app-text-3 [overflow-wrap:anywhere]"
		>{{ detail }}</span>
	</div>
</template>

<script setup lang="ts">
import { CircleCheck } from 'lucide-vue-next';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import { doorStatus } from '~/utils/doors';
import { t, tc } from '~/utils/i18n';
import type { TunnelListRow } from '~/utils/tunnelList';
import { tunnelBytesLabel } from '~/utils/usage';

const props = defineProps<{ row: TunnelListRow<TunnelRow> }>();

// Bytes a metered tunnel carried: total, with the split by direction.
const bytes = computed(() => (props.row.kind === 'device' ? tunnelBytesLabel(props.row.tunnel.bytes) : null));
const split = computed(() => (bytes.value ? t('{toUser} to the user, {toDevice} to the device', { toUser: bytes.value.toUser, toDevice: bytes.value.toDevice }) : ''));
const detail = computed(() => (props.row.kind === 'between' ? doorStatus(props.row.door).detail : ''));
</script>

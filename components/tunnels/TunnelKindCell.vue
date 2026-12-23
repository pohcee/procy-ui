<template>
	<!-- What a tunnel is called, and its kind. -->
	<div class="flex min-w-0 flex-col items-start gap-1">
		<template v-if="row.kind === 'device'">
			<span class="flex max-w-full flex-wrap items-center gap-1.5">
				<span :class="['whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-semibold', row.tunnel.badge.class]">{{ row.tunnel.badge.label }}</span>
				<span
					v-if="row.tunnel.http_proxy"
					class="whitespace-nowrap rounded-md bg-app-chip px-2 py-[3px] text-xs font-medium text-app-text-2"
				>proxy</span>
				<span
					v-if="row.tunnel.protocol && row.tunnel.protocol !== 'tcp'"
					class="text-xs text-app-text-3"
				>{{ row.tunnel.protocol }}</span>
			</span>
			<span
				v-if="row.tunnel.name"
				class="text-[13px] text-app-text [overflow-wrap:anywhere]"
			>{{ row.tunnel.name }}</span>
			<span class="text-xs text-app-text-3">To a device</span>
		</template>
		<template v-else>
			<NuxtLink
				:to="betweenLink(row.door.id)"
				class="rounded text-[13px] font-medium text-app-text [overflow-wrap:anywhere] hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
			>
				{{ row.door.name }}
			</NuxtLink>
			<span class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-app-text-3">Between devices <BetaChip /></span>
			<span
				v-if="deviceId"
				class="text-xs text-app-text-3"
			>This is {{ isGroup(row.door) ? 'an' : 'the' }} {{ row.door.entryIds.includes(deviceId) ? 'entry' : 'exit' }} device</span>
		</template>
	</div>
</template>

<script setup lang="ts">
import BetaChip from '~/components/doors/BetaChip.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import { isGroup } from '~/utils/doors';
import { betweenLink, type TunnelListRow } from '~/utils/tunnelList';

/** `deviceId`: the device whose page this is. */
defineProps<{ row: TunnelListRow<TunnelRow>; deviceId?: string }>();
</script>

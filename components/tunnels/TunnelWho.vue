<template>
	<!-- Who may connect to a tunnel, and the way to who did. -->
	<div class="min-w-0 text-[13px]">
		<OpenToAnyBadge v-if="row.kind === 'device' && row.tunnel.openToAll" />
		<span
			v-else-if="row.kind === 'web'"
			class="text-app-text"
		>{{ t('Pages with a token from your application') }}</span>
		<ul
			v-else
			class="font-mono text-app-text"
		>
			<li
				v-for="source in sources.slice(0, SHOWN)"
				:key="source"
				class="[overflow-wrap:anywhere]"
			>
				{{ source }}
			</li>
			<li
				v-if="sources.length > SHOWN"
				class="font-sans text-xs text-app-text-3"
				:title="sources.join(', ')"
			>
				{{ tn('and {n} more', 'and {n} more', sources.length - SHOWN) }}
			</li>
		</ul>
		<NuxtLink
			v-if="tunnelActivity && activity"
			:to="activity.to"
			class="mt-1 flex w-fit items-center gap-1 rounded text-xs font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
			:aria-label="activity.label"
		>
			<Waypoints
				class="h-3.5 w-3.5"
				aria-hidden="true"
			/>
			{{ t('Activity') }}
		</NuxtLink>
	</div>
</template>

<script setup lang="ts">
import { Waypoints } from 'lucide-vue-next';
import OpenToAnyBadge from '~/components/tunnels/OpenToAnyBadge.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import { sourceText } from '~/utils/doors';
import { t, tn } from '~/utils/i18n';
import { activityLink } from '~/utils/tunnelActivity';
import type { TunnelListRow } from '~/utils/tunnelList';

const SHOWN = 3;

const props = defineProps<{ row: TunnelListRow<TunnelRow> }>();
const { tunnelActivity } = useCapabilities();

const sources = computed(() => (props.row.kind === 'device'
	? (props.row.tunnel.acl ?? '').split(',').map(s => s.trim()).filter(Boolean)
	: props.row.kind === 'between' ? props.row.door.sources.map(sourceText) : []));
const activity = computed(() => {
	if (props.row.kind === 'between') return { to: activityLink(props.row.door.entryId, props.row.door.id), label: t('Activity of {name}', { name: props.row.door.name }) };
	// Web pages aren't in the tunnel activity: the server doesn't see them.
	if (props.row.kind === 'web') return null;
	const tunnel = props.row.tunnel;
	return { to: activityLink(tunnel.client_id, tunnel.id), label: t('Activity of the tunnel to {device} on port {port}', { device: tunnel.client_name, port: String(tunnel.lport) }) };
});
</script>

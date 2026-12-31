<template>
	<!-- A connection through a tunnel between devices, in Tunnel activity. -->
	<div class="min-w-0 max-w-[260px] whitespace-normal">
		<NuxtLink
			v-if="name && linked"
			:to="betweenLink(connection.tunnelId)"
			class="rounded font-medium text-app-text [overflow-wrap:anywhere] hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
		>{{ name }}</NuxtLink>
		<span
			v-if="door?.target"
			:class="name ? 'block break-all font-mono text-xs text-app-text-2' : 'break-all font-mono text-app-text'"
		>→ {{ door.target }}</span>
		<span class="block text-xs text-app-text-3 [overflow-wrap:anywhere]">{{ t('Between devices') }}<template v-if="door?.encrypted"> · {{ door.encrypted }}</template><template v-if="connection.direct"> · {{ t('Direct') }}</template></span>
	</div>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { betweenLink } from '~/utils/tunnelList';
import { doorOf, type TunnelConnection } from '~/utils/tunnelActivity';

/** `name`: the door's, when the user may see it. */
const props = defineProps<{ connection: TunnelConnection; name?: string; linked?: boolean }>();
const door = computed(() => doorOf(props.connection));
</script>

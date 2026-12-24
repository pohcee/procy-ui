<template>
	<!-- Row actions for an active tunnel: Connect / Open (per the user's preferences), and Close. -->
	<TunnelConnectButton
		v-if="tunnelKind(tunnel) !== 'other'"
		:tunnel="tunnel"
		:device-name="tunnel.client_name"
		@connected="$emit('connect')"
	/>
	<AppButton
		v-else
		variant="secondary"
		size="sm"
		:aria-label="t('How to connect to {device} port {port}', { device: tunnel.client_name, port: String(tunnel.lport) })"
		@click="$emit('connect')"
	>
		{{ t('Details') }}
	</AppButton>
	<AppButton
		v-if="tunnel.tunnel_url"
		variant="ghost"
		size="sm"
		:class="compact ? '!px-0 w-9' : ''"
		:title="t('Copy the address')"
		:aria-label="t('Copy the address of the tunnel to {device} on port {port}', { device: tunnel.client_name, port: String(tunnel.lport) })"
		@click="copyUrl"
	>
		<Copy
			class="h-4 w-4"
			aria-hidden="true"
		/>
		<template v-if="!compact">
			{{ t('Copy address') }}
		</template>
	</AppButton>
	<AppButton
		variant="danger"
		size="sm"
		:class="compact ? '!px-0 w-9' : ''"
		:title="compact ? t('Close tunnel') : undefined"
		:aria-label="t('Close tunnel to {device} on port {port}', { device: tunnel.client_name, port: String(tunnel.lport) })"
		@click="$emit('close')"
	>
		<X
			v-if="compact"
			class="h-4 w-4"
			aria-hidden="true"
		/>
		<template v-else>
			{{ t('Close') }}
		</template>
	</AppButton>
</template>

<script setup lang="ts">
import { Copy, X } from 'lucide-vue-next';
import TunnelConnectButton from '~/components/tunnels/TunnelConnectButton.vue';
import { tunnelKind } from '~/composables/useTunnelConnect';
import { copyText } from '~/utils/clipboard';
import { t } from '~/utils/i18n';

const props = defineProps<{ tunnel: TunnelRow; compact?: boolean }>();
defineEmits<{ (e: 'connect' | 'close'): void }>();

const snackbar = useSnackbar();
const copyUrl = async () => {
	const copied = await copyText(props.tunnel.tunnel_url);
	snackbar.add(copied ? { type: 'success', text: t('Address copied') } : { type: 'error', text: t('Could not copy to the clipboard') });
};
</script>

<script lang="ts">
/** A tunnel row as shown on the Tunnels page (tunnel + derived display fields). */
export type TunnelRow = import('~/types').Tunnel & {
	client_name: string;
	badge: { label: string; class: string };
	destination: string;
	openToAll: boolean;
	closes: { text: string; inline: string; never: boolean };
	/** "Opened 5 minutes ago". */
	opened: string;
	createdAgo: string;
	isWeb: boolean;
	isRdp: boolean;
	isSsh: boolean;
};
</script>

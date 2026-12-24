<template>
	<!-- Closing an open tunnel to a device, which disconnects whoever uses it. -->
	<Modal
		v-model="open"
		:title="t('Close tunnel?')"
		:ok-text="t('Close tunnel')"
		:cancel-text="t('Cancel')"
		:show-cancel="true"
		@ok="closeTunnel"
	>
		<p class="text-sm text-app-text-2">
			<AppRich :text="t('The tunnel to {device} on server port {port} will be closed. Anyone connected through it is disconnected.')">
				<template #device>
					<span class="font-mono font-medium text-app-text">{{ tunnel?.client_name }}</span>
				</template>
				<template #port>
					<span class="font-mono font-medium text-app-text">{{ tunnel?.lport }}</span>
				</template>
			</AppRich>
		</p>
	</Modal>
</template>

<script setup lang="ts">
import Modal from '~/components/Modal.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import { t } from '~/utils/i18n';

const props = defineProps<{ tunnel: TunnelRow | null }>();
const emit = defineEmits<{ (e: 'closed'): void }>();
const open = defineModel<boolean>({ required: true });

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const closeTunnel = async () => {
	if (!props.tunnel) return;
	try {
		// force: the dialog warns that connected sessions are dropped (rportd refuses otherwise, 409).
		await $api.clients.deleteTunnel(props.tunnel.client_id, props.tunnel.id, true);
		snackbar.add({ type: 'success', text: t('Tunnel closed') });
		open.value = false;
	}
	catch (err) {
		snackbar.add({ type: 'error', text: t('Could not close the tunnel: {reason}', { reason: apiErrorMessage(err) }) });
	}
	emit('closed');
};
</script>

<template>
	<!-- Closing an open tunnel to a device, which disconnects whoever uses it. -->
	<Modal
		v-model="open"
		title="Close tunnel?"
		ok-text="Close tunnel"
		cancel-text="Cancel"
		:show-cancel="true"
		@ok="closeTunnel"
	>
		<p class="text-sm text-app-text-2">
			The tunnel to <span class="font-mono font-medium text-app-text">{{ tunnel?.client_name }}</span>
			on server port <span class="font-mono font-medium text-app-text">{{ tunnel?.lport }}</span> will be closed. Anyone connected through it is disconnected.
		</p>
	</Modal>
</template>

<script setup lang="ts">
import Modal from '~/components/Modal.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';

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
		snackbar.add({ type: 'success', text: 'Tunnel closed' });
		open.value = false;
	}
	catch (err) {
		snackbar.add({ type: 'error', text: `Could not close the tunnel: ${apiErrorMessage(err)}` });
	}
	emit('closed');
};
</script>

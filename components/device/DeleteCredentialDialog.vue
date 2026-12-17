<template>
	<!-- Asks before a saved sign-in or shared drive is deleted. -->
	<Modal
		v-model="isOpen"
		:title="shared ? 'Delete shared drive?' : 'Delete credential?'"
		ok-text="Delete"
		cancel-text="Cancel"
		:show-cancel="true"
		@ok="confirm"
	>
		<p
			v-if="credential && shared"
			class="text-sm text-app-text-2"
		>
			Delete <span class="break-all font-mono font-semibold text-app-text">{{ addressText(credential) }}</span> and its sign-in
			<span class="break-all font-mono text-app-text">{{ accountName(credential) }}</span> from {{ clientName }}?
			The files on it stay, but nobody can map it with this sign-in any more. This can’t be undone.
		</p>
		<p
			v-else-if="credential"
			class="text-sm text-app-text-2"
		>
			Delete the {{ typeLabel(credential.type) }} credential
			<span class="break-all font-mono font-semibold text-app-text">{{ accountName(credential) }}</span>
			from {{ clientName }}? Nobody can connect with it any more. This can’t be undone.
		</p>
	</Modal>
</template>

<script setup lang="ts">
import Modal from '~/components/Modal.vue';
import { httpStatusOf } from '~/utils/apiStatus';
import { accountName, addressText, credentialErrorMessage, typeLabel } from '~/utils/credentials';
import type { Credential } from '~/types';

const props = defineProps<{ clientId: string; clientName: string }>();
/** Also when somebody else deleted it already: show what is left. */
const emit = defineEmits<{ (e: 'deleted'): void }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const isOpen = ref(false);
const credential = ref<Credential | null>(null);
const shared = computed(() => credential.value?.type === 'smb');
let deleting = false;

const confirm = async () => {
	if (!credential.value || deleting) return;
	deleting = true;
	try {
		await $api.credentials.delete(props.clientId, credential.value.id);
		snackbar.add({ type: 'success', text: shared.value ? 'Shared drive deleted' : 'Credential deleted' });
	}
	catch (e) {
		if (httpStatusOf(e) !== 404) {
			snackbar.add({ type: 'error', text: credentialErrorMessage(e) });
			return;
		}
	}
	finally {
		deleting = false;
	}
	isOpen.value = false;
	emit('deleted');
};

defineExpose({
	openFor: (c: Credential) => {
		credential.value = c;
		isOpen.value = true;
	},
});
</script>

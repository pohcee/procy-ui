<template>
	<AddClientModal
		ref="addClientModal"
		@save="create"
	/>
	<InstallClientModal
		ref="installClientModal"
		@save="installClientModal?.close()"
	/>
</template>

<script setup lang="ts">
/**
 * Adding client access, from every place that offers it: creates the credentials, then shows the install commands for
 * them. The two belong together, because a server on Postgres keeps only a hash of the password: right after creating
 * is the only time the install link can be made without replacing the password.
 */
import AddClientModal from '~/components/clients/AddClientModal.vue';
import InstallClientModal from '~/components/clients/InstallClientModal.vue';
import type { ClientAuth } from '~/types';
import { t } from '~/utils/i18n';

const emit = defineEmits<{ created: [id: string] }>();

const snackbar = useSnackbar();
const statusStore = useStatusStore();
const { createClientAccess } = useClientAccess();

const addClientModal = ref<InstanceType<typeof AddClientModal> | null>(null);
const installClientModal = ref<InstanceType<typeof InstallClientModal> | null>(null);

const open = () => {
	addClientModal.value?.open();
};

const create = async (data: ClientAuth) => {
	const client = { ...data };
	try {
		await createClientAccess(client);
	}
	catch (e) {
		console.error('Error creating client access:', e);
		snackbar.add({ type: 'error', text: t('Could not create the device credential') });
		return;
	}
	addClientModal.value?.close();
	snackbar.add({ type: 'success', text: t('Device credential {id} created', { id: client.id }) });
	emit('created', client.id);
	if (!statusStore.status?.connect_url) {
		await statusStore.loadStatus();
	}
	await installClientModal.value?.open(client, statusStore.status);
};

defineExpose({ open });
</script>

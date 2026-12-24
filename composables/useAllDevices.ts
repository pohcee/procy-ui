import type { Client } from '~/types';
import { t } from '~/utils/i18n';

/** Every device the user may see, for pickers and the map. What was loaded before stays after a failure. */
export const useAllDevices = () => {
	const { $api } = useNuxtApp();
	const devices = ref<Client[]>([]);
	const loading = ref(false);
	const loaded = ref(false);
	const error = ref('');

	const load = async () => {
		if (loading.value) return;
		loading.value = true;
		try {
			devices.value = await $api.clients.listAll();
			error.value = '';
		}
		catch (e) {
			error.value = t('Couldn’t load the devices: {error}.', { error: apiErrorMessage(e).replace(/[.\s]+$/, '') });
		}
		finally {
			loading.value = false;
			loaded.value = true;
		}
	};

	return { devices, loading, loaded, error, load };
};

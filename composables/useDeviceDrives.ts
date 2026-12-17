import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import type { Drive } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';

/** The drives that are mapped from a device now, asked for every 20 seconds while the page is visible. */
export const useDeviceDrives = (clientId: string) => {
	const { $api } = useNuxtApp();
	const drives = ref<Drive[]>([]);
	const state = ref<'loading' | 'error' | 'ready'>('loading');
	const errorText = ref('');

	// Only the latest answer counts.
	let asked = 0;
	const load = async (first = true) => {
		const current = ++asked;
		try {
			const list = await $api.drives.ofDevice(clientId, first ? undefined : { retry: false });
			if (current !== asked) return;
			drives.value = list;
			state.value = 'ready';
		}
		catch (e) {
			if (current !== asked || state.value === 'ready') return;
			errorText.value = apiErrorMessage(e);
			state.value = 'error';
		}
	};
	onMounted(() => load());

	const visibility = useDocumentVisibility();
	useIntervalFn(() => {
		if (visibility.value === 'visible') void load(false);
	}, 20_000);

	const disconnect = async (drive: Drive) => {
		try {
			await $api.drives.disconnect(clientId, drive.id);
		}
		catch (e) {
			// Disconnected in the meantime.
			if (httpStatusOf(e) !== 404) throw e;
		}
		drives.value = drives.value.filter(d => d.id !== drive.id);
		await load(false);
	};

	const retry = () => {
		state.value = 'loading';
		return load();
	};
	return { drives, state, errorText, retry, disconnect };
};

import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import type { DeviceStorage, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';

/** How often the tab asks for news while it is seen: copies move fast during a first run. */
const REFRESH_MS = 10_000;

/** A device's copies and cloud drives with their states, and the organization's storage locations. */
export const useDeviceStorage = (clientId: string) => {
	const { $api } = useNuxtApp();
	const data = ref<DeviceStorage | null>(null);
	const locations = ref<StorageLocation[]>([]);
	const state = ref<'loading' | 'error' | 'ready'>('loading');
	const errorText = ref('');

	// Only the latest answer counts.
	let asked = 0;
	const load = async (first = false) => {
		const current = ++asked;
		const options = first ? undefined : { retry: false as const };
		try {
			const [storage, list] = await Promise.all([$api.storage.ofDevice(clientId, options), $api.storage.locations(options)]);
			if (current !== asked) return;
			data.value = storage;
			locations.value = list;
			state.value = 'ready';
		}
		catch (e) {
			if (current !== asked || state.value === 'ready') return;
			errorText.value = apiErrorMessage(e);
			state.value = 'error';
		}
	};
	onMounted(() => load(true));

	const visibility = useDocumentVisibility();
	useIntervalFn(() => {
		if (visibility.value === 'visible' && state.value !== 'loading') void load();
	}, REFRESH_MS);

	const retry = () => {
		state.value = 'loading';
		return load(true);
	};
	return { data, locations, state, errorText, load, retry };
};

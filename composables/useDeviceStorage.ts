import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import type { DeviceStorage, StorageLocation } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { withSharedLocation } from '~/utils/sharedStorage';

/** How often the tab asks for news while it is seen: copies move fast during a first run. */
const REFRESH_MS = 10_000;

/** A device's copies and cloud drives with their states, and the organization's storage locations. */
export const useDeviceStorage = (clientId: string) => {
	const { $api } = useNuxtApp();
	const data = ref<DeviceStorage | null>(null);
	const locations = ref<StorageLocation[]>([]);
	const state = ref<'loading' | 'error' | 'ready'>('loading');
	const errorText = ref('');

	const { isAdmin, profileReady } = useIsAdmin();
	const shared = useSharedStorage();

	// The locations, for names and the dialogs' choices. They rarely change, so they are asked for once and after a
	// save, not every 10 s. Administrators get them all; everyone else (GET /storage/locations is administrators')
	// gets the ones their devices use. Without them the tab still shows the copies and drives.
	const loadLocations = async () => {
		if (!profileReady.value) return;
		try {
			const [list] = await Promise.all([isAdmin.value ? $api.storage.locations() : $api.storage.overview().then(o => o.locations), shared.load(true)]);
			// Shared storage is a location too (id `shared`): copies and drives follow it wherever it lives.
			locations.value = withSharedLocation(list, shared.settings.value);
		}
		catch {
			// What was loaded before stays.
		}
	};
	watch(profileReady, ready => ready && loadLocations(), { immediate: true });

	// Only the latest answer counts.
	let asked = 0;
	const load = async (first = false) => {
		const current = ++asked;
		const options = first ? undefined : { retry: false as const };
		try {
			const storage = await $api.storage.ofDevice(clientId, options);
			if (current !== asked) return;
			data.value = storage;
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
		void loadLocations();
		return load(true);
	};
	return { data, locations, state, errorText, load, loadLocations, retry };
};

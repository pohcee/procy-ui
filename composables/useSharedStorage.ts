import type { SharedStorageSettings } from '~/types';

/**
 * The organization's shared storage settings (GET /shared-storage), asked for once and shared: copies, device drives
 * and the Tunnels page show it as the location `shared`. Null on a server without it, or while it can't be read.
 */
export const useSharedStorage = () => {
	const { $api } = useNuxtApp();
	const { storage } = useCapabilities();
	const settings = useState<SharedStorageSettings | null>('procy-shared-storage', () => null);
	const asked = useState<Promise<void> | null>('procy-shared-storage-asked', () => null);

	const load = (force = false): Promise<void> => {
		if (!storage.value) return Promise.resolve();
		if (asked.value && !force) return asked.value;
		const p = $api.sharedStorage.settings({ retry: false }).then((s) => {
			settings.value = s;
		}, () => {
			// A server without shared storage (404), or it can't be read now: no shared location.
		});
		asked.value = p;
		return p;
	};
	if (import.meta.client) watch(storage, () => void load(), { immediate: true });

	return { settings, load };
};

import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import type { DirectOutlook } from '~/utils/direct';

const REFRESH_MS = 60_000;

/** What to expect of the direct connections of each device that uses them, by ID, kept up to date while it is looked at. */
export const useDirectStatus = () => {
	const { $api } = useNuxtApp();
	const { directConnections } = useCapabilities();
	const status = ref<Record<string, DirectOutlook>>({});
	const load = async () => {
		if (!directConnections.value) return;
		try {
			status.value = await $api.direct.status();
		}
		catch {
			// A hint: without it, the list shows the rest, and what was known stays.
		}
	};
	watch(directConnections, load, { immediate: true });
	const visibility = useDocumentVisibility();
	useIntervalFn(() => {
		if (visibility.value === 'visible') void load();
	}, REFRESH_MS);
	return { status, any: computed(() => Object.keys(status.value).length > 0), load };
};

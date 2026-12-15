import { useEventListener } from '@vueuse/core';

/** Loads the user's preferences after signing in, and saves waiting changes when the page closes. For app.vue. */
export const usePreferencesSync = () => {
	const tokenStore = useTokenStore();
	const statusStore = useStatusStore();
	const preferences = usePreferencesStore();

	watch(() => tokenStore.authenticated && statusStore.isEnabled('credentials'), (available) => {
		// When this fails, the browser's copy is used and the next change or visit to the settings tries again.
		if (available) preferences.load().catch(() => {});
	}, { immediate: true });

	useEventListener(window, 'pagehide', () => preferences.flush({ closing: true }));
};

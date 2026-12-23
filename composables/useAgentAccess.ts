import { createGlobalState } from '@vueuse/core';
import { readAuthToken } from '~/utils/authToken';
import type { AgentSettings } from '~/utils/agentAccess';

/**
 * AI agent access, shared by the settings navigation and the page. Administrators only. `available` is false on a
 * server without the feature (404), for everyone else and for platform operators: then nothing is shown.
 */
export const useAgentAccess = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const tokenStore = useTokenStore();
	const { operator } = useCapabilities();
	const { isAdmin } = useIsAdmin();

	const settings = ref<AgentSettings | null>(null);
	const available = ref(false);
	const loaded = ref(false);

	let asked: Promise<void> | null = null;
	const load = (): Promise<void> => {
		if (!readAuthToken() || !isAdmin.value || operator.value) return Promise.resolve();
		asked ??= (async () => {
			try {
				settings.value = await $api.agentAccess.settings();
			}
			catch {
				settings.value = null;
			}
			finally {
				available.value = settings.value !== null;
				loaded.value = true;
			}
		})();
		return asked;
	};
	const refresh = () => {
		asked = null;
		return load();
	};

	const setSettings = (s: AgentSettings) => {
		settings.value = s;
	};

	// Another user, or another organization, may not have it; the profile (and so isAdmin) comes after signing in.
	watch([() => tokenStore.authenticated, isAdmin], ([signedIn, admin], [wasSignedIn]) => {
		if (signedIn !== wasSignedIn) {
			asked = null;
			available.value = false;
			loaded.value = false;
			settings.value = null;
		}
		if (signedIn && admin) void load();
	});

	void load();

	return { available, loaded, settings, load, refresh, setSettings };
});

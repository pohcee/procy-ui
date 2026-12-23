import { createGlobalState } from '@vueuse/core';
import { readAuthToken } from '~/utils/authToken';
import type { AgentSettings } from '~/utils/agentAccess';

/**
 * AI agent access, shared by the settings navigation and the page. Administrators only. `available` is false on a
 * server whose status doesn't report the feature (`agent_access`: nothing is asked of it), for everyone else and for
 * platform operators: then nothing is shown.
 */
export const useAgentAccess = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const tokenStore = useTokenStore();
	const statusStore = useStatusStore();
	const { operator, agentAccess } = useCapabilities();
	const { isAdmin } = useIsAdmin();

	const settings = ref<AgentSettings | null>(null);
	const available = ref(false);
	const loaded = ref(false);

	let asked: Promise<void> | null = null;
	const load = (): Promise<void> => {
		if (!readAuthToken() || !isAdmin.value || operator.value) return Promise.resolve();
		asked ??= (async () => {
			try {
				await statusStore.ensureStatus();
				// a server whose status doesn't report agent access is asked nothing (no 404s)
				settings.value = agentAccess.value ? await $api.agentAccess.settings() : null;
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

	// Another user, or another organization, may not have it; the profile (and so isAdmin) and the status (and so
	// agentAccess) come after signing in.
	watch([() => tokenStore.authenticated, isAdmin, agentAccess], ([signedIn, admin, served], [wasSignedIn, , wasServed]) => {
		if (signedIn !== wasSignedIn || served !== wasServed) {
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

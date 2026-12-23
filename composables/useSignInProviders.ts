import { createGlobalState } from '@vueuse/core';
import { parseOidcProviders, providerById, providerNameFor, ssoName, ssoNames, type OidcProviderEntry } from '~/utils/oidc';

/**
 * The server's sign-in providers (GET /auth/provider → oidc.providers, public), read once and shared by the sign-in,
 * signup, profile, users and organization pages for their buttons and texts. An older server describes one
 * provider: one Google entry, so everything reads as before. Empty while loading, on failure and when sign-in with a
 * provider is off.
 */
export const useSignInProviders = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const providers = ref<OidcProviderEntry[]>([]);
	const loaded = ref(false);
	let asked: Promise<void> | null = null;

	const load = (): Promise<void> => {
		asked ??= (async () => {
			try {
				providers.value = parseOidcProviders(await $api.auth.provider());
				loaded.value = true;
			}
			catch {
				// Ask again next time; the texts say "single sign-on" meanwhile.
				asked = null;
			}
		})();
		return asked;
	};
	if (import.meta.client) void load();

	return {
		providers: readonly(providers) as Readonly<Ref<OidcProviderEntry[]>>,
		loaded: readonly(loaded),
		load,
		/** "Google" when only Google is configured, else "single sign-on" (sign-in method labels). */
		ssoName: computed(() => ssoName(providers.value)),
		/** "Google or Microsoft" (policies). */
		ssoNames: computed(() => ssoNames(providers.value)),
		byId: (id: string | null | undefined) => providerById(providers.value, id),
		nameFor: (id: string | null | undefined) => providerNameFor(providers.value, id),
	};
});

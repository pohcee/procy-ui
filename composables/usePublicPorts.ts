import { createGlobalState } from '@vueuse/core';
import type { PortsMode, PublicPortsSetting } from '~/utils/publicPorts';

/**
 * The organization's public ports setting, read once per sign-in and shared by the Organization page, the tunnel form,
 * saved tunnels and the own-app dialog. `setting` stays null on a server without it (404) and for platform operators,
 * who have no devices: then everything behaves as before.
 */
export const usePublicPorts = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const tokenStore = useTokenStore();
	const { operator } = useCapabilities();

	const setting = ref<PublicPortsSetting | null>(null);
	const loaded = ref(false);
	let asked: Promise<void> | null = null;

	const load = (): Promise<void> => {
		asked ??= (async () => {
			try {
				setting.value = operator.value ? null : await $api.account.publicPorts();
			}
			catch {
				// Unknown: nothing is hidden or refused here; the server still decides.
				setting.value = null;
			}
			finally {
				loaded.value = true;
			}
		})();
		return asked;
	};
	const refresh = () => {
		asked = null;
		return load();
	};
	/** After a change by this page: its answer is the new setting. */
	const set = (value: PublicPortsSetting | null) => {
		if (value) setting.value = value;
	};

	// Another user, or another organization, has another setting.
	watch(() => tokenStore.authenticated, () => {
		asked = null;
		setting.value = null;
		loaded.value = false;
	});

	/** The mode that applies, or null while unknown (or on a server without the setting). */
	const mode = computed<PortsMode | null>(() => setting.value?.effective ?? null);
	const portsOff = computed(() => mode.value === 'off');
	return { setting, loaded, mode, portsOff, load, refresh, set };
});

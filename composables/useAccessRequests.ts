import { createGlobalState, useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { readAuthToken } from '~/utils/authToken';
import { approvalRunning, decidableCount, type AccessDevice, type AccessPolicy } from '~/utils/accessRequests';

/** How often the navigation's badge asks for pending requests. */
const POLL_MS = 60_000;

/**
 * Access requests, shared by the navigation, the device page, the connect buttons and the client group editor.
 * `available` is false on a server without the feature (404) and for platform operators: then nothing is shown and
 * nothing is refused here. `enabled` means some client group of the organization uses it.
 */
export const useAccessRequests = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const tokenStore = useTokenStore();
	const { operator } = useCapabilities();
	const { isAdmin } = useIsAdmin();
	const visibility = useDocumentVisibility();

	const policies = ref<AccessPolicy[]>([]);
	const available = ref(false);
	const loaded = ref(false);
	const devices = ref<AccessDevice[]>([]);
	const pendingToDecide = ref(0);
	/** Moves on now and then, so that a blocked device shows as such once its approval ran out. */
	const now = ref(Date.now());

	const enabled = computed(() => available.value && policies.value.length > 0);

	const refreshDevices = async () => {
		if (!enabled.value) {
			devices.value = [];
			return;
		}
		try {
			devices.value = await $api.accessRequests.devices();
		}
		catch {
			// Unknown: nothing is refused here; the server still decides.
		}
		now.value = Date.now();
	};

	const refreshPending = async () => {
		if (!enabled.value) {
			pendingToDecide.value = 0;
			return;
		}
		try {
			pendingToDecide.value = decidableCount(await $api.accessRequests.list('pending'));
		}
		catch {
			// Keep the last count.
		}
	};

	let asked: Promise<void> | null = null;
	const load = (): Promise<void> => {
		if (!readAuthToken()) return Promise.resolve();
		asked ??= (async () => {
			try {
				const list = operator.value ? null : await $api.accessRequests.policies();
				available.value = list !== null;
				policies.value = list ?? [];
			}
			catch {
				available.value = false;
				policies.value = [];
			}
			finally {
				loaded.value = true;
			}
			await Promise.all([refreshDevices(), refreshPending()]);
		})();
		return asked;
	};
	const refresh = () => {
		asked = null;
		return load();
	};

	/** After the client group editor changed a policy. */
	const setPolicy = (groupId: string, policy: AccessPolicy | null) => {
		const others = policies.value.filter(p => p.group_id !== groupId);
		policies.value = policy ? [...others, policy] : others;
		void Promise.all([refreshDevices(), refreshPending()]);
	};
	const policyOf = (groupId: string) => policies.value.find(p => p.group_id === groupId) ?? null;

	const deviceOf = (clientId: string | null | undefined) => (clientId ? devices.value.find(d => d.client_id === clientId) ?? null : null);
	/** Whether this user has to ask before using the device: it needs approval, none runs, and they aren't an administrator. */
	const blocked = (clientId: string | null | undefined): boolean => {
		if (isAdmin.value) return false;
		const d = deviceOf(clientId);
		return !!d && !approvalRunning(d, now.value);
	};

	useIntervalFn(() => {
		now.value = Date.now();
		if (visibility.value === 'visible' && enabled.value) void refreshPending();
	}, POLL_MS);

	// Another user, or another organization, sees other requests.
	watch(() => tokenStore.authenticated, (signedIn) => {
		asked = null;
		available.value = false;
		loaded.value = false;
		policies.value = [];
		devices.value = [];
		pendingToDecide.value = 0;
		if (signedIn) void load();
	});

	void load();

	return {
		available, enabled, loaded, policies, devices, pendingToDecide,
		load, refresh, refreshDevices, refreshPending, setPolicy, policyOf, deviceOf, blocked,
	};
});

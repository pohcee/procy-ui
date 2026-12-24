import { createGlobalState, useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { readAuthToken } from '~/utils/authToken';
import { approvalRunning, decidableCount, scopeAllows, type AccessDevice, type AccessPolicy, type HeldDevice } from '~/utils/accessRequests';

/** How often the navigation's badge asks for pending requests. */
const POLL_MS = 60_000;

/**
 * Access requests, shared by the navigation, the device page, the connect buttons and the client group editor.
 * `available` is false on a server without the feature (its status doesn't report `access_requests`) and for platform operators: then nothing is shown and
 * nothing is refused here. `enabled` means some client group of the organization uses it.
 */
export const useAccessRequests = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const tokenStore = useTokenStore();
	const statusStore = useStatusStore();
	const { operator } = useCapabilities();
	const { isAdmin } = useIsAdmin();
	const visibility = useDocumentVisibility();

	const policies = ref<AccessPolicy[]>([]);
	const available = ref(false);
	const loaded = ref(false);
	const devices = ref<AccessDevice[]>([]);
	const pendingToDecide = ref(0);
	/** For administrators: devices that no longer match a group that needs approval and are still held in it. */
	const held = ref<HeldDevice[]>([]);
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

	const refreshHeld = async () => {
		if (!enabled.value || !isAdmin.value) {
			held.value = [];
			return;
		}
		try {
			held.value = (await $api.accessRequests.held()) ?? [];
		}
		catch {
			// Keep the last list.
		}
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
				// The status says whether the server has the feature: no request (and no 404) on one without it.
				await statusStore.ensureStatus();
				const list = operator.value || !statusStore.isEnabled('access_requests') ? null : await $api.accessRequests.policies();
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
			await Promise.all([refreshDevices(), refreshPending(), refreshHeld()]);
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
		void Promise.all([refreshDevices(), refreshPending(), refreshHeld()]);
	};
	const policyOf = (groupId: string) => policies.value.find(p => p.group_id === groupId) ?? null;

	const heldOf = (clientId: string | null | undefined) => (clientId ? held.value.filter(h => h.client_id === clientId) : []);
	const heldIn = (groupId: string | null | undefined) => (groupId ? held.value.filter(h => h.group_id === groupId) : []);
	/** Releases a held device (administrators); the server refuses one that still matches the group. */
	const release = async (groupId: string, clientId: string) => {
		await $api.accessRequests.release(groupId, clientId);
		held.value = held.value.filter(h => h.group_id !== groupId || h.client_id !== clientId);
		void refreshDevices();
	};
	const deviceOf = (clientId: string | null | undefined) => (clientId ? devices.value.find(d => d.client_id === clientId) ?? null : null);
	/**
	 * Whether this user has to ask before using the device: it needs approval, none runs (or only one of recorded
	 * sessions, and this isn't the terminal in the browser or the desktop on the website it allows), and they aren't an
	 * administrator. `way`: the terminal in the browser (true, as before) or the desktop on the website.
	 */
	const blocked = (clientId: string | null | undefined, way: boolean | 'terminal' | 'desktop' = false): boolean => {
		if (isAdmin.value) return false;
		const d = deviceOf(clientId);
		const w = way === true ? 'terminal' : way || undefined;
		return !!d && (!approvalRunning(d, now.value) || !scopeAllows(d.scope, w));
	};

	useIntervalFn(() => {
		now.value = Date.now();
		if (visibility.value === 'visible' && enabled.value) void refreshPending();
	}, POLL_MS);

	// Whether the user is an administrator may be known only after the first load.
	watch(isAdmin, (admin) => {
		if (admin && loaded.value) void refreshHeld();
	});

	// Another user, or another organization, sees other requests.
	watch(() => tokenStore.authenticated, (signedIn) => {
		asked = null;
		available.value = false;
		loaded.value = false;
		policies.value = [];
		devices.value = [];
		pendingToDecide.value = 0;
		held.value = [];
		if (signedIn) void load();
	});

	void load();

	return {
		available, enabled, loaded, policies, devices, pendingToDecide, held,
		load, refresh, refreshDevices, refreshPending, refreshHeld, setPolicy, policyOf, deviceOf, blocked, heldOf, heldIn, release,
	};
});

/**
 * Whether this user has to ask before using the device, once what access requests know is loaded: the device page
 * then doesn't ask for what the server would refuse (metrics, disks, its audit log). False when unknown; the server
 * still decides.
 */
export const accessBlocked = async (clientId: string | null | undefined): Promise<boolean> => {
	try {
		const access = useAccessRequests();
		await access.load();
		return access.blocked(clientId);
	}
	catch {
		return false;
	}
};

import type { MaybeRefOrGetter } from 'vue';
import { apiErrorMessage } from '~/utils/apiError';
import type { DeviceAccess } from '~/utils/deviceAccess';

/** An answer younger than this is shared by the cards of one device page; older ones are asked again. */
const FRESH_MS = 15_000;
const inFlight = new Map<string, Promise<void>>();

interface Entry { access: DeviceAccess | null; error: string; at: number }

/**
 * Who can reach a device and why (GET /clients/{id}/access), shared by the cards of the device page: one request for
 * all of them, and `reload()` after a change updates every card. Nothing is asked of a server without `device_access`.
 */
export const useDeviceAccess = (clientId: MaybeRefOrGetter<string | undefined>) => {
	const { $api } = useNuxtApp();
	const { deviceAccess: available } = useCapabilities();
	const entries = useState<Record<string, Entry>>('device-access', () => ({}));
	const id = computed(() => toValue(clientId) || '');
	const entry = computed<Entry | undefined>(() => (id.value ? entries.value[id.value] : undefined));
	const access = computed(() => entry.value?.access ?? null);
	const error = computed(() => entry.value?.error ?? '');
	const loading = computed(() => available.value && !!id.value && !entry.value);

	async function load(force = false): Promise<void> {
		const cid = id.value;
		if (!cid || !available.value) return;
		const known = entries.value[cid];
		if (!force && known && Date.now() - known.at < FRESH_MS) return;
		const running = inFlight.get(cid);
		if (running) {
			if (!force) return running;
			// After a change: an answer already on its way may be from before it.
			await running;
		}
		const p = (async () => {
			try {
				const answer = await $api.deviceAccess.access(cid);
				entries.value = { ...entries.value, [cid]: { access: answer, error: '', at: Date.now() } };
			}
			catch (e) {
				entries.value = { ...entries.value, [cid]: { access: entries.value[cid]?.access ?? null, error: apiErrorMessage(e), at: Date.now() } };
			}
			finally {
				inFlight.delete(cid);
			}
		})();
		inFlight.set(cid, p);
		return p;
	}

	watch([id, available], () => void load(), { immediate: true });

	return { available, access, error, loading, load, reload: () => load(true) };
};

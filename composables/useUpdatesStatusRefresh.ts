import type { Client } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { t } from '~/utils/i18n';

const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 60000;

const refreshedKey = (client: Partial<Client> | null | undefined): string => String(client?.updates_status?.refreshed ?? '');

/**
 * "Refresh" for a device's update status: asks the client to re-scan its packages
 * (POST /clients/{id}/updates-status), then re-reads the device every few seconds until its
 * `updates_status.refreshed` changes, or gives up after a minute (apt can take that long).
 */
export const useUpdatesStatusRefresh = (device: () => Partial<Client> | null | undefined) => {
	const { $api } = useNuxtApp();
	const clientStore = useClientStore();
	const snackbar = useSnackbar();
	const isRefreshing = ref(false);
	let timer: ReturnType<typeof setTimeout> | null = null;
	let disposed = false;

	const stop = () => {
		if (timer) clearTimeout(timer);
		timer = null;
		isRefreshing.value = false;
	};
	onBeforeUnmount(() => {
		disposed = true;
		stop();
	});

	const refresh = async () => {
		const id = device()?.id;
		if (!id || isRefreshing.value) return;
		const before = refreshedKey(device());
		isRefreshing.value = true;
		try {
			await $api.clients.refreshUpdatesStatus(id);
		}
		catch (e) {
			stop();
			snackbar.add({ type: 'error', text: t('Couldn\'t refresh the update status: {error}', { error: apiErrorMessage(e) }) });
			return;
		}
		const deadline = Date.now() + POLL_TIMEOUT_MS;
		const poll = async () => {
			timer = null;
			if (disposed) return;
			try {
				// Once: the next round tries again.
				const fresh = (await $api.clients.show(id, { retry: false })).data;
				if (disposed) return;
				if (refreshedKey(fresh) !== before) {
					// Only update the device page's client if it is still showing this device.
					if (clientStore.currentClient?.id === id) clientStore.currentClient = fresh;
					stop();
					return;
				}
			}
			catch {
				// A failed read is retried until the deadline.
			}
			if (Date.now() >= deadline) {
				stop();
				snackbar.add({ type: 'info', text: t('The device hasn’t reported a new update status yet. Check again in a minute.') });
				return;
			}
			timer = setTimeout(poll, POLL_INTERVAL_MS);
		};
		timer = setTimeout(poll, POLL_INTERVAL_MS);
	};

	return { isRefreshing, refresh };
};

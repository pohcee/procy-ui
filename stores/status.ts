import { defineStore } from 'pinia';
import type { ServerCapabilities, ServerStatus } from '~/types';

type OptInCapability = 'operator' | 'usage' | 'organizations' | 'signup' | 'billing' | 'tunnel_activity'
	| 'credentials' | 'browser_terminal' | 'session_files' | 'ssh_keys' | 'remote_desktop' | 'drives'
	| 'session_recording' | 'access_requests' | 'oidc_identities' | 'recorded_terminal_access' | 'recorded_desktop_access' | 'agent_access'
	| 'door_members' | 'doors_from_server' | 'operator_members' | 'operator_change_emails' | 'ssh_key_signing' | 'device_access' | 'server_attributes' | 'storage' | 'device_profiles' | 'profile_tunnels' | 'profile_storage' | 'backups' | 'filter_values' | 'direct_connections';

// One shared request when several components ask for the status at once.
let pendingLoad: Promise<void> | null = null;

export const useStatusStore = defineStore('status', {
	state: () => ({
		status: {} as ServerStatus,
		nbClient: 0,
	}),
	getters: {
		/** Whether the server offers a feature. Unknown (older server, status not loaded yet) counts as offered. */
		hasCapability: state => (name: keyof ServerCapabilities): boolean =>
			state.status?.capabilities?.[name] !== false,
		/**
		 * Whether an opt-in feature is on (`operator`, `usage`, `organizations`, `signup`, `billing`, `tunnel_activity`,
		 * `credentials`, `browser_terminal`, `session_files`, `ssh_keys`, `remote_desktop`, `drives`, `session_recording`,
		 * `access_requests`, `oidc_identities`, `recorded_terminal_access`, `recorded_desktop_access`, `agent_access`, `door_members`, `doors_from_server`, `operator_members`, `operator_change_emails`, `ssh_key_signing`): only an explicit true counts,
		 * so servers that don't report it (standalone, older) show nothing new.
		 */
		isEnabled: state => (name: OptInCapability): boolean =>
			state.status?.capabilities?.[name] === true,
	},
	actions: {
		async loadStatus() {
			try {
				const { $api } = useNuxtApp();
				// A plain request, not useAsyncData: outside a component Nuxt 4 keeps async data under its key and
				// hands the cached result to the next call, so after signing out and in as another user the status
				// (and with it the operator redirect) would be the previous user's.
				const response = await $api.status.get();
				if (response?.data) {
					this.$state.status = response.data as unknown as ServerStatus;
				}
			}
			catch (e) {
				console.log(e);
			}
		},
		/** Loads the status unless it is already loaded or loading. */
		ensureStatus(): Promise<void> {
			if (this.$state.status?.version) return Promise.resolve();
			pendingLoad ??= this.loadStatus().finally(() => {
				pendingLoad = null;
			});
			return pendingLoad;
		},
		async fetchNbClients() {
			try {
				const { $api } = useNuxtApp();
				const data = await $api.clients.getTotalClients();
				if (data?.meta) {
					this.$state.nbClient = data.meta.count;
				}
			}
			catch (e) {
				console.log(e);
			}
		},
	},
});

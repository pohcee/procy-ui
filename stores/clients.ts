import { defineStore } from 'pinia';
import type { Client, ClientGroup, ClientMetric, ClientMountpoint, ClientsResponse, DiskUsage } from '~/types';
import { parseMountpoints } from '~/lib/utils';

export const useClientStore = defineStore('clients', {
	state: () => ({
		clients: [] as Array<Client>,
		groups: [] as Array<ClientGroup>,
		currentClient: {} as Client,
		/** The device asked for last: a late answer for another one is dropped. */
		wantedClientId: '',
		currentMetrics: [] as Array<ClientMetric>,
		currentDisks: [] as Array<DiskUsage>,
		currentDiskHistory: [] as Array<ClientMountpoint>,
		/** Set when the last loadClientById() failed, so pages don't show a stale device. */
		currentClientError: '' as '' | 'not-found' | 'error',
	}),
	getters: {
		getClients(state) {
			return state.clients;
		},
		getCurrentClient(state) {
			return state.currentClient;
		},
		getCurrentMetrics(state) {
			return state.currentMetrics;
		},
	},
	actions: {

		async loadClients() {
			try {
				const data: ClientsResponse = (await this.fetchClients()) as ClientsResponse;
				if (data) {
					this.clients = <Client[]>data.data;
				}
			}
			catch (error) {
				console.error('Error loading clients:', error);
			}
		},
		async loadGroups() {
			const { $api } = useNuxtApp();
			const data = await $api.groups.listGroups();

			this.$state.groups = <ClientGroup[]>data.data;
		},

		async loadGroupList(id: string) {
			const { $api } = useNuxtApp();
			const data = await $api.clients.listByGroup(id);
			return data.data;
		},
		async fetchClients() {
			const { $api } = useNuxtApp();
			try {
				return await $api.clients.listClients();
			}
			catch (e) {
				console.error('Error fetching clients:', e);
			}
		},
		/** Switching devices: drop the previous one first, so another device's details (and its actions) are never on screen. */
		clearOtherClient(clientId: string) {
			this.$state.wantedClientId = clientId;
			if (this.$state.currentClient?.id !== clientId) {
				this.$state.currentClient = {} as Client;
				this.$state.currentMetrics = [];
				this.$state.currentDisks = [];
				this.$state.currentDiskHistory = [];
			}
			this.$state.currentClientError = '';
		},
		async loadClientById(clientId: string) {
			const { $api } = useNuxtApp();
			this.clearOtherClient(clientId);
			try {
				const data = await $api.clients.show(clientId);
				if (this.$state.wantedClientId !== clientId) return;
				this.$state.currentClient = <Client>data.data;
			}
			catch (e) {
				if (this.$state.wantedClientId !== clientId) return;
				console.error('Error fetching client:', e);
				const status = (e as { status?: number; response?: { status?: number } })?.status
					?? (e as { response?: { status?: number } })?.response?.status;
				this.$state.currentClientError = status === 404 ? 'not-found' : 'error';
				return;
			}
			// A device that needs an approved access request, and none runs: the server would refuse these.
			if (await accessBlocked(clientId) || this.$state.wantedClientId !== clientId) return;
			await this.loadMetrics(clientId);
			await this.loadMountpoints(clientId);
		},
		async loadMetrics(clientId: string, since?: string, until?: string) {
			const { $api } = useNuxtApp();
			try {
				// A range uses the server's downsampled history; otherwise the latest raw samples.
				this.$state.currentMetrics = since && until
					? await $api.clients.graphMetrics(clientId, since, until)
					: <ClientMetric[]>(await $api.clients.metrics(clientId)).data;
			}
			catch (e) {
				console.error('Error fetching client metrics:', e);
				this.$state.currentMetrics = [];
			}
		},
		async loadMountpoints(clientId: string, since?: string, until?: string) {
			const { $api } = useNuxtApp();
			try {
				const history = since && until
					? await $api.clients.mountpointsOverRange(clientId, since, until)
					: (await $api.clients.mountpoints(clientId)).data;
				this.$state.currentDiskHistory = history;
				this.$state.currentDisks = parseMountpoints(history[0]?.mountpoints);
			}
			catch (e) {
				console.error('Error fetching client mountpoints:', e);
				this.$state.currentDiskHistory = [];
				this.$state.currentDisks = [];
			}
		},
		updateClient(client: Partial<Client>) {
			this.$state.currentClient = {
				...client,
				...this.$state.currentClient,
			};
		},
	},
});

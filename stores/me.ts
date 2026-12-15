import type { Profile } from '~/types';

// One shared request when several callers need the profile at once.
let pendingProfile: Promise<void> | null = null;

export const useProfile = defineStore('profile', {
	state: () => ({
		profile: {} as Profile,
		ip: '' as string,
	}),
	getters: {
		getServerIp(state) {
			return state.ip;
		},
	},
	actions: {
		async fetchProfile(): Promise<void> {
			const { $api } = useNuxtApp();
			try {
				this.profile = await $api.profile.get();
			}
			catch (e) {
				console.error(e);
			}
		},

		/** Loads the profile unless it is already loaded or loading. */
		ensureProfile(): Promise<void> {
			if (this.profile?.username) return Promise.resolve();
			pendingProfile ??= this.fetchProfile().finally(() => {
				pendingProfile = null;
			});
			return pendingProfile;
		},

		async loadServerIp(): Promise<void> {
			const { $api } = useNuxtApp();
			try {
				const response = await $api.profile.ip();
				this.ip = response?.data?.ip;
			}
			catch (e) {
				console.log(e);
			}
		},
	},
});

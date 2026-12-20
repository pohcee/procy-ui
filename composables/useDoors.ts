import { createGlobalState } from '@vueuse/core';

/**
 * Whether the server has tunnels between devices ("doors" in the API) and the user may see them, asked once per sign-in
 * and shared by the dialog for a new tunnel and Tunnel activity. `available` is null until the answer comes, and stays null after a failure: nothing
 * waits for it, and what depends on it stays hidden.
 */
export const useDoors = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const tokenStore = useTokenStore();
	const { operator } = useCapabilities();

	const available = ref<boolean | null>(null);
	let asked: Promise<void> | null = null;
	// Counts the sign-ins: an answer for an earlier one is not used.
	let session = 0;

	const ask = async () => {
		const mine = session;
		try {
			// Platform operators have no devices.
			const answer = operator.value ? false : await $api.doors.available();
			if (mine === session) available.value = answer;
		}
		catch {
			// Asked again by the next page that needs to know.
			if (mine === session) asked = null;
		}
	};
	const load = (): Promise<void> => (asked ??= ask());

	// Another user, or another organization, may have other rights.
	watch(() => tokenStore.authenticated, (signedIn) => {
		const wanted = !!asked;
		session++;
		asked = null;
		available.value = null;
		if (signedIn && wanted) void load();
	});

	return { available, load };
});

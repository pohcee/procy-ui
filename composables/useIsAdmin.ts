/** Whether the signed-in user is in the Administrators group (loads the profile once when needed). */
export const useIsAdmin = () => {
	const profileStore = useProfile();
	const { profile } = storeToRefs(profileStore);
	void profileStore.ensureProfile();
	const isAdmin = computed(() => (profile.value?.groups ?? []).includes('Administrators'));
	const profileReady = computed(() => !!profile.value?.username);
	return { isAdmin, profileReady };
};

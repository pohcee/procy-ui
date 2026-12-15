import { useMediaQuery } from '@vueuse/core';

/**
 * Whether this user is offered terminals (the server has them, and the user may open tunnels), and whether they open
 * in the same tab: phones have no room for tabs, so there the session fills the screen and Back returns.
 */
export const useConnect = () => {
	const { browserTerminal } = useCapabilities();
	const { profile } = storeToRefs(useProfile());
	// Loads the profile when nothing else has.
	useIsAdmin();
	const mayConnect = computed(() => profile.value?.effective_user_permissions?.tunnels === true);
	const canConnect = computed(() => browserTerminal.value && mayConnect.value);
	const phone = useMediaQuery('(pointer: coarse) and (max-width: 767px), (pointer: coarse) and (max-height: 500px)');
	const target = computed(() => (phone.value ? undefined : '_blank'));
	return { canConnect, mayConnect, phone, target };
};

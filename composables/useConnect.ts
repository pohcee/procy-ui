import { useMediaQuery } from '@vueuse/core';

/**
 * Whether this user is offered terminals (the server has them, and the user may open tunnels), and whether they open
 * in the same tab: phones have no room for tabs, so there the session fills the screen and Back returns.
 */
export const useConnect = () => {
	const { browserTerminal, drives } = useCapabilities();
	const { can } = usePermissions();
	const mayConnect = computed(() => can('tunnels'));
	const canConnect = computed(() => browserTerminal.value && mayConnect.value);
	/** Mapping drives takes the same permission, and needs nothing in the browser. */
	const canMapDrives = computed(() => drives.value && mayConnect.value);
	const phone = useMediaQuery('(pointer: coarse) and (max-width: 767px), (pointer: coarse) and (max-height: 500px)');
	const target = computed(() => (phone.value ? undefined : '_blank'));
	return { canConnect, canMapDrives, mayConnect, phone, target };
};

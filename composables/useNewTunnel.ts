import { newTunnelKinds } from '~/utils/tunnelList';

/** Which kinds of tunnels the user can create here. Only administrators create tunnels between devices and from web pages. */
export const useNewTunnel = () => {
	const { canCreateTunnels, directConnections } = useCapabilities();
	const { isAdmin } = useIsAdmin();
	const { available, load } = useDoors();
	void load();
	const kinds = computed(() => newTunnelKinds({ device: canCreateTunnels.value, between: isAdmin.value && available.value === true, web: isAdmin.value && directConnections.value }));
	const canCreate = computed(() => kinds.value.length > 0);
	return { kinds, canCreate };
};

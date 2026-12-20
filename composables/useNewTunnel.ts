import { newTunnelKinds } from '~/utils/tunnelList';

/** Which kinds of tunnels the user can create here. Only administrators create tunnels between devices. */
export const useNewTunnel = () => {
	const { canCreateTunnels } = useCapabilities();
	const { isAdmin } = useIsAdmin();
	const { available, load } = useDoors();
	void load();
	const kinds = computed(() => newTunnelKinds({ device: canCreateTunnels.value, between: isAdmin.value && available.value === true }));
	const canCreate = computed(() => kinds.value.length > 0);
	return { kinds, canCreate };
};

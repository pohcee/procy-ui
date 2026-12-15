export const useClientDetail = () => {
	const deviceId = useRoute().params.id;

	const clientStore = useClientStore();
	const {
		currentClient: device,
		currentMetrics: metrics,
		currentDisks: disks,
		currentDiskHistory: diskHistory,
	} = storeToRefs(clientStore);

	// Before the first render: loading the list below can take a while.
	clientStore.clearOtherClient(deviceId as string);
	let left = false;
	onBeforeUnmount(() => {
		left = true;
	});
	onMounted(async () => {
		await clientStore.loadClients();
		// Another device may be open by now.
		if (left) return;
		await clientStore.loadClientById(deviceId as string);
	});
	return {
		deviceId,
		clientStore,
		device,
		metrics,
		disks,
		diskHistory,
	};
};

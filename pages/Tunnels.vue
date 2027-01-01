<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Tunnels')"
			:description="t('A tunnel leads to one port on or behind a device, without a VPN.')"
		>
			<template #actions>
				<OpSegmented
					v-model="view"
					:label="tc('layout', 'View')"
					:options="VIEWS"
				/>
				<AppButton
					variant="secondary"
					:disabled="loading"
					:aria-label="t('Reload')"
					@click="reload"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">{{ t('Reload') }}</span>
				</AppButton>
				<AppButton
					v-if="canCreate"
					@click="openNew()"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('New tunnel') }}
				</AppButton>
			</template>

			<template v-if="view === 'map'">
				<LoadFailures
					:parts="[devicePart, between, web]"
					@retry="load"
				/>
				<ConnectionMap
					:model-value="mapDevice?.id ?? null"
					:devices="devices"
					:tunnels="devicePart.items"
					:drives="canMapDrives ? drives : null"
					:storage="storage ? cloud : null"
					:doors="between.items"
					:webs="web.items"
					:direct="directStatus"
					:host="serverHostName"
					:loading="!devicesLoaded"
					:error="devicesError"
					@update:model-value="pickDevice"
				/>
				<MapDevice
					v-if="mapDevice"
					ref="mapDeviceCard"
					:device="mapDevice"
					:tunnels="mapTunnels"
					:doors="mapDoors"
					:web="web.items.find(w => w.clientId === mapDevice?.id) ?? null"
					:direct="directStatus[mapDevice.id]"
					:drives="drives.filter(d => d.client_id === mapDevice?.id)"
					:cloud-drives="cloud.drives.filter(d => d.client_id === mapDevice?.id)"
					:copies="cloud.copies.filter(c => c.client_id === mapDevice?.id)"
					:locations="cloud.locations"
					:share-titles="titles"
					@tunnel="openNew(mapDevice.id)"
					@connect="select"
					@close="triggerDeleteTunnel"
				/>
				<TunnelHowTo
					v-if="mapHowTo"
					:tunnel="mapHowTo"
					:server-host="serverHost"
					:own-ip="profileIp"
				/>
			</template>

			<template v-else-if="filter === 'drives'">
				<DriveList
					:rows="driveRows"
					:filters="listFilters"
					:loading="drivesLoading"
					:error="drivesError"
					:can-disconnect="isAdmin"
					@update:filter="setFilter"
					@disconnect="disconnectShared"
				/>
			</template>

			<template v-else>
				<TunnelList
					:device-part="devicePart"
					:between-part="between"
					:web-part="web"
					:direct="directStatus"
					:tunnels="rows"
					:filter="filter"
					:can-create="canCreate"
					:selected="selected"
					:drives-offered="drivesOffered"
					@update:filter="setFilter"
					@connect="select"
					@close="triggerDeleteTunnel"
					@new="openNew()"
					@retry="load"
				/>
				<TunnelHowTo
					v-if="selected"
					:tunnel="selected"
					:server-host="serverHost"
					:own-ip="profileIp"
				/>
			</template>
		</AppPage>

		<NewTunnelDialog
			v-model="newOpen"
			:device-id="newDeviceId"
			:start="newStart"
			:devices="devices"
			:devices-loading="devicesLoading"
			:devices-error="devicesError"
			@created="load"
			@reload-devices="loadDevices"
		/>
		<CloseTunnelDialog
			v-model="deleteConfirmOpen"
			:tunnel="activeTunnel"
			@closed="load"
		/>
	</new-page-wrapper>
</template>

<script lang="ts" setup>
import { storeToRefs } from 'pinia';
import { useDocumentVisibility, useIntervalFn, useLocalStorage } from '@vueuse/core';
import { List, Network, Plus, RefreshCw } from 'lucide-vue-next';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import CloseTunnelDialog from '~/components/tunnels/CloseTunnelDialog.vue';
import ConnectionMap from '~/components/tunnels/ConnectionMap.vue';
import DriveList from '~/components/tunnels/DriveList.vue';
import LoadFailures from '~/components/tunnels/LoadFailures.vue';
import MapDevice from '~/components/tunnels/MapDevice.vue';
import NewTunnelDialog from '~/components/tunnels/NewTunnelDialog.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import TunnelHowTo from '~/components/tunnels/TunnelHowTo.vue';
import TunnelList from '~/components/tunnels/TunnelList.vue';
import { useTunnelList } from '~/composables/tunnels/useTunnelList';
import { useTunnelHost } from '~/composables/useTunnelConnect';
import type { Credential, Drive, SharedStorageSession, StorageOverview } from '~/types';
import { apiBaseUrl } from '~/utils/apiBase';
import { t, tc } from '~/utils/i18n';
import { apiErrorMessage } from '~/utils/apiError';
import { withSharedLocation } from '~/utils/sharedStorage';
import { shareTitles, storageRows } from '~/utils/storage';
import {
	filterFor, filterOfQuery, firstQuery, partOffered, tunnelFilters, viewOfQuery, type TunnelFilter, type TunnelStart,
} from '~/utils/tunnelList';

useHead({ title: () => t('Tunnels') });

const { $api } = useNuxtApp();
const config = useRuntimeConfig();
const route = useRoute();
const router = useRouter();
const statusStore = useStatusStore();
const profileStore = useProfile();
const { kinds, canCreate } = useNewTunnel();
const { canMapDrives } = useConnect();
const { storage, credentials: credentialsOffered } = useCapabilities();
const { ip: profileIp } = storeToRefs(profileStore);

const { device: devicePart, between, web, deviceRows: rows, loading, load } = useTunnelList();
const { status: directStatus } = useDirectStatus();
/** All devices: the map shows them, and the forms offer them. */
const { devices, loading: devicesLoading, loaded: devicesLoaded, error: devicesError, load: loadDevices } = useAllDevices();

const drives = ref<Drive[]>([]);
/** Copies and cloud drives, with the locations they use. */
const cloud = ref<StorageOverview>({ locations: [], copies: [], drives: [] });
const drivesLoading = ref(true);
const shared = useSharedStorage();
const sharedSessions = ref<SharedStorageSession[]>([]);
const { isAdmin } = useIsAdmin();
const snackbar = useSnackbar();
const disconnecting = new Set<string>();
const disconnectShared = async (id: string) => {
	if (disconnecting.has(id)) return;
	disconnecting.add(id);
	try {
		await $api.sharedStorage.disconnect(id);
		snackbar.add({ type: 'success', text: t('Disconnected. The drive closes within 15 minutes; unsaved files stay on that computer.') });
	}
	catch (e) {
		// Ended meanwhile: nothing to say.
		if (httpStatusOf(e) !== 404) snackbar.add({ type: 'error', text: t('Couldn’t disconnect it: {reason}', { reason: apiErrorMessage(e) }) });
	}
	finally {
		disconnecting.delete(id);
	}
	await loadDrives();
};
const drivesError = ref('');
/** For the map and the Drives list. Without an answer they show what they know, and the tunnels in any case. */
const loadDrives = async () => {
	const failures: string[] = [];
	await Promise.all([
		canMapDrives.value && $api.drives.all({ retry: false }).then((list) => {
			drives.value = list;
		}, (e: unknown) => failures.push(t('Couldn’t load the mapped drives: {reason}', { reason: apiErrorMessage(e) }))),
		storage.value && Promise.all([$api.storage.overview({ retry: false }), shared.load(true)]).then(([overview]) => {
			// Shared storage is a location of copies and device drives too (id `shared`).
			cloud.value = { ...overview, locations: withSharedLocation(overview.locations, shared.settings.value) };
		}, (e: unknown) => failures.push(t('Couldn’t load cloud storage: {reason}', { reason: apiErrorMessage(e) }))),
	]);
	// Open shared storage drives on people's computers: everyone's for administrators, else their own.
	if (storage.value && shared.settings.value?.enabled) {
		await $api.sharedStorage.sessions({ retry: false }).then((list) => {
			sharedSessions.value = list;
		}, () => {
			// The list shows the rest.
		});
	}
	else sharedSessions.value = [];
	drivesError.value = failures.join(' ');
	drivesLoading.value = false;
};
watch([canMapDrives, storage], loadDrives, { immediate: true });

// The saved shared drives that copies copy from, so that they read as \\host\share as on the device's tab. Each
// device's credentials are asked for once (also when that fails); without them a copy reads "Shared drive\…".
const credentialsOf = ref<Record<string, Credential[]>>({});
const asked = new Set<string>();
watch(() => cloud.value.copies, (copies) => {
	if (!credentialsOffered.value) return;
	for (const device of new Set(copies.filter(c => c.source_kind === 'share' && c.credential_id).map(c => c.client_id))) {
		if (asked.has(device)) continue;
		asked.add(device);
		$api.credentials.list(device).then((list) => {
			credentialsOf.value = { ...credentialsOf.value, [device]: list };
		}, () => {
			// Not asked again: the copy reads "Shared drive\…".
		});
	}
});
const titles = computed(() => shareTitles(credentialsOf.value));
const reload = () => Promise.all([load(), loadDevices(), loadDrives()]);

// --- the Drives list: mapped drives, cloud drives and copies ---

const drivesOffered = computed(() => canMapDrives.value || storage.value);
const listFilters = computed(() => tunnelFilters({ device: partOffered(devicePart.value), between: partOffered(between.value), web: partOffered(web.value), drives: drivesOffered.value }));
const deviceNames = computed(() => Object.fromEntries(devices.value.map(d => [d.id, d.name || d.id])));
const driveRows = computed(() => storageRows(
	drives.value, cloud.value.copies, cloud.value.drives, cloud.value.locations, deviceNames.value, titles.value, sharedSessions.value, shared.settings.value?.name,
));

onMounted(() => {
	void loadDevices();
	if (!statusStore.status?.version) void statusStore.loadStatus();
	if (!profileStore.ip) void profileStore.loadServerIp();
});

// --- map or list, and the filter: the URL's, else the view used last ---

const VIEWS = computed(() => [{ value: 'list' as const, label: t('List'), icon: List }, { value: 'map' as const, label: t('Map'), icon: Network }]);
// The list is first. (An earlier key stored "map" for everybody.)
const storedView = useLocalStorage('procy-tunnels-first', 'list');
const view = computed({
	get: () => viewOfQuery(route.query) ?? (storedView.value === 'map' ? 'map' : 'list'),
	set: (value) => {
		storedView.value = value;
		void router.replace({ path: '/tunnels', query: { ...route.query, view: undefined, kind: value === 'map' ? undefined : route.query.kind } });
	},
});
// ?kind=drives on a server without drives or cloud storage is the whole list.
const filter = computed(() => {
	const wanted = filterOfQuery(route.query);
	return wanted === 'drives' && !drivesOffered.value ? 'all' : wanted;
});
const setFilter = (value: TunnelFilter) => {
	// "All" leaves the list without a filter in the URL, so the list has to be the view used last.
	storedView.value = 'list';
	void router.replace({ path: '/tunnels', query: { ...route.query, view: undefined, kind: value === 'all' ? undefined : value } });
};

// The map is there to be watched, so it follows what happens. The tunnels refresh themselves.
const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (visibility.value !== 'visible') return;
	if (view.value === 'map') void loadDevices();
	if (view.value === 'map' || filter.value === 'drives') void loadDrives();
}, 20_000);

const mapDeviceId = ref<string | null>(null);
/** The picked device; else one that is in use. */
const mapDevice = computed(() => devices.value.find(c => c.id === mapDeviceId.value)
	?? devices.value.find(c => rows.value.some(r => r.client_id === c.id) || drives.value.some(d => d.client_id === c.id)
		|| web.value.items.some(w => w.clientId === c.id) || between.value.items.some(d => [...d.entryIds, ...d.exitIds].includes(c.id))
		|| cloud.value.copies.some(x => x.client_id === c.id) || cloud.value.drives.some(x => x.client_id === c.id)) ?? null);
const mapDeviceCard = ref<InstanceType<typeof MapDevice> | null>(null);
const pickDevice = async (id: string | null) => {
	mapDeviceId.value = id;
	await nextTick();
	// On a phone or with many devices it is far below.
	(mapDeviceCard.value?.$el as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};
const mapDoors = computed(() => between.value.items.filter(d => [...d.entryIds, ...d.exitIds].includes(mapDevice.value?.id ?? '')));
const mapTunnels = computed(() => rows.value.filter(r => r.client_id === mapDevice.value?.id));

// --- new tunnel ---

const newOpen = ref(false);
const newDeviceId = ref('');
const newStart = ref<TunnelStart | null>(null);
const openNew = (deviceId = '', start: TunnelStart | null = null) => {
	newDeviceId.value = deviceId;
	newStart.value = start;
	newOpen.value = true;
};
// ?new=between&device=ID opens the form, as ?new=ID of /local-doors did, and ?new=web that of a tunnel from web pages.
watch([() => route.query.new, kinds], ([wanted]) => {
	const start = firstQuery(wanted) === 'web' ? 'web' : 'between';
	if (wanted === undefined || !kinds.value.includes(start)) return;
	openNew(firstQuery(route.query.device), start);
	void router.replace({ path: '/tunnels', query: { ...route.query, new: undefined, device: undefined } });
}, { immediate: true });

// --- connecting ---

// Host users connect to: the server's tunnel host, else the API host name. A tunnel may name its own.
const serverHost = useTunnelHost();
const serverHostName = computed(() => {
	try {
		return apiBaseUrl(config.public.apiUrl).hostname;
	}
	catch {
		return window.location.hostname;
	}
});

// The server numbers the tunnels of each device.
const selectedKey = ref<string | null>(null);
const keyOf = (tunnel: TunnelRow) => `${tunnel.client_id}/${tunnel.id}`;
const picked = computed(() => rows.value.find(r => keyOf(r) === selectedKey.value) ?? null);
const selected = computed(() => {
	if (!['all', 'device'].includes(filterFor(filter.value, devicePart.value, between.value, web.value))) return null;
	return picked.value ?? rows.value.find(r => r.isSsh || r.isRdp) ?? rows.value[0] ?? null;
});
/** Only after "Connect" or "Details". */
const mapHowTo = computed(() => (picked.value && mapTunnels.value.includes(picked.value) ? picked.value : null));
const select = (tunnel: TunnelRow) => {
	selectedKey.value = keyOf(tunnel);
};

const deleteConfirmOpen = ref(false);
const activeTunnel = ref<TunnelRow | null>(null);
const triggerDeleteTunnel = (tunnel: TunnelRow) => {
	activeTunnel.value = tunnel;
	deleteConfirmOpen.value = true;
};
</script>

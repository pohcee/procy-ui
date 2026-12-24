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
					:parts="[devicePart, between]"
					@retry="load"
				/>
				<ConnectionMap
					:model-value="mapDevice?.id ?? null"
					:devices="devices"
					:tunnels="devicePart.items"
					:drives="canMapDrives ? drives : null"
					:host="serverHostName"
					:loading="!devicesLoaded"
					:error="devicesError"
					@update:model-value="pickDevice"
				/>
				<p
					v-if="between.items.length"
					class="-mt-2 text-[13px] text-app-text-3"
				>
					{{ t('The map shows tunnels to a device.') }}
					<NuxtLink
						:to="BETWEEN_LIST"
						class="rounded font-medium text-app-link underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					>
						{{ tn('Show the tunnel between devices', 'Show the {n} tunnels between devices', between.items.length) }}
					</NuxtLink>
				</p>
				<MapDevice
					v-if="mapDevice"
					ref="mapDeviceCard"
					:device="mapDevice"
					:tunnels="mapTunnels"
					:drives="drives.filter(d => d.client_id === mapDevice?.id)"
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

			<template v-else>
				<TunnelList
					:device-part="devicePart"
					:between-part="between"
					:tunnels="rows"
					:filter="filter"
					:can-create="canCreate"
					:selected="selected"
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
import LoadFailures from '~/components/tunnels/LoadFailures.vue';
import MapDevice from '~/components/tunnels/MapDevice.vue';
import NewTunnelDialog from '~/components/tunnels/NewTunnelDialog.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import TunnelHowTo from '~/components/tunnels/TunnelHowTo.vue';
import TunnelList from '~/components/tunnels/TunnelList.vue';
import { useTunnelList } from '~/composables/tunnels/useTunnelList';
import { useTunnelHost } from '~/composables/useTunnelConnect';
import type { Drive } from '~/types';
import { apiBaseUrl } from '~/utils/apiBase';
import { t, tc, tn } from '~/utils/i18n';
import { BETWEEN_LIST, filterFor, filterOfQuery, firstQuery, viewOfQuery, type TunnelFilter, type TunnelStart } from '~/utils/tunnelList';

useHead({ title: () => t('Tunnels') });

const { $api } = useNuxtApp();
const config = useRuntimeConfig();
const route = useRoute();
const router = useRouter();
const statusStore = useStatusStore();
const profileStore = useProfile();
const { kinds, canCreate } = useNewTunnel();
const { canMapDrives } = useConnect();
const { ip: profileIp } = storeToRefs(profileStore);

const { device: devicePart, between, deviceRows: rows, loading, load } = useTunnelList();
/** All devices: the map shows them, and the forms offer them. */
const { devices, loading: devicesLoading, loaded: devicesLoaded, error: devicesError, load: loadDevices } = useAllDevices();

const drives = ref<Drive[]>([]);
/** For the map. Without an answer it shows what it knows, and the tunnels in any case. */
const loadDrives = async () => {
	if (!canMapDrives.value) return;
	try {
		drives.value = await $api.drives.all({ retry: false });
	}
	catch {
		// What was loaded before stays.
	}
};
watch(canMapDrives, loadDrives, { immediate: true });
const reload = () => Promise.all([load(), loadDevices(), loadDrives()]);

onMounted(() => {
	void loadDevices();
	if (!statusStore.status?.version) void statusStore.loadStatus();
	if (!profileStore.ip) void profileStore.loadServerIp();
});

// --- map or list, and the filter: the URL's, else the view used last ---

const VIEWS = computed(() => [{ value: 'list' as const, label: t('List'), icon: List }, { value: 'map' as const, label: t('Map'), icon: Network }]);
// The list is first: the map has only the tunnels to a device. (An earlier key stored "map" for everybody.)
const storedView = useLocalStorage('procy-tunnels-first', 'list');
const view = computed({
	get: () => viewOfQuery(route.query) ?? (storedView.value === 'map' ? 'map' : 'list'),
	set: (value) => {
		storedView.value = value;
		void router.replace({ path: '/tunnels', query: { ...route.query, view: undefined, kind: value === 'map' ? undefined : route.query.kind } });
	},
});
const filter = computed(() => filterOfQuery(route.query));
const setFilter = (value: TunnelFilter) => {
	// "All" leaves the list without a filter in the URL, so the list has to be the view used last.
	storedView.value = 'list';
	void router.replace({ path: '/tunnels', query: { ...route.query, view: undefined, kind: value === 'all' ? undefined : value } });
};

// The map is there to be watched, so it follows what happens. The tunnels refresh themselves.
const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (view.value !== 'map' || visibility.value !== 'visible') return;
	void loadDevices();
	void loadDrives();
}, 20_000);

const mapDeviceId = ref<string | null>(null);
/** The picked device; else one that is in use. */
const mapDevice = computed(() => devices.value.find(c => c.id === mapDeviceId.value)
	?? devices.value.find(c => rows.value.some(r => r.client_id === c.id) || drives.value.some(d => d.client_id === c.id)) ?? null);
const mapDeviceCard = ref<InstanceType<typeof MapDevice> | null>(null);
const pickDevice = async (id: string | null) => {
	mapDeviceId.value = id;
	await nextTick();
	// On a phone or with many devices it is far below.
	(mapDeviceCard.value?.$el as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};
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
// ?new=between&device=ID opens the form, as ?new=ID of /local-doors did.
watch([() => route.query.new, kinds], ([wanted]) => {
	if (wanted === undefined || !kinds.value.includes('between')) return;
	openNew(firstQuery(route.query.device), 'between');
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
	if (filterFor(filter.value, devicePart.value, between.value) === 'between') return null;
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

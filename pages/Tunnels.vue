<template>
	<new-page-wrapper>
		<AppPage
			title="Tunnels"
			description="Reach a port on a device through the server, without a VPN. Tunnels close themselves when idle."
		>
			<template #actions>
				<OpSegmented
					v-model="view"
					label="View"
					:options="VIEWS"
				/>
				<AppButton
					variant="secondary"
					:disabled="pending"
					@click="reload"
				>
					<RefreshCw
						:class="['h-4 w-4', pending ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					Reload
				</AppButton>
				<AppButton
					v-if="view === 'map' && canCreateTunnels"
					@click="openTunnelTo()"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					New tunnel
				</AppButton>
			</template>

			<template v-if="view === 'map'">
				<ConnectionMap
					:model-value="mapDevice?.id ?? null"
					:devices="clients"
					:tunnels="fetchedTunnels ?? []"
					:drives="canMapDrives ? drives : null"
					:host="serverName"
					:loading="!clientsLoaded"
					:error="clientsError"
					@update:model-value="pickDevice"
				/>
				<MapDevice
					v-if="mapDevice"
					ref="mapDeviceCard"
					:device="mapDevice"
					:tunnels="mapTunnels"
					:drives="drives.filter(d => d.client_id === mapDevice?.id)"
					@tunnel="openTunnelTo(mapDevice.id)"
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

			<div
				v-else
				:class="['grid grid-cols-1 items-start gap-5', canCreateTunnels && 'xl:grid-cols-[minmax(0,1fr)_320px]']"
			>
				<!-- Active tunnels -->
				<div class="flex min-w-0 flex-col gap-4">
					<section
						aria-label="Active tunnels"
						class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
					>
						<div class="flex items-center justify-between border-b border-app-border px-4 py-3.5">
							<h2 class="text-[15px] font-semibold text-app-text">
								Active tunnels <span class="font-medium text-app-text-3">· {{ rows.length }}</span>
							</h2>
						</div>

						<OpEmpty
							v-if="pending && !rows.length"
							loading
							title="Loading tunnels…"
						/>
						<OpEmpty
							v-else-if="!rows.length"
							:icon="ArrowLeftRight"
							title="No active tunnels"
							description="Create one with the form to reach SSH, RDP, VNC or a web UI on a device."
						/>
						<template v-else>
							<!-- Desktop table -->
							<div class="hidden overflow-x-auto md:block">
								<table class="w-full min-w-[720px] border-collapse">
									<thead>
										<tr class="bg-app-surface-2">
											<th
												v-for="col in columns"
												:key="col"
												scope="col"
												class="whitespace-nowrap border-b border-app-border px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4"
											>
												{{ col }}
											</th>
											<th
												scope="col"
												class="border-b border-app-border px-3 py-2.5 pr-4"
											>
												<span class="sr-only">Actions</span>
											</th>
										</tr>
									</thead>
									<tbody>
										<tr
											v-for="tunnel in rows"
											:key="tunnel.id"
											:class="[
												tunnel.openToAll ? 'bg-app-warn-row' : '',
												selectedId === tunnel.id ? 'shadow-[inset_3px_0_0_rgb(var(--app-accent))]' : '',
											]"
										>
											<td class="border-b border-app-border-subtle py-3.5 pl-4 pr-3 align-middle text-[13px]">
												<NuxtLink
													:to="`/dashboard/${tunnel.client_id}`"
													class="block max-w-[160px] truncate font-mono font-medium text-app-text hover:text-app-link hover:underline"
												>
													{{ tunnel.client_name }}
												</NuxtLink>
												<div class="mt-0.5 max-w-[160px] truncate text-xs text-app-text-3">
													{{ tunnel.createdAgo }}<template v-if="tunnel.name">
														· {{ tunnel.name }}
													</template>
												</div>
												<TunnelBytes
													v-if="tunnelBytesLabel(tunnel.bytes)"
													:bytes="tunnel.bytes"
													class="mt-0.5 block text-xs"
												/>
											</td>
											<td class="border-b border-app-border-subtle px-3 py-3.5 align-middle">
												<span :class="['inline-block whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-semibold', tunnel.badge.class]">{{ tunnel.badge.label }}</span>
												<span
													v-if="tunnel.http_proxy"
													class="ml-1.5 whitespace-nowrap rounded-md bg-app-chip px-2 py-[3px] text-xs font-medium text-app-text-2"
												>proxy</span>
											</td>
											<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3.5 align-middle font-mono text-[13px] text-app-text">
												<span class="block max-w-[220px] truncate">:{{ tunnel.lport }} → {{ tunnel.destination }}</span>
												<div
													v-if="tunnel.protocol && tunnel.protocol !== 'tcp'"
													class="text-xs text-app-text-3"
												>
													{{ tunnel.protocol }}
												</div>
											</td>
											<td class="border-b border-app-border-subtle px-3 py-3.5 align-middle text-[13px]">
												<OpenToAnyBadge v-if="tunnel.openToAll" />
												<span
													v-else
													class="block max-w-[140px] truncate font-mono text-app-text"
												>{{ tunnel.acl }}</span>
												<NuxtLink
													v-if="tunnelActivity"
													:to="activityLink(tunnel.client_id, tunnel.id)"
													class="mt-0.5 flex w-fit items-center gap-1 rounded text-xs font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
													:aria-label="`Activity of the tunnel to ${tunnel.client_name} on port ${tunnel.lport}`"
												>
													<Waypoints
														class="h-3.5 w-3.5"
														aria-hidden="true"
													/>
													Activity
												</NuxtLink>
											</td>
											<td
												:class="[
													'min-w-[100px] border-b border-app-border-subtle px-3 py-3.5 align-middle text-[13px]',
													tunnel.closes.never ? 'font-semibold text-app-warn' : 'text-app-text-2',
												]"
											>
												{{ tunnel.closes.label }}
											</td>
											<td class="whitespace-nowrap border-b border-app-border-subtle py-3.5 pl-3 pr-4 text-right align-middle">
												<div class="inline-flex items-center gap-1">
													<TunnelActions
														compact
														:tunnel="tunnel"
														@connect="select(tunnel)"
														@close="triggerDeleteTunnel(tunnel)"
													/>
												</div>
											</td>
										</tr>
									</tbody>
								</table>
							</div>

							<!-- Phone cards -->
							<ul class="divide-y divide-app-border-subtle md:hidden">
								<li
									v-for="tunnel in rows"
									:key="tunnel.id"
									:class="['flex flex-col gap-2.5 px-4 py-3.5', tunnel.openToAll ? 'bg-app-warn-row' : '']"
								>
									<div class="flex items-start justify-between gap-3">
										<div class="min-w-0">
											<NuxtLink
												:to="`/dashboard/${tunnel.client_id}`"
												class="block truncate font-mono text-sm font-medium text-app-text hover:text-app-link"
											>
												{{ tunnel.client_name }}
											</NuxtLink>
											<p class="mt-0.5 text-xs text-app-text-3">
												{{ tunnel.createdAgo }}
											</p>
										</div>
										<span :class="['shrink-0 rounded-md px-2 py-[3px] text-xs font-semibold', tunnel.badge.class]">{{ tunnel.badge.label }}</span>
									</div>
									<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
										<dt class="text-app-text-3">
											Port
										</dt>
										<dd class="truncate font-mono text-app-text">
											:{{ tunnel.lport }} → {{ tunnel.destination }}
										</dd>
										<dt class="text-app-text-3">
											From
										</dt>
										<dd>
											<OpenToAnyBadge v-if="tunnel.openToAll" />
											<span
												v-else
												class="block truncate font-mono text-app-text"
											>{{ tunnel.acl }}</span>
										</dd>
										<template v-if="tunnelBytesLabel(tunnel.bytes)">
											<dt class="text-app-text-3">
												Transfer
											</dt>
											<dd>
												<TunnelBytes :bytes="tunnel.bytes" />
											</dd>
										</template>
										<dt class="text-app-text-3">
											Closes
										</dt>
										<dd :class="tunnel.closes.never ? 'font-semibold text-app-warn' : 'text-app-text-2'">
											{{ tunnel.closes.label }}
										</dd>
									</dl>
									<div class="flex flex-wrap gap-2">
										<TunnelActions
											:tunnel="tunnel"
											@connect="select(tunnel)"
											@close="triggerDeleteTunnel(tunnel)"
										/>
										<NuxtLink
											v-if="tunnelActivity"
											:to="activityLink(tunnel.client_id, tunnel.id)"
											class="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-app-border-strong bg-app-surface px-3 text-[13px] font-medium text-app-text hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
										>
											<Waypoints
												class="h-3.5 w-3.5"
												aria-hidden="true"
											/>
											Activity
										</NuxtLink>
									</div>
								</li>
							</ul>
						</template>
					</section>

					<TunnelHowTo
						v-if="selected"
						:tunnel="selected"
						:server-host="serverHost"
						:own-ip="profileIp"
					/>
				</div>

				<!-- New tunnel -->
				<section
					v-if="canCreateTunnels"
					ref="newTunnelSection"
					aria-label="New tunnel"
					class="flex flex-col gap-4 rounded-xl border border-app-border bg-app-surface p-5"
				>
					<h2 class="text-[15px] font-semibold text-app-text">
						New tunnel
					</h2>
					<CustomThemedSelect
						id="tunnel-device"
						v-model="newTunnelDeviceId"
						label="Device"
						mono
						:placeholder="clients.length ? 'Select a device…' : 'No devices'"
						:options="deviceOptions"
					/>
					<TunnelsTunnelForm
						v-if="newTunnelDevice"
						:key="`${newTunnelDevice.id}-${formKey}`"
						:device="newTunnelDevice"
						embedded
					/>
					<p
						v-else
						class="text-[13px] text-app-text-3"
					>
						Pick the device you want to reach.
					</p>
				</section>
			</div>
		</AppPage>
		<Modal
			v-model="deleteConfirmOpen"
			title="Close tunnel?"
			ok-text="Close tunnel"
			cancel-text="Cancel"
			:show-cancel="true"
			@ok="confirmDeleteTunnel"
		>
			<p class="text-sm text-app-text-2">
				The tunnel to <span class="font-mono font-medium text-app-text">{{ activeTunnel?.client_name }}</span>
				on server port <span class="font-mono font-medium text-app-text">{{ activeTunnel?.lport }}</span> will be closed. Anyone connected through it is disconnected.
			</p>
		</Modal>
	</new-page-wrapper>
</template>

<script lang="ts" setup>
import type { PropType } from 'vue';
import { storeToRefs } from 'pinia';
import { formatTimeAgo, useDocumentVisibility, useIntervalFn, useLocalStorage, useNow } from '@vueuse/core';
import { ArrowLeftRight, List, Network, Plus, RefreshCw, Waypoints } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import ConnectionMap from '~/components/tunnels/ConnectionMap.vue';
import MapDevice from '~/components/tunnels/MapDevice.vue';
import OpenToAnyBadge from '~/components/tunnels/OpenToAnyBadge.vue';
import TunnelActions, { type TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import TunnelHowTo from '~/components/tunnels/TunnelHowTo.vue';
import type { Client, Drive, Tunnel } from '~/types';
import { apiBaseUrl } from '~/utils/apiBase';
import { activityLink, isOpenToAny } from '~/utils/tunnelActivity';
import { tunnelBytesLabel } from '~/utils/usage';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const config = useRuntimeConfig();
const statusStore = useStatusStore();
const profileStore = useProfile();
const tunnelStore = useTunnelStore();
const { isAddingTunnel } = storeToRefs(tunnelStore);
const { canCreateTunnels, tunnelActivity } = useCapabilities();
const { canMapDrives } = useConnect();
const { ip: profileIp } = storeToRefs(profileStore);

const columns = ['Device', 'Service', 'Server port → device', 'Allowed from', 'Closes'];

const clientNames = ref<Client[]>([]);
const clients = ref<Client[]>([]);

const { data: fetchedTunnels, pending, refresh: refreshTunnels } = useAsyncData('tunnels', () => $api.tunnels.index());
const ids = computed(() => fetchedTunnels.value?.map(item => item.client_id));

watchEffect(() => {
	if (ids.value?.length) {
		$api.clients.getClientsName(ids.value as Array<string>).then((response) => {
			clientNames.value = response.data;
		});
	}
});

const clientsLoaded = ref(false);
const clientsError = ref('');
/** All devices: the map shows them, and the form offers them. */
const loadClients = async () => {
	try {
		clients.value = await $api.clients.listAll();
		clientsError.value = '';
	}
	catch {
		// What was loaded before stays.
		clientsError.value = 'The server did not return the devices';
	}
	finally {
		clientsLoaded.value = true;
	}
};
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
const reload = () => Promise.all([refreshTunnels(), loadClients(), loadDrives()]);

onMounted(async () => {
	tunnelStore.openAddTunel();
	await Promise.all([
		loadClients(),
		statusStore.status?.version ? Promise.resolve() : statusStore.loadStatus(),
		profileStore.ip ? Promise.resolve() : profileStore.loadServerIp(),
	]);
	const [only] = clients.value;
	if (!newTunnelDeviceId.value && only && clients.value.length === 1) newTunnelDeviceId.value = only.id;
});
let leaving = false;
onBeforeUnmount(() => {
	leaving = true;
	tunnelStore.closeAddTunnel();
});

// The form closes the "add tunnel" flag after a successful create: refresh and reset the form.
const formKey = ref(0);
watch(isAddingTunnel, async (adding) => {
	if (adding || leaving) return;
	snackbar.add({ type: 'success', text: 'Tunnel created' });
	formKey.value++;
	tunnelStore.openAddTunel();
	await refreshTunnels();
});

// --- the map ---

const VIEWS = [{ value: 'map' as const, label: 'Map', icon: Network }, { value: 'list' as const, label: 'List', icon: List }];
const storedView = useLocalStorage('procy-tunnels-view', 'map');
const view = computed({ get: () => (storedView.value === 'list' ? 'list' : 'map'), set: value => (storedView.value = value) });

// The map is there to be watched, so it follows what happens.
const visibility = useDocumentVisibility();
useIntervalFn(async () => {
	if (view.value !== 'map' || visibility.value !== 'visible') return;
	const [tunnels] = await Promise.allSettled([$api.tunnels.index(), loadClients(), loadDrives()]);
	if (tunnels.status === 'fulfilled') fetchedTunnels.value = tunnels.value;
}, 20_000);

const mapDeviceId = ref<string | null>(null);
/** The picked device; else one that is in use. */
const mapDevice = computed(() => clients.value.find(c => c.id === mapDeviceId.value)
	?? clients.value.find(c => fetchedTunnels.value?.some(t => t.client_id === c.id) || drives.value.some(d => d.client_id === c.id)) ?? null);
const mapDeviceCard = ref<InstanceType<typeof MapDevice> | null>(null);
const pickDevice = async (id: string | null) => {
	mapDeviceId.value = id;
	await nextTick();
	// On a phone or with many devices it is far below.
	(mapDeviceCard.value?.$el as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};
const mapTunnels = computed(() => rows.value.filter(r => r.client_id === mapDevice.value?.id));
/** Only after "Connect" or "Details". */
const mapHowTo = computed(() => mapTunnels.value.find(t => t.id === selectedId.value) ?? null);

const newTunnelSection = ref<HTMLElement | null>(null);
const openTunnelTo = async (id?: string) => {
	if (id) newTunnelDeviceId.value = id;
	view.value = 'list';
	await nextTick();
	newTunnelSection.value?.scrollIntoView({ block: 'start' });
};

const newTunnelDeviceId = ref<string | undefined>(undefined);
const newTunnelDevice = computed(() => clients.value.find(c => c.id === newTunnelDeviceId.value) ?? null);
const deviceOptions = computed(() => clients.value.map(c => ({
	value: c.id,
	label: `${c.name || c.id}${c.disconnected_at ? ' (offline)' : ''}`,
})));

// Host users connect to: the server's tunnel host, else the API host name. A tunnel may name its own.
const serverHost = computed(() => statusStore.status?.tunnel_host || serverName.value);

const serverName = computed(() => {
	try {
		return apiBaseUrl(config.public.apiUrl).hostname;
	}
	catch {
		return window.location.hostname;
	}
});

const BADGES: Record<string, { label: string; class: string }> = {
	ssh: { label: 'SSH', class: 'bg-app-blue-bg text-app-blue' },
	rdp: { label: 'RDP', class: 'bg-app-purple-bg text-app-purple' },
	vnc: { label: 'VNC', class: 'bg-app-warn-bg text-app-warn' },
	realvnc: { label: 'RealVNC', class: 'bg-app-warn-bg text-app-warn' },
	http: { label: 'HTTP', class: 'bg-app-ok-bg text-app-ok' },
	https: { label: 'HTTPS', class: 'bg-app-ok-bg text-app-ok' },
};

const formatMinutes = (minutes: number) => {
	if (minutes < 60) return `${minutes} min`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m ? `${h} h ${m} min` : `${h} h`;
};

const closesInfo = (tunnel: Tunnel) => {
	const parts: string[] = [];
	if (tunnel.idle_timeout_minutes > 0) parts.push(`after ${formatMinutes(tunnel.idle_timeout_minutes)} idle`);
	if (tunnel.auto_close > 0) {
		// auto_close is a Go duration (nanoseconds) counted from creation.
		const closeAt = new Date(tunnel.created_at).getTime() + tunnel.auto_close / 1e6;
		const left = Math.max(0, Math.round((closeAt - now.value.getTime()) / 60000));
		parts.push(`in ${formatMinutes(left)}`);
	}
	return parts.length ? { label: parts.join(' · '), never: false } : { label: 'Never', never: true };
};

// VueUse 15 dropped useNow's interval option; without a scheduler it ticks every animation frame.
const now = useNow({ scheduler: cb => useIntervalFn(cb, 30_000) });
const rows = computed<TunnelRow[]>(() => (fetchedTunnels.value ?? []).map((tunnel) => {
	const client = clientNames.value.find(c => c.id === tunnel.client_id);
	const scheme = (tunnel.scheme || '').toLowerCase();
	const local = !tunnel.rhost || ['127.0.0.1', 'localhost', '::1'].includes(tunnel.rhost);
	return {
		...tunnel,
		client_name: client?.name || tunnel.client_id,
		badge: BADGES[scheme] ?? { label: (tunnel.scheme || tunnel.protocol || 'TCP').toUpperCase(), class: 'bg-app-chip text-app-text-2' },
		destination: local ? `${tunnel.rport}` : `${tunnel.rhost}:${tunnel.rport}`,
		openToAll: isOpenToAny(tunnel.acl),
		closes: closesInfo(tunnel),
		createdAgo: [
			(tunnel as Tunnel & { owner?: string }).owner ? `by ${(tunnel as Tunnel & { owner?: string }).owner}` : '',
			formatTimeAgo(new Date(tunnel.created_at), {}, now.value),
		].filter(Boolean).join(' · '),
		isWeb: scheme === 'http' || scheme === 'https' || !!tunnel.tunnel_url || tunnel.http_proxy,
		isRdp: scheme === 'rdp',
		isSsh: scheme === 'ssh',
	};
}));

const selectedId = ref<string | null>(null);
const selected = computed(() => rows.value.find(r => r.id === selectedId.value)
	?? rows.value.find(r => r.isSsh || r.isRdp) ?? rows.value[0] ?? null);
const select = (tunnel: TunnelRow) => {
	selectedId.value = tunnel.id;
};

const deleteConfirmOpen = ref(false);
const activeTunnel = ref<TunnelRow | null>(null);

const triggerDeleteTunnel = (tunnel: TunnelRow) => {
	activeTunnel.value = tunnel;
	deleteConfirmOpen.value = true;
};

const confirmDeleteTunnel = async () => {
	if (!activeTunnel.value) return;
	try {
		// force: the dialog warns that connected sessions are dropped (rportd refuses otherwise, 409).
		await $api.clients.deleteTunnel(activeTunnel.value.client_id, activeTunnel.value.id, true);
		snackbar.add({ type: 'success', text: 'Tunnel closed' });
		deleteConfirmOpen.value = false;
	}
	catch (err) {
		snackbar.add({ type: 'error', text: `Could not close the tunnel: ${apiErrorMessage(err)}` });
	}
	await refreshTunnels();
};

// Bytes a metered tunnel carried: total, with the split by direction.
const TunnelBytes = defineComponent({
	props: { bytes: { type: Object as PropType<Tunnel['bytes']>, default: undefined } },
	setup(props) {
		return () => {
			const label = tunnelBytesLabel(props.bytes);
			if (!label) return h('span', { class: 'text-app-text-4' }, '–');
			const split = `${label.toUser} to the user, ${label.toDevice} to the device`;
			return h('span', { class: 'text-app-text-2', title: split }, [
				h('span', { class: 'font-medium' }, label.total),
				' transferred',
				h('span', { class: 'sr-only' }, ` (${split})`),
			]);
		};
	},
});
</script>

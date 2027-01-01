<template>
	<!-- Procy in the middle, the devices around it by place, and a line for each connection. Stacked on narrow screens. -->
	<section
		:aria-label="t('Connection map')"
		class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
	>
		<div
			ref="area"
			v-list-scroll
			class="map-area"
		>
			<OpEmpty
				v-if="!devices.length"
				:loading="loading"
				:icon="Monitor"
				:title="loading ? t('Loading devices…') : error || t('No devices yet')"
				:description="loading || error ? undefined : t('Devices show up here once they connect.')"
			/>
			<div
				v-else
				:class="wide ? 'relative' : 'grid grid-cols-1 gap-3 p-3 sm:grid-cols-2'"
				:style="wide ? { height: `${map.height}px` } : undefined"
			>
				<svg
					v-if="wide"
					aria-hidden="true"
					class="absolute inset-0 h-full w-full"
				>
					<g
						v-for="line in map.lines"
						:key="line.key"
						:class="['transition-opacity', line.kind ? KINDS[line.kind].line : 'text-app-border-strong']"
					>
						<path
							:d="line.d"
							:class="line.kind ? 'map-flow' : ''"
							fill="none"
							stroke="currentColor"
							:stroke-width="line.kind ? 2.5 : 1.25"
							stroke-linecap="round"
						/>
						<circle
							:cx="line.x"
							:cy="line.y"
							:r="line.kind ? 4 : 2.5"
							fill="currentColor"
						/>
					</g>
					<!-- Cloud storage goes from the device straight to the bucket, never through Procy: around the hub. -->
					<g
						v-for="line in [...map.cloudLines, ...map.cloudTrunks]"
						:key="line.key"
						:class="line.state === 'error' ? 'text-app-danger' : line.location === PAGES ? 'text-app-pink' : 'text-app-sky-line'"
					>
						<path
							:d="line.d"
							:class="{ 'map-flow': line.state === 'active', 'map-dashed': line.state === 'error' }"
							fill="none"
							stroke="currentColor"
							:stroke-width="line.state === 'idle' ? 2 : 2.5"
							:stroke-opacity="line.state === 'idle' ? 0.7 : 1"
							stroke-linecap="round"
						/>
						<circle
							v-if="'x' in line"
							:cx="line.x"
							:cy="line.y"
							r="3.5"
							fill="currentColor"
						/>
						<circle
							v-if="!('end' in line) || line.end"
							:cx="line.ex"
							:cy="line.ey"
							r="3.5"
							fill="currentColor"
						/>
					</g>
					<!-- Tunnels between two devices that go directly from one to the other: around the hub too. -->
					<g
						v-for="line in map.directLines"
						:key="line.key"
						class="text-app-pink"
					>
						<path
							:d="line.d"
							:class="line.active ? 'map-flow' : ''"
							fill="none"
							stroke="currentColor"
							:stroke-width="line.active ? 2.5 : 2"
							:stroke-opacity="line.active ? 1 : 0.6"
							stroke-linecap="round"
						/>
						<circle
							v-for="[x, y] in [[line.x, line.y], [line.ex, line.ey]]"
							:key="`${x},${y}`"
							:cx="x"
							:cy="y"
							r="3.5"
							fill="currentColor"
						/>
					</g>
				</svg>

				<!-- The hub comes first for screen readers and on narrow screens: it sums up the rest. -->
				<div
					:class="wide
						? 'absolute z-10 flex w-[200px] -translate-x-1/2 flex-col items-center'
						: 'flex items-center gap-3 px-1 sm:col-span-2'"
					:style="wide ? { left: `${map.hub.x}px`, top: `${map.hub.y - HUB_SIZE / 2}px` } : undefined"
				>
					<div
						:class="['flex shrink-0 flex-col items-center justify-center gap-1.5 bg-[#10161F] text-white', wide ? 'map-hub rounded-[34px]' : 'h-12 w-12 rounded-2xl']"
						:style="wide ? { width: `${HUB_SIZE}px`, height: `${HUB_SIZE}px` } : undefined"
					>
						<img
							src="/favicon.svg"
							alt=""
							:width="wide ? 44 : 32"
							:height="wide ? 44 : 32"
						>
						<span
							v-if="wide"
							class="max-w-[112px] truncate text-[13px] font-semibold"
						>{{ host }}</span>
					</div>
					<p :class="['text-[13px] leading-normal text-app-text-3', wide ? 'mt-5 rounded-lg bg-app-surface-2 px-2 text-center' : '']">
						<strong class="block font-semibold text-app-text">{{ tn('{n} device online', '{n} devices online', online) }}</strong>
						{{ hubText(tunnels.length, drives?.length ?? null, { copies: storage?.copies.length ?? 0, drives: storage?.drives.length ?? 0, between: doorsOn.length, pages: websOn.length }) }}
					</p>
				</div>

				<section
					v-for="card in map.cards"
					:key="card.group.key"
					:aria-label="card.group.title"
					:class="['rounded-[14px] border border-app-border bg-app-surface px-1.5', wide ? 'absolute' : 'pb-1.5']"
					:style="wide ? { left: `${card.x}px`, top: `${card.y}px`, width: `${CARD_WIDTH}px`, height: `${card.height}px` } : undefined"
				>
					<div class="flex h-[42px] items-center gap-1.5 px-2.5 text-xs font-medium text-app-text-3">
						<MapPin
							v-if="card.group.located"
							class="h-3.5 w-3.5 shrink-0"
							aria-hidden="true"
						/>
						<h3 class="truncate font-semibold text-app-text-2">
							{{ card.group.title }}
						</h3>
						<span
							v-if="!card.group.continued"
							class="ml-auto shrink-0"
						>{{ t('{online} of {total} online', { online: card.group.online, total: card.group.total }) }}</span>
					</div>
					<ul>
						<li
							v-for="device in card.group.devices"
							:key="device.id"
							class="h-12"
						>
							<button
								type="button"
								:aria-pressed="device.id === modelValue"
								:class="[
									'flex h-11 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent',
									device.id === modelValue ? 'bg-app-chip' : 'hover:bg-app-hover',
								]"
								@click="$emit('update:modelValue', device.id)"
							>
								<span :class="['relative shrink-0', isOnline(device) ? '' : 'opacity-60']">
									<ClientIcon
										:os-full-name="device.os_full_name"
										:os-kernel="device.os_kernel"
										:os-family="device.os_family"
										:os="device.os"
										:tile="30"
										class="block"
									/>
									<span
										aria-hidden="true"
										:class="['absolute -bottom-[3px] -right-[3px] h-[9px] w-[9px] rounded-full ring-2 ring-app-surface', isOnline(device) ? 'bg-[#22C55E]' : 'border-2 border-app-text-4 bg-app-surface']"
									/>
								</span>
								<span :class="['min-w-0 flex-1 truncate font-mono text-[13px] font-medium', isOnline(device) ? 'text-app-text' : 'text-app-text-3']">{{ device.name || device.id }}</span>
								<DirectStateIcon
									v-if="direct?.[device.id]"
									:outlook="direct[device.id]!"
								/>
								<span
									v-for="link in links.get(device.id)"
									:key="link.kind"
									:title="ICONS[link.kind] ? link.label : undefined"
									:class="['inline-flex shrink-0 items-center gap-1 rounded-md px-[7px] py-[3px] text-[11px] font-semibold', KINDS[link.kind].badge]"
								>
									<component
										:is="ICONS[link.kind]"
										v-if="ICONS[link.kind]"
										class="h-3 w-3"
										aria-hidden="true"
									/>
									<span :class="link.kind === 'between' || (ICONS[link.kind] && crowded(device.id)) ? 'sr-only' : ''">{{ link.label }}</span>{{ link.count > 1 ? ` ×${link.count}` : '' }}
								</span>
								<span
									v-if="!isOnline(device)"
									class="shrink-0 text-xs text-app-text-3"
								>{{ t('offline') }}</span>
							</button>
						</li>
					</ul>
					<button
						v-if="card.group.expandable"
						type="button"
						:aria-expanded="opened.has(card.group.openKey)"
						class="flex h-11 w-full items-center rounded-[10px] px-2.5 text-[13px] font-medium text-app-link hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent"
						@click="toggle(card.group.openKey)"
					>
						{{ opened.has(card.group.openKey) ? t('Show fewer') : tn('{n} more', '{n} more', card.group.hidden) }}
					</button>
				</section>

				<!-- Web pages that reach devices directly, and storage locations: Google Cloud Storage buckets the devices copy to or use as drives. -->
				<section
					v-if="map.clouds.length"
					:aria-label="t('Around Procy')"
					:class="wide ? 'contents' : 'flex flex-col gap-2 sm:col-span-2'"
				>
					<h3
						v-if="!wide"
						class="px-1 text-xs font-semibold text-app-text-3"
					>
						{{ t('Directly, not through the Procy server') }}
					</h3>
					<NuxtLink
						v-for="cloud in map.clouds"
						:key="cloud.id"
						:to="cloud.id === PAGES ? WEB_LIST : LOCATIONS_PAGE"
						:class="[
							'flex items-center gap-2.5 rounded-[14px] border bg-app-surface px-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent',
							cloud.id === PAGES ? 'border-app-pink/40 hover:border-app-pink' : 'border-app-sky-line/50 hover:border-app-sky-line',
							wide ? 'absolute z-10 map-cloud' : 'h-14',
						]"
						:style="wide ? { left: `${cloud.x}px`, top: `${cloud.y}px`, width: `${CLOUD_WIDTH}px`, height: `${CLOUD_HEIGHT}px` } : undefined"
					>
						<span :class="['flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', cloud.id === PAGES ? 'bg-app-pink-bg text-app-pink' : 'bg-app-sky-bg text-app-sky']">
							<component
								:is="cloud.id === PAGES ? AppWindow : Cloud"
								class="h-[18px] w-[18px]"
								aria-hidden="true"
							/>
						</span>
						<span
							v-if="cloud.id === PAGES"
							class="min-w-0 flex-1"
						>
							<span class="block truncate text-[13px] font-semibold text-app-text">{{ t('Web pages') }}</span>
							<span class="block truncate text-[11px] text-app-text-3">{{ browsers ? tn('{n} connected', '{n} connected', browsers) : t('None connected') }}</span>
						</span>
						<span
							v-else
							class="min-w-0 flex-1"
						>
							<span class="block truncate text-[13px] font-semibold text-app-text">{{ locationById(cloud.id)?.name ?? cloud.id }}</span>
							<span class="block truncate font-mono text-[11px] text-app-text-3">{{ cloudWhere(cloud.id) }}</span>
						</span>
						<span
							v-if="cloudErrors.has(cloud.id)"
							class="h-2 w-2 shrink-0 rounded-full bg-app-danger"
							:aria-label="t('Needs attention')"
							role="img"
						/>
					</NuxtLink>
				</section>
			</div>
		</div>
		<ul
			v-if="devices.length"
			:aria-label="t('Colours')"
			class="flex flex-wrap gap-x-[22px] gap-y-2 border-t border-app-border px-[18px] py-3 text-xs text-app-text-3"
		>
			<li
				v-for="entry in legend"
				:key="entry.label"
				class="inline-flex items-center gap-1.5"
			>
				<span
					aria-hidden="true"
					:class="['h-[3px] w-5 rounded-sm', entry.line, 'dashed' in entry ? 'legend-dashed' : 'bg-current']"
				/>
				{{ entry.label }}
			</li>
			<li
				v-for="state in states"
				:key="state"
				class="inline-flex items-center gap-1.5"
			>
				<component
					:is="LOOKS[state].icon"
					:class="['h-3.5 w-3.5 shrink-0', LOOKS[state].class]"
					:stroke-width="2.2"
					aria-hidden="true"
				/>
				{{ stateLabel(state) }}
			</li>
			<li
				v-if="around || storage"
				:class="['inline-flex items-center gap-1.5 sm:ml-auto', around ? '' : 'text-app-sky']"
			>
				<component
					:is="around ? Spline : CloudUpload"
					class="h-3.5 w-3.5 shrink-0"
					aria-hidden="true"
				/>
				{{ around ? t('Lines around the middle don’t go through the Procy server.') : t('Cloud storage goes directly from the device to the bucket.') }}
			</li>
		</ul>
	</section>
</template>

<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import { AppWindow, ArrowLeftRight, Cloud, CloudUpload, MapPin, Monitor, Spline } from 'lucide-vue-next';
import type { Component } from 'vue';
import ClientIcon from '~/components/device/ClientIcon.vue';
import DirectStateIcon from '~/components/direct/DirectStateIcon.vue';
import { LOOKS } from '~/components/direct/stateLooks';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import type { Client, Drive, StorageCopy, StorageDrive, StorageLocation, Tunnel } from '~/types';
import {
	AROUND_KINDS, CARD_WIDTH, CLOUD_HEIGHT, CLOUD_WIDTH, HUB_SIZE, MIN_MAP_WIDTH, directPairs, doorWays, groupDevices, hubText, layoutMap, linksOf, type LinkKind,
} from '~/utils/connectionMap';
import { checkText, DIRECT_STATES, stateLabel, type DirectOutlook, type WebTunnel } from '~/utils/direct';
import type { Door } from '~/utils/doors';
import { WEB_LIST } from '~/utils/tunnelList';
import { LOCATIONS_PAGE, cloudLinks } from '~/utils/storage';
import { isOnline } from '~/utils/deviceList';
import { t, tn } from '~/utils/i18n';

const props = defineProps<{
	devices: Client[];
	tunnels: Tunnel[];
	/** Null or missing where drives aren't offered. */
	drives?: Drive[] | null;
	/** Copies and cloud drives; null or missing where cloud storage isn't offered. */
	storage?: { locations: StorageLocation[]; copies: StorageCopy[]; drives: StorageDrive[] } | null;
	/** Tunnels between devices. */
	doors?: Door[];
	/** Tunnels from web pages. */
	webs?: WebTunnel[];
	/** What to expect of direct connections, by device; only those that use them. */
	direct?: Record<string, DirectOutlook>;
	/** What the hub is called: the server's host name. */
	host: string;
	loading?: boolean;
	error?: string;
}>();
/** The ID of the selected device. */
defineModel<string | null>({ required: true });

const KINDS: Record<LinkKind, { line: string; badge: string }> = {
	ssh: { line: 'text-app-blue', badge: 'bg-app-blue-bg text-app-blue' },
	rdp: { line: 'text-app-purple', badge: 'bg-app-purple-bg text-app-purple' },
	web: { line: 'text-app-ok', badge: 'bg-app-ok-bg text-app-ok' },
	vnc: { line: 'text-app-warn', badge: 'bg-app-warn-bg text-app-warn' },
	other: { line: 'text-app-text-3', badge: 'bg-app-chip text-app-text-2' },
	drive: { line: 'text-app-teal', badge: 'bg-app-teal-bg text-app-teal' },
	between: { line: 'text-app-pink', badge: 'bg-app-pink-bg text-app-pink' },
	direct: { line: 'text-app-pink', badge: 'bg-app-pink-bg text-app-pink' },
	page: { line: 'text-app-pink', badge: 'bg-app-pink-bg text-app-pink' },
	cloud_drive: { line: 'text-app-sky-line', badge: 'bg-app-sky-bg text-app-sky' },
	copy: { line: 'text-app-sky-line', badge: 'bg-app-sky-bg text-app-sky' },
};
/** Kinds with an icon, which stands for the name where there is little room. */
const ICONS: Partial<Record<LinkKind, Component>> = { between: ArrowLeftRight, direct: Spline, page: AppWindow, cloud_drive: Cloud, copy: CloudUpload };
/** Web pages have a place on the map like a storage location. */
const PAGES = '@pages';
const kindName = (kind: LinkKind): string =>
	({ ssh: 'SSH', rdp: t('Remote desktop'), web: t('Web'), vnc: 'VNC', other: t('Other port'), drive: t('Drive'), between: t('Between devices'), direct: t('Direct'), page: t('Web pages'), cloud_drive: t('Cloud drive'), copy: t('Copy') })[kind];

const area = ref<HTMLElement | null>(null);
const { width } = useElementSize(area);
const wide = computed(() => width.value >= MIN_MAP_WIDTH);

const opened = ref(new Set<string>());
const toggle = (key: string) => {
	const next = new Set(opened.value);
	if (!next.delete(key)) next.add(key);
	opened.value = next;
};

const doorsOn = computed(() => (props.doors ?? []).filter(d => d.enabled));
const websOn = computed(() => (props.webs ?? []).filter(w => w.tunnel.enabled));
const browsers = computed(() => websOn.value.reduce((n, w) => n + w.browsers, 0));
const links = computed(() => linksOf(props.tunnels, props.drives ?? [], props.storage ?? undefined, doorsOn.value, websOn.value.map(w => w.clientId)));
/** Something goes from device to device, or from a web page to a device, without the server. */
const around = computed(() => websOn.value.length > 0 || doorsOn.value.some(d => doorWays(d).direct));
const groups = computed(() => groupDevices(props.devices, links.value, opened.value));
/** One line per device and location, for the devices on the map. */
const storageLines = computed(() => {
	const known = new Set(props.devices.map(d => d.id));
	return cloudLinks(props.storage?.copies ?? [], props.storage?.drives ?? []).filter(l => known.has(l.device));
});
const pageLines = computed(() => {
	const known = new Set(props.devices.map(d => d.id));
	return websOn.value.filter(w => known.has(w.clientId))
		.map(w => ({ device: w.clientId, location: PAGES, state: checkText(w).tone === 'danger' ? 'error' as const : w.browsers ? 'active' as const : 'idle' as const }));
});
const storageMap = computed(() => ({
	locations: [...(pageLines.value.length ? [PAGES] : []), ...[...new Set(storageLines.value.map(l => l.location))].sort(byLocationName)],
	lines: [...pageLines.value, ...storageLines.value],
}));
const map = computed(() => layoutMap(groups.value, width.value, links.value, storageMap.value, directPairs(doorsOn.value)));
const locationById = (id: string) => props.storage?.locations.find(l => l.id === id) ?? null;
/** The bucket a cloud card shows; shared storage in Procy storage has none to show. */
const cloudWhere = (id: string) => {
	const location = locationById(id);
	if (!location) return t('Unknown location');
	return location.bucket ? `gs://${location.bucket}` : t('Procy storage');
};
const byLocationName = (a: string, b: string) => (locationById(a)?.name ?? a).localeCompare(locationById(b)?.name ?? b, undefined, { numeric: true });
const cloudErrors = computed(() => new Set([...pageLines.value, ...storageLines.value].filter(l => l.state === 'error').map(l => l.location)));
/** A device with more than one badge shows the cloud ones as icons, so that its name keeps room. */
const crowded = (id: string) => (links.value.get(id)?.length ?? 0) > 1;
const online = computed(() => props.devices.filter(isOnline).length);

/** The states that are on the map. */
const states = computed(() => DIRECT_STATES.filter(s => props.devices.some(d => props.direct?.[d.id]?.state === s)));

// SSH, remote desktop, web and drives always, so that the colours can be learned; the others when there is one.
const legend = computed(() => {
	const used = new Set([...links.value.values()].flat().map(l => l.kind));
	const always: LinkKind[] = ['ssh', 'rdp', 'web', ...(props.drives ? ['drive' as const] : [])];
	return [
		...(Object.keys(KINDS) as LinkKind[])
			.filter(kind => !AROUND_KINDS.includes(kind) && kind !== 'between' && (always.includes(kind) || used.has(kind)))
			.map(kind => ({ label: kindName(kind), line: KINDS[kind].line })),
		// One colour, through the server or not: the way of the line says that.
		...(used.has('between') || used.has('direct') ? [{ label: t('Between devices'), line: 'text-app-pink' }] : []),
		...(used.has('page') ? [{ label: t('Web pages'), line: 'text-app-pink' }] : []),
		// Cloud storage: one colour for copies and cloud drives, and how a line looks when one needs someone.
		...(props.storage ? [{ label: t('Cloud storage'), line: 'text-app-sky-line' }] : []),
		...(cloudErrors.value.size ? [{ label: cloudErrors.value.has(PAGES) ? t('Needs attention') : t('Cloud storage needs attention'), line: 'text-app-danger', dashed: true }] : []),
		{ label: t('Connected, nothing open'), line: 'text-app-border-strong' },
	];
});
</script>

<style scoped>
/* A picture more than a list: it may be taller than the lists. */
.map-area {
	--list-max: 80dvh;
	background-color: rgb(var(--app-surface-2));
	background-image: radial-gradient(rgb(var(--app-border)) 1px, transparent 1px);
	background-size: 20px 20px;
}
.map-hub { box-shadow: 0 0 0 8px rgb(var(--app-surface)), 0 0 0 9px rgb(var(--app-border-strong)); }
.map-flow { stroke-dasharray: 6 6; animation: map-flow 1.2s linear infinite; }
.map-dashed { stroke-dasharray: 5 5; }
.map-cloud { box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 0 0 4px rgb(var(--app-surface-2)); }
.legend-dashed { background-image: linear-gradient(90deg, currentColor 50%, transparent 50%); background-size: 6px 3px; }
@keyframes map-flow { to { stroke-dashoffset: -24; } }
@media (prefers-reduced-motion: reduce) {
	.map-flow { animation: none; }
}
</style>

<template>
	<!-- The device picked on the connection map, and what is open to it. -->
	<section
		:aria-label="t('Device {name}', { name })"
		class="rounded-xl border border-app-border bg-app-surface p-[18px]"
	>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div class="min-w-[min(100%,240px)] flex-1 basis-auto">
				<h2 class="truncate font-mono text-[17px] font-semibold text-app-text">
					<NuxtLink
						:to="`/dashboard/${device.id}`"
						class="hover:text-app-link hover:underline"
					>
						{{ name }}
					</NuxtLink>
				</h2>
				<p class="mt-1 w-0 min-w-full truncate text-[13px] text-app-text-3">
					{{ summary }}
				</p>
				<p
					v-if="direct"
					class="mt-1 flex items-start gap-1.5 text-[13px] text-app-text-3"
				>
					<component
						:is="LOOKS[direct.state].icon"
						:class="['mt-0.5 h-3.5 w-3.5 shrink-0', LOOKS[direct.state].class]"
						:stroke-width="2.2"
						aria-hidden="true"
					/>
					<span>{{ t('Direct connections: {state}.', { state: stateLabel(direct.state) }) }} {{ outlookDetails(direct, relativeTime).join(' ') }}</span>
				</p>
			</div>
			<div class="flex max-w-full flex-none flex-wrap items-center gap-2.5">
				<ConnectButton
					:device="device"
					variant="header"
				/>
				<AppButton
					v-if="canCreateTunnels"
					variant="secondary"
					:disabled="!online"
					@click="$emit('tunnel')"
				>
					<Cable
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Open tunnel') }}
				</AppButton>
				<AppButton
					v-if="canMapDrives"
					variant="teal"
					:to="`/dashboard/${device.id}?tab=drives`"
				>
					<HardDrive
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Map drive') }}
				</AppButton>
				<AppButton
					v-if="storage"
					variant="sky"
					:to="storageTab(device.id)"
				>
					<Cloud
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Cloud storage') }}
				</AppButton>
			</div>
		</div>
		<ul
			v-if="tunnels.length || doors.length || web || drives.length || cloudDrives.length || copies.length"
			class="mt-3.5"
		>
			<li
				v-for="tunnel in tunnels"
				:key="tunnel.id"
				class="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-app-border py-2.5 text-[13px] last:pb-0"
			>
				<span :class="['min-w-[52px] rounded-md px-2 py-[3px] text-center text-xs font-semibold', tunnel.badge.class]">{{ tunnel.badge.label }}</span>
				<span class="max-w-[min(100%,400px)] truncate font-mono text-app-text">:{{ tunnel.lport }} → {{ tunnel.destination }}</span>
				<OpenToAnyBadge v-if="tunnel.openToAll" />
				<span class="text-app-text-3">{{ t('{opened}, {closes}', { opened: tunnel.createdAgo, closes: tunnel.closes.inline }) }}</span>
				<div class="ml-auto inline-flex items-center gap-1">
					<TunnelActions
						compact
						:tunnel="tunnel"
						@connect="$emit('connect', tunnel)"
						@close="$emit('close', tunnel)"
					/>
				</div>
			</li>
			<li
				v-for="row in moreTunnels"
				:key="row.key"
				class="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-app-border py-2.5 text-[13px] last:pb-0"
			>
				<span class="min-w-[52px] rounded-md bg-app-pink-bg px-2 py-[3px] text-center text-xs font-semibold text-app-pink">{{ row.badge }}</span>
				<NuxtLink
					:to="row.to"
					class="min-w-0 truncate font-medium text-app-text hover:text-app-link hover:underline"
				>
					{{ row.name }}
				</NuxtLink>
				<span class="min-w-0 truncate font-mono text-app-text-2">{{ row.path }}</span>
				<span
					v-if="row.way"
					class="text-app-text-3"
				>{{ row.way }}</span>
				<DoorStatusPill
					v-if="row.door"
					:door="row.door"
					class="ml-auto"
				/>
				<DirectStatusPill
					v-else-if="web"
					:status="webTunnelStatus(web)"
					class="ml-auto"
				/>
			</li>
			<li
				v-for="drive in drives"
				:key="drive.id"
				class="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-app-border py-2.5 text-[13px] last:pb-0"
			>
				<span class="min-w-[52px] rounded-md bg-app-teal-bg px-2 py-[3px] text-center text-xs font-semibold text-app-teal">{{ t('Drive') }}</span>
				<span class="min-w-0 break-all font-mono text-app-text">{{ driveTitle(drive) }}</span>
				<span class="min-w-0 text-app-text-3 [overflow-wrap:anywhere]">{{ mappedBy(drive) }}</span>
			</li>
			<li
				v-for="row in cloudRows"
				:key="row.key"
				class="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-app-border py-2.5 text-[13px] last:pb-0"
			>
				<span class="inline-flex min-w-[52px] items-center justify-center gap-1 rounded-md bg-app-sky-bg px-2 py-[3px] text-xs font-semibold text-app-sky">
					<component
						:is="row.kind === 'copy' ? CloudUpload : Cloud"
						class="h-3 w-3"
						aria-hidden="true"
					/>
					{{ row.kind === 'copy' ? t('Copy') : t('Cloud drive') }}
				</span>
				<span class="min-w-0 break-all font-mono text-app-text">{{ row.from }}</span>
				<component
					:is="row.arrow"
					class="h-3.5 w-3.5 shrink-0 text-app-sky"
					aria-hidden="true"
				/>
				<span class="sr-only">{{ row.arrowLabel }}</span>
				<span class="min-w-0 font-mono text-app-text-2 [overflow-wrap:anywhere]">{{ row.to }}</span>
				<StateChip
					:state="row.state"
					class="ml-auto"
				/>
			</li>
		</ul>
		<p
			v-else
			class="mt-3.5 border-t border-app-border pt-3 text-[13px] text-app-text-3"
		>
			{{ canMapDrives ? t('Nothing is open to this device.') : t('No tunnel is open to this device.') }}
		</p>
	</section>
</template>

<script setup lang="ts">
import { ArrowLeft, ArrowLeftRight, ArrowRight, Cable, Cloud, CloudUpload, HardDrive } from 'lucide-vue-next';
import ConnectButton from '~/components/device/ConnectButton.vue';
import { isClientOnline, osLabel, relativeTime } from '~/components/device/deviceHelpers';
import { LOOKS } from '~/components/direct/stateLooks';
import DirectStatusPill from '~/components/direct/DirectStatusPill.vue';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import StateChip from '~/components/storage/StateChip.vue';
import OpenToAnyBadge from '~/components/tunnels/OpenToAnyBadge.vue';
import TunnelActions, { type TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import type { Client, Drive, StorageCopy, StorageDrive, StorageLocation } from '~/types';
import { browsersText, outlookDetails, stateLabel, webTunnelStatus, type DirectOutlook, type WebTunnel } from '~/utils/direct';
import { doorWay, type Door } from '~/utils/doors';
import { driveTitle, mappedBy } from '~/utils/drives';
import { t } from '~/utils/i18n';
import { copySourceText, copyState, directionLabel, driveState, locationText, shareTitleOf, storageTab } from '~/utils/storage';
import { betweenLink, webLink } from '~/utils/tunnelList';

const props = withDefaults(defineProps<{
	device: Client;
	tunnels: TunnelRow[];
	/** The tunnels between this device and others. */
	doors?: Door[];
	/** Its tunnel from web pages. */
	web?: WebTunnel | null;
	/** What to expect of its direct connections, where it uses them. */
	direct?: DirectOutlook;
	drives: Drive[];
	/** The device's cloud drives and copies, and the locations they use. */
	cloudDrives?: StorageDrive[];
	copies?: StorageCopy[];
	locations?: StorageLocation[];
	/** Saved shared drives' titles by `device/credential` (shareTitles of utils/storage.ts). */
	shareTitles?: Record<string, string>;
}>(), { doors: () => [], web: null, cloudDrives: () => [], copies: () => [], locations: () => [], shareTitles: () => ({}) });
defineEmits<{
	(e: 'tunnel'): void;
	(e: 'connect' | 'close', tunnel: TunnelRow): void;
}>();

const { canCreateTunnels, storage } = useCapabilities();
const moreTunnels = computed(() => [
	...props.doors.map(door => ({
		key: `between/${door.id}`, badge: t('Between devices'), to: betweenLink(door.id), name: door.name, path: `${door.entryName} → ${door.exitName}`, way: doorWay(door), door: door as Door | null,
	})),
	...(props.web
		? [{
				key: 'web', badge: t('From web pages'), to: webLink(props.web.clientId), name: props.web.tunnel.name, path: `→ ${props.web.tunnel.target}`,
				way: props.web.tunnel.enabled ? browsersText(props.web.browsers) : '', door: null,
			}]
		: []),
]);
const locationOf = (id: string) => props.locations.find(l => l.id === id) ?? null;
const cloudRows = computed(() => [
	...props.cloudDrives.map(drive => ({
		key: `drive/${drive.id}`, kind: 'drive' as const, from: locationText(locationOf(drive.location_id), drive.prefix), to: drive.mount,
		arrow: ArrowRight, arrowLabel: t('appears as'), state: driveState(drive),
	})),
	...props.copies.map(copy => ({
		key: `copy/${copy.id}`, kind: 'copy' as const, from: copySourceText(copy, shareTitleOf(props.shareTitles, copy)), to: locationText(locationOf(copy.location_id), copy.prefix),
		arrow: { both: ArrowLeftRight, download: ArrowLeft, upload: ArrowRight }[copy.direction], arrowLabel: directionLabel(copy.direction), state: copyState(copy),
	})),
]);
const { canMapDrives } = useConnect();
const name = computed(() => props.device.name || props.device.id);
const online = computed(() => isClientOnline(props.device));
const summary = computed(() => [
	osLabel(props.device),
	props.device.labels?.city,
	online.value
		? t('online')
		: props.device.disconnected_at ? t('offline, last seen {time}', { time: relativeTime(props.device.disconnected_at) }) : t('offline'),
].filter(Boolean).join(', '));
</script>

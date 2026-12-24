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
			</div>
		</div>
		<ul
			v-if="tunnels.length || drives.length"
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
				v-for="drive in drives"
				:key="drive.id"
				class="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-app-border py-2.5 text-[13px] last:pb-0"
			>
				<span class="min-w-[52px] rounded-md bg-app-teal-bg px-2 py-[3px] text-center text-xs font-semibold text-app-teal">{{ t('Drive') }}</span>
				<span class="min-w-0 break-all font-mono text-app-text">{{ driveTitle(drive) }}</span>
				<span class="min-w-0 text-app-text-3 [overflow-wrap:anywhere]">{{ mappedBy(drive) }}</span>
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
import { Cable, HardDrive } from 'lucide-vue-next';
import ConnectButton from '~/components/device/ConnectButton.vue';
import { isClientOnline, osLabel, relativeTime } from '~/components/device/deviceHelpers';
import OpenToAnyBadge from '~/components/tunnels/OpenToAnyBadge.vue';
import TunnelActions, { type TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import type { Client, Drive } from '~/types';
import { driveTitle, mappedBy } from '~/utils/drives';
import { t } from '~/utils/i18n';

const props = defineProps<{ device: Client; tunnels: TunnelRow[]; drives: Drive[] }>();
defineEmits<{
	(e: 'tunnel'): void;
	(e: 'connect' | 'close', tunnel: TunnelRow): void;
}>();

const { canCreateTunnels } = useCapabilities();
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

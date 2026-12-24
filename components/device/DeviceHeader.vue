<template>
	<header class="border-b border-app-border bg-app-surface">
		<div class="mx-auto w-full max-w-[1280px] px-4 pt-2 sm:px-6 sm:pt-5 lg:px-8">
			<!-- Phone: back row -->
			<div class="-ml-2 flex items-center gap-1 md:hidden">
				<NuxtLink
					to="/dashboard"
					:aria-label="t('Back to devices')"
					class="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-app-text hover:bg-app-hover"
				>
					<ChevronLeft
						class="h-5 w-5"
						aria-hidden="true"
					/>
				</NuxtLink>
				<span class="mr-auto text-[15px] font-semibold text-app-text">{{ t('Devices') }}</span>
				<DeviceActionsMenu
					:device="device"
					@action="emit('action', $event)"
				/>
			</div>

			<!-- Desktop: breadcrumb -->
			<nav
				:aria-label="t('Breadcrumb')"
				class="hidden items-center gap-2 text-[13px] text-app-text-3 md:flex"
			>
				<NuxtLink
					to="/dashboard"
					class="flex-none text-app-text-2 hover:text-app-link hover:underline"
				>{{ t('Devices') }}</NuxtLink>
				<template v-if="device?.groups?.length">
					<span aria-hidden="true">/</span>
					<span class="max-w-[40%] flex-none truncate">{{ device.groups[0] }}</span>
				</template>
				<span aria-hidden="true">/</span>
				<span
					aria-current="page"
					class="min-w-0 truncate font-medium text-app-text"
				>{{ device?.name || deviceId }}</span>
			</nav>

			<div class="mt-2 flex flex-wrap items-center justify-between gap-4 md:mt-3.5">
				<!-- The name decides whether the buttons fit beside it; the line under it takes the room that is left. -->
				<div class="flex min-w-[min(100%,340px)] max-w-full flex-1 basis-auto items-center gap-3.5">
					<ClientIcon
						:os-full-name="device?.os_full_name"
						:os-kernel="device?.os_kernel"
						:os-family="device?.os_family"
						:os="device?.os"
						:tile="48"
						:size="26"
					/>
					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-x-2.5">
							<h1 class="min-w-0 truncate font-mono text-xl font-medium tracking-tight text-app-text sm:text-2xl">
								{{ device?.name || deviceId }}
							</h1>
							<span
								:class="[
									'inline-flex h-[26px] flex-none items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold',
									online ? 'bg-app-ok-bg text-app-ok' : 'bg-app-muted text-app-text-3',
								]"
							>
								<span
									aria-hidden="true"
									:class="['h-[7px] w-[7px] rounded-full', online ? 'bg-[#22C55E]' : 'border-2 border-app-text-4']"
								/>
								{{ online ? t('Online') : t('Offline') }}
							</span>
							<button
								type="button"
								:aria-label="favorite ? t('Remove from favorites') : t('Add to favorites')"
								:aria-pressed="favorite"
								class="inline-flex h-9 w-9 flex-none items-center justify-center rounded-lg hover:bg-app-hover"
								@click="toggleFavorite(device?.id)"
							>
								<Star
									:class="['h-[18px] w-[18px]', favorite ? 'fill-[#D97706] text-[#D97706]' : 'text-app-text-3']"
									aria-hidden="true"
								/>
							</button>
						</div>
						<div class="mt-1 flex w-0 min-w-full gap-x-3.5 text-[13px] text-app-text-3">
							<span
								v-if="device?.ipv4?.length"
								class="flex-none font-mono"
							>{{ device.ipv4[0] }}</span>
							<span
								v-if="osName"
								class="min-w-0 truncate"
							>{{ osName }}</span>
							<span
								v-if="device?.os_arch"
								class="flex-none"
							>{{ device.os_arch }}</span>
							<span
								v-if="!online && device?.disconnected_at"
								class="flex-none"
							>{{ t('Last seen {time}', { time: relativeTime(device.disconnected_at) }) }}</span>
						</div>
					</div>
				</div>

				<!-- Desktop actions -->
				<div class="hidden max-w-full flex-none flex-wrap items-center gap-2.5 md:flex">
					<ConnectButton
						:device="device"
						variant="header"
					/>
					<AppButton
						v-if="canMapDrives"
						variant="teal"
						:disabled="drivesRefused"
						:title="drivesRefused ? drivesRefusedText : needsRequest ? needsRequestText() : undefined"
						@click="emit('action', 'drives')"
					>
						<component
							:is="needsRequest ? Lock : HardDrive"
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Map drive') }}
					</AppButton>
					<AppButton
						v-if="canCreateTunnels"
						variant="secondary"
						:title="needsRequest ? needsRequestText() : undefined"
						@click="emit('action', 'tunnel')"
					>
						<component
							:is="needsRequest ? Lock : Cable"
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Open tunnel') }}
					</AppButton>
					<!-- One main button: the terminal or remote desktop, where it is offered. -->
					<AppButton
						:variant="connectable ? 'secondary' : 'primary'"
						:title="needsRequest ? needsRequestText() : undefined"
						@click="emit('action', 'command')"
					>
						<component
							:is="needsRequest ? Lock : Terminal"
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Run command') }}
					</AppButton>
					<DeviceActionsMenu
						:device="device"
						bordered
						@action="emit('action', $event)"
					/>
				</div>
			</div>

			<!-- Phone actions -->
			<div :class="['mt-3.5 grid gap-2.5 md:hidden', ['grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-2'][Number(canCreateTunnels) + Number(connectable) + Number(canMapDrives)]]">
				<ConnectButton
					:device="device"
					variant="phone"
				/>
				<button
					v-if="canMapDrives"
					type="button"
					:disabled="drivesRefused"
					:title="drivesRefused ? drivesRefusedText : needsRequest ? needsRequestText() : undefined"
					class="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-app-teal-button px-2 text-[15px] leading-tight font-semibold text-white hover:bg-app-teal-button-hover disabled:cursor-not-allowed disabled:opacity-50"
					@click="emit('action', 'drives')"
				>
					<component
						:is="needsRequest ? Lock : HardDrive"
						class="h-[18px] w-[18px] shrink-0"
						aria-hidden="true"
					/>
					{{ t('Map drive') }}
				</button>
				<button
					type="button"
					:class="[
						'inline-flex h-12 items-center justify-center gap-2 rounded-xl text-[15px]',
						connectable ? 'border border-app-border-strong bg-app-surface font-medium text-app-text hover:bg-app-hover' : 'bg-app-accent font-semibold text-white hover:bg-app-accent-hover',
					]"
					:title="needsRequest ? needsRequestText() : undefined"
					@click="emit('action', 'command')"
				>
					<component
						:is="needsRequest ? Lock : Terminal"
						class="h-[18px] w-[18px] shrink-0"
						aria-hidden="true"
					/>
					{{ t('Run') }}
				</button>
				<button
					v-if="canCreateTunnels"
					type="button"
					class="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-app-border-strong bg-app-surface text-[15px] font-medium text-app-text hover:bg-app-hover"
					:title="needsRequest ? needsRequestText() : undefined"
					@click="emit('action', 'tunnel')"
				>
					<component
						:is="needsRequest ? Lock : Cable"
						class="h-[18px] w-[18px] shrink-0"
						aria-hidden="true"
					/>
					{{ t('Tunnel') }}
				</button>
			</div>

			<slot />
		</div>
	</header>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { Cable, ChevronLeft, HardDrive, Lock, Star, Terminal } from 'lucide-vue-next';
import ClientIcon from '~/components/device/ClientIcon.vue';
import ConnectButton from '~/components/device/ConnectButton.vue';
import DeviceActionsMenu from '~/components/device/DeviceActionsMenu.vue';
import { isClientOnline, osLabel, relativeTime, useFavoriteDevices } from '~/components/device/deviceHelpers';
import { refusesServer } from '~/utils/publicPorts';
import { needsRequestText } from '~/utils/accessRequests';
import { useSessionMethods } from '~/composables/useOwnApp';
import type { Client } from '~/types';

const props = defineProps<{
	device: Client;
	deviceId?: string;
}>();
const { canCreateTunnels } = useCapabilities();
const { canMapDrives } = useConnect();
// Drives are connections the server makes: a device that refuses them can't be mapped.
const drivesRefused = computed(() => refusesServer(props.device));
const drivesRefusedText = computed(() => t('{device} doesn\'t accept connections made by the Procy server (its [connections] accept_from_server setting).', { device: String(props.device?.name || props.device?.id) }));
const { mainSession } = useSessionMethods();
/** The device needs an approved access request, and none runs: the buttons lead to the request form. */
const accessRequests = useAccessRequests();
const needsRequest = computed(() => accessRequests.blocked(props.device?.id));
/** The terminal or remote desktop button is there. */
const connectable = computed(() => mainSession(props.device) !== null);

const emit = defineEmits<{
	(e: 'action', action: string): void;
}>();

const { isFavorite, toggleFavorite } = useFavoriteDevices();
const online = computed(() => isClientOnline(props.device));
const favorite = computed(() => isFavorite(props.device?.id));
const osName = computed(() => osLabel(props.device));
</script>

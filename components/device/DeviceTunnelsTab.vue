<template>
	<div class="flex flex-col gap-4">
		<TunnelList
			:device-part="devicePart"
			:between-part="between"
			:web-part="web"
			:tunnels="rows"
			:filter="filter"
			:can-create="canCreate"
			:selected="picked"
			:device="{ id, name: deviceName }"
			@update:filter="filter = $event"
			@connect="pickedId = $event.id"
			@close="triggerDeleteTunnel"
			@new="$emit('addtunnel')"
			@retry="load"
		>
			<template #actions>
				<AppButton
					v-if="canCreate"
					size="sm"
					@click="$emit('addtunnel')"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('New tunnel') }}
				</AppButton>
			</template>
		</TunnelList>
		<TunnelHowTo
			v-if="picked"
			:tunnel="picked"
			:server-host="serverHost"
			:own-ip="profileIp"
		/>

		<DirectConnectionsCard
			v-if="direct"
			v-model="direct"
			:can-change="isAdmin"
			general
		/>

		<AppCard
			:title="t('Stored tunnels and service forwarding')"
			:description="t('Saved tunnel definitions for this device.')"
			flush
		>
			<!-- relative: else the hidden "Actions" heading widens the page on phones. -->
			<div
				v-list-scroll
				class="relative overflow-x-auto"
			>
				<table class="w-full border-collapse text-sm">
					<thead>
						<tr class="bg-app-surface-2">
							<th
								v-for="col in storedColumns"
								:key="col.id"
								scope="col"
								:class="thClass"
							>
								{{ col.label }}
							</th>
							<th
								scope="col"
								:class="thClass"
							>
								<span class="sr-only">{{ t('Actions') }}</span>
							</th>
						</tr>
					</thead>
					<tbody>
						<tr v-if="!storedTuns?.length">
							<td
								:colspan="storedColumns.length + 1"
								class="py-12 text-center text-app-text-3"
							>
								{{ t('No stored tunnels.') }}
							</td>
						</tr>
						<tr
							v-for="tun in storedTuns"
							:key="tun.id"
							class="hover:bg-app-hover"
						>
							<td :class="[tdClass, 'font-mono']">
								{{ tun.acl || tc('address', 'any') }}
							</td>
							<td :class="tdClass">
								<span class="rounded-md bg-app-chip px-2 py-0.5 font-mono text-xs font-medium text-app-text-2">{{ tun.scheme }}</span>
							</td>
							<td :class="[tdClass, 'font-mono']">
								{{ tun.remote_ip }}
							</td>
							<td :class="[tdClass, 'font-mono']">
								{{ tun.remote_port }}
							</td>
							<td :class="[tdClass, 'font-medium text-app-text']">
								{{ tun.name }}
								<span
									v-if="storedTunnelNote(portsMode, tun.acl)"
									class="mt-0.5 block text-xs font-normal text-app-warn"
								>{{ storedTunnelNote(portsMode, tun.acl) }}</span>
							</td>
							<td :class="tdClass">
								{{ tun.further_options?.is_service_forwarding ? t('Yes') : t('No') }}
							</td>
							<td :class="[tdClass, 'w-12 text-right']">
								<DropdownMenu>
									<DropdownMenuTrigger as-child>
										<button
											type="button"
											:aria-label="t('Actions for stored tunnel {name}', { name: tun.name })"
											:class="iconBtnClass"
										>
											<MoreHorizontal
												class="h-4 w-4"
												aria-hidden="true"
											/>
										</button>
									</DropdownMenuTrigger>
									<DropdownMenuContent :class="menuClass">
										<DropdownMenuItem
											:class="[menuItemClass, 'text-app-danger']"
											@click="triggerDeleteStoredTunnel(tun)"
										>
											{{ t('Delete') }}
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</AppCard>

		<CloseTunnelDialog
			v-model="deleteTunnelConfirmOpen"
			:tunnel="activeTunnel"
			@closed="load"
		/>
		<Modal
			v-model="deleteStoredTunnelConfirmOpen"
			:title="t('Please confirm!')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDeleteStoredTunnel"
		>
			<p class="py-2 text-sm text-app-text-2">
				{{ t('Do you want to delete the stored tunnel "{name}"?', { name: activeStoredTunnel?.name ?? '' }) }}
			</p>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import { t, tc } from '~/utils/i18n';
import { MoreHorizontal, Plus } from 'lucide-vue-next';
import DirectConnectionsCard from '~/components/direct/DirectConnectionsCard.vue';
import CloseTunnelDialog from '~/components/tunnels/CloseTunnelDialog.vue';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import TunnelHowTo from '~/components/tunnels/TunnelHowTo.vue';
import TunnelList from '~/components/tunnels/TunnelList.vue';
import type { StoredTunnel } from '~/types';
import type { DirectDevice } from '~/utils/direct';
import { useTunnelList } from '~/composables/tunnels/useTunnelList';
import { useTunnelHost } from '~/composables/useTunnelConnect';
import { usePublicPorts } from '~/composables/usePublicPorts';
import { storedTunnelNote } from '~/utils/publicPorts';
import type { TunnelFilter } from '~/utils/tunnelList';

const props = withDefaults(defineProps<{
	id: string;
	deviceName?: string;
}>(), {
	deviceName: '',
});

defineEmits<{
	(e: 'addtunnel'): void;
}>();
const { canCreate } = useNewTunnel();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { ip: profileIp } = storeToRefs(useProfile());
const serverHost = useTunnelHost();

const { device: devicePart, between, web, deviceRows: rows, load } = useTunnelList({ id: props.id, name: props.deviceName || props.id });
const filter = ref<TunnelFilter>('all');
/** Only after "Connect" or "Details". */
const pickedId = ref('');
const picked = computed(() => (filter.value !== 'all' && filter.value !== 'device' ? null : rows.value.find(r => r.id === pickedId.value) ?? null));
defineExpose({ load });

// ---- direct connections of the device, whatever they are for ----
const { directConnections } = useCapabilities();
const { isAdmin } = useIsAdmin();
const direct = ref<DirectDevice | null>(null);
watch(directConnections, async (on) => {
	if (!on) return;
	try {
		direct.value = await $api.direct.get(props.id);
	}
	catch {
		// No card: the tunnels themselves say what doesn't work.
	}
}, { immediate: true });

const publicPorts = usePublicPorts();
void publicPorts.load();
const { mode: portsMode } = publicPorts;

const storedColumns = computed(() => [
	{ id: 'acl', label: t('Allowed clients') },
	{ id: 'scheme', label: t('Scheme') },
	{ id: 'destination', label: t('Destination') },
	{ id: 'port', label: t('Port') },
	{ id: 'name', label: t('Name') },
	{ id: 'forwarding', label: t('Service forwarding') },
]);
const thClass = 'whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 border-b border-app-border';
const tdClass = 'px-3 py-3 border-b border-app-border-subtle text-app-text-2';
const iconBtnClass = 'inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text';
const menuClass = 'w-max min-w-[11rem] rounded-[10px] border border-app-border bg-app-surface p-1 text-app-text shadow-lg';
const menuItemClass = 'flex w-full cursor-pointer items-center whitespace-nowrap rounded-md px-2.5 py-2 text-[13px] focus:bg-app-hover';

const { data: storedTuns, refresh: refreshStoredTunnels } = useAsyncData(`stored_tunnels_${props.id}`, () => $api.clients.storedTunnels(props.id));

const deleteTunnelConfirmOpen = ref(false);
const activeTunnel = ref<TunnelRow | null>(null);
const deleteStoredTunnelConfirmOpen = ref(false);
const activeStoredTunnel = ref<StoredTunnel | null>(null);

const triggerDeleteTunnel = (tunnel: TunnelRow) => {
	activeTunnel.value = tunnel;
	deleteTunnelConfirmOpen.value = true;
};

const triggerDeleteStoredTunnel = (tun: StoredTunnel) => {
	activeStoredTunnel.value = tun;
	deleteStoredTunnelConfirmOpen.value = true;
};

const confirmDeleteStoredTunnel = async () => {
	if (!activeStoredTunnel.value) return;
	await $api.clients.deleteStoredTunnel(props.id, activeStoredTunnel.value.id);
	snackbar.add({ type: 'success', text: t('Stored tunnel deleted') });
	deleteStoredTunnelConfirmOpen.value = false;
	await refreshStoredTunnels();
};
</script>

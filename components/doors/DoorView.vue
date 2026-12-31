<template>
	<!--
		One tunnel between devices: its status, and that of each device when it has several entry or exit devices, the path
		and what is encrypted on it, its numbers, and what each device needs.
	-->
	<div class="flex flex-col gap-5">
		<p
			v-if="exitGated"
			class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-4 text-sm text-app-warn"
			role="status"
		>
			{{ doorIntoGated() }} {{ t('Review it.') }}
		</p>
		<AppCard>
			<div class="flex flex-col gap-4">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<h2 class="min-w-0 text-lg font-semibold text-app-text [overflow-wrap:anywhere]">
						{{ door.name }}
					</h2>
					<div
						v-if="canChange && !door.profileId"
						class="flex flex-wrap items-center gap-2"
					>
						<AppButton
							size="sm"
							:variant="door.enabled ? 'secondary' : 'primary'"
							:disabled="busy"
							@click="$emit('toggle')"
						>
							{{ door.enabled ? t('Turn off') : t('Turn on') }}
						</AppButton>
						<AppButton
							size="sm"
							variant="secondary"
							:disabled="busy"
							@click="$emit('edit')"
						>
							{{ t('Edit') }}
						</AppButton>
						<AppButton
							size="sm"
							variant="danger"
							:disabled="busy"
							@click="$emit('delete')"
						>
							{{ t('Delete') }}
						</AppButton>
					</div>
				</div>

				<p
					v-if="door.profileId"
					class="text-[13px] text-app-text-2"
				>
					<AppRich :text="canChange ? t('From the device profile {profile}. Change or remove it there.') : t('From the device profile {profile}.')">
						<template #profile>
							<NuxtLink
								v-if="canChange"
								:to="{ path: '/device-profiles/edit', query: { id: door.profileId } }"
								class="font-medium text-app-link underline underline-offset-2 [overflow-wrap:anywhere]"
							>{{ door.profileName }}</NuxtLink>
							<span
								v-else
								class="[overflow-wrap:anywhere]"
							>{{ door.profileName }}</span>
						</template>
					</AppRich>
				</p>

				<div
					role="status"
					class="flex flex-col items-start gap-1.5 text-[13px] text-app-text-2"
				>
					<DoorStatusPill :door="door" />
					<p
						v-if="status.detail"
						class="[overflow-wrap:anywhere]"
					>
						{{ status.detail }}
					</p>
					<p
						v-if="status.todo"
						class="[overflow-wrap:anywhere]"
					>
						{{ status.todo }}
					</p>
				</div>

				<section
					v-if="group"
					:aria-labelledby="`${uid}-devices`"
					class="flex flex-col gap-2"
				>
					<h3
						:id="`${uid}-devices`"
						class="text-sm font-semibold text-app-text"
					>
						{{ t('Devices') }}
					</h3>
					<ul
						v-list-scroll
						class="flex flex-col divide-y divide-app-border-subtle rounded-xl border border-app-border"
					>
						<li
							v-for="x in door.devices"
							:key="`${x.role}-${x.clientId}`"
							class="flex flex-col gap-2 p-3 text-[13px] sm:flex-row sm:items-start sm:justify-between sm:gap-4"
						>
							<div class="flex min-w-0 flex-col gap-0.5">
								<p class="font-mono font-semibold text-app-text [overflow-wrap:anywhere]">
									{{ x.name }}
								</p>
								<p class="text-xs text-app-text-3">
									{{ roleLabel(x) }}<template v-if="x.role === 'entry'">
										· {{ tn('{n} open connection', '{n} open connections', x.open, { n: formatCount(x.open) }) }}
									</template>
								</p>
								<p
									v-if="deviceStatus(door, x).detail"
									class="text-app-text-2 [overflow-wrap:anywhere]"
								>
									{{ deviceStatus(door, x).detail }}
								</p>
								<p
									v-if="deviceStatus(door, x).todo"
									class="text-app-text-2 [overflow-wrap:anywhere]"
								>
									{{ deviceStatus(door, x).todo }}
								</p>
							</div>
							<div class="shrink-0">
								<DoorStatusPill
									:door="door"
									:device="x"
								/>
							</div>
						</li>
					</ul>
					<p class="text-[13px] text-app-text-2">
						{{ doorsFailoverNote() }}
					</p>
					<p
						v-if="door.entryIds.length > 1"
						class="text-[13px] text-app-text-2"
					>
						{{ doorsSharedAddressNote() }}
						<a
							:href="DOORS_FAILOVER_DOCS_URL"
							target="_blank"
							rel="noopener"
							class="font-medium text-app-link underline underline-offset-2"
						>{{ t('How failover works') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
					</p>
				</section>

				<DoorPath :door="door" />

				<p class="text-[13px] text-app-text-2">
					{{ doorsClaim(door.path) }}
					<a
						:href="`${DOORS_DOCS_URL}#what-this-doesnt-cover`"
						target="_blank"
						rel="noopener"
						class="font-medium text-app-link underline underline-offset-2"
					>{{ t('What this covers, and what it doesn’t') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
				</p>

				<dl class="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-app-border-subtle pt-4 text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]">
					<dt class="text-app-text-3">
						{{ t('Allowed sources') }}
					</dt>
					<dd class="min-w-0 text-app-text">
						<span class="break-words font-mono">{{ door.sources.map(sourceText).join(', ') || '—' }}</span>
						<span class="mt-0.5 block text-app-text-3">{{ door.entryIds.length > 1 ? t('If the config of an entry device has a list too, a machine must be in both.') : t('If {device}’s own config has a list too, a machine must be in both.', { device: door.entryName }) }}</span>
					</dd>
					<template v-if="directConnections">
						<dt class="text-app-text-3">
							{{ t('How the data goes') }}
						</dt>
						<dd class="text-app-text">
							{{ pathLabel(door.path) }}
							<span class="mt-0.5 block text-app-text-3">{{ pathHelp(door.path) }}</span>
						</dd>
					</template>
					<dt class="text-app-text-3">
						{{ t('Open now') }}
					</dt>
					<dd class="text-app-text">
						{{ tn('{n} connection', '{n} connections', door.openConnections, { n: formatCount(door.openConnections) }) }}<template v-if="door.path !== 'relay' && door.openConnections">
							· {{ t('{n} of them direct', { n: formatCount(door.openDirect) }) }}
						</template>
					</dd>
					<dt class="text-app-text-3">
						{{ t('Today') }} <span class="text-xs">(UTC)</span>
					</dt>
					<dd class="text-app-text">
						{{ todayText }}
						<NuxtLink
							v-if="tunnelActivity"
							:to="activityLink(door.entryIds.length > 1 ? '' : door.entryId, door.id)"
							class="ml-1 inline-block font-medium text-app-link underline underline-offset-2"
						>
							{{ t('Show activity') }}
						</NuxtLink>
					</dd>
				</dl>
			</div>
		</AppCard>

		<AppCard>
			<h2>
				<button
					type="button"
					:aria-expanded="setupOpen"
					:aria-controls="`${uid}-setup`"
					class="flex w-full items-center justify-between gap-3 rounded text-left text-[15px] font-semibold text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-app-accent"
					@click="setupOpen = !setupOpen"
				>
					{{ !manual.length || mixed ? t('On the devices') : group ? t('Set up all {n} devices', { n: door.devices.length }) : t('Set up both devices') }}
					<ChevronDown
						:class="['h-4 w-4 shrink-0 text-app-text-3 transition-transform', setupOpen ? 'rotate-180' : '']"
						aria-hidden="true"
					/>
				</button>
			</h2>
			<div
				v-if="setupOpen"
				:id="`${uid}-setup`"
				class="mt-3 flex flex-col gap-4"
			>
				<p
					v-if="edited && manual.length"
					role="status"
					class="rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
				>
					{{ mixed
						? t('You changed this tunnel. Replace its old lines in the config of {devices} with the lines below, and restart the Procy client there.', { devices: listNames(manual) })
						: group
							? t('You changed this tunnel. Replace its old lines in the config of every device with the lines below, and restart their Procy clients.')
							: t('You changed this tunnel. Replace its old lines in the config of both devices with the lines below, and restart both Procy clients.') }}
				</p>
				<p
					v-if="!manual.length"
					class="text-[13px] text-app-text-2"
				>
					{{ firewall
						? t('Procy sets this tunnel up on its devices. Only the Windows firewall needs a step, once.')
						: t('Procy sets this tunnel up on its devices. There is nothing to do on them.') }}
				</p>
				<p
					v-else
					class="text-[13px] text-app-text-2"
				>
					{{ mixed ? t('Procy sets this tunnel up on the other devices, but not on {devices}.', { devices: listNames(manual) }) : t('Procy can’t change these files.') }} {{ mixed ? '' : group
						? t('A device takes part only when it has the tunnel in its own config, with the keys of the devices at the other end.')
						: t('The tunnel works only when both devices have it in their own config, each with the key of the other device.') }}
					{{ t('If the file can’t be read after your change, the Procy client doesn’t start, so make sure you can reach the device without Procy.') }}
					<template v-if="door.status !== 'listening'">
						{{ t('The status above updates by itself.') }}
					</template>
				</p>
				<div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
					<DoorDeviceSetup
						v-for="x in door.devices"
						:key="`${x.role}-${x.clientId}`"
						:device="x"
						:door="door"
						:os="osKind(clientOf(x.clientId))"
						:version="clientOf(x.clientId)?.version ?? ''"
					/>
				</div>
			</div>
		</AppCard>
	</div>
</template>

<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import DoorDeviceSetup from '~/components/doors/DoorDeviceSetup.vue';
import DoorPath from '~/components/doors/DoorPath.vue';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import {
	deviceStatus, doorsClaim, DOORS_DOCS_URL, DOORS_FAILOVER_DOCS_URL, doorsFailoverNote, doorsSharedAddressNote, doorStatus, firewallCommand, isGroup, listNames, needsLines, osKind,
	sourceText, type Door, type DoorDevice,
} from '~/utils/doors';
import { doorIntoGated, leadsIntoGated } from '~/utils/accessRequests';
import type { Client } from '~/types';
import { activityLink } from '~/utils/tunnelActivity';
import { pathHelp, pathLabel } from '~/utils/direct';
import { formatBytes, formatCount } from '~/utils/usage';
import { t, tn } from '~/utils/i18n';

/**
 * `edited`: something that is also in the devices' configs was just changed here. `entry`, `exit`: the first two devices,
 * as far as they are known. `devices`: the devices of the organization, for a tunnel with more.
 */
const props = defineProps<{ door: Door; canChange: boolean; busy: boolean; edited: boolean; entry?: Client; exit?: Client; devices?: Client[] }>();
defineEmits<{ (e: 'toggle' | 'edit' | 'delete'): void }>();

const uid = useId();
const { tunnelActivity, directConnections } = useCapabilities();
const status = computed(() => doorStatus(props.door));
const group = computed(() => isGroup(props.door));

const clientOf = (id: string): Client | undefined =>
	props.devices?.find(d => d.id === id) ?? (id === props.entry?.id ? props.entry : id === props.exit?.id ? props.exit : undefined);

const roleLabel = (x: DoorDevice): string => {
	const n = props.door.devices.filter(d => d.role === x.role).indexOf(x) + 1;
	if (x.role === 'entry') return t('Entry device {n}', { n });
	return n === 1 ? t('Exit device {n}, tried first', { n }) : t('Exit device {n}', { n });
};

const todayText = computed(() => {
	const d = props.door.today;
	return tn('{n} connection, {denied} denied, {failed} failed, {bytes}', '{n} connections, {denied} denied, {failed} failed, {bytes}', d.connections, {
		n: formatCount(d.connections), denied: formatCount(d.denied), failed: formatCount(d.failed), bytes: formatBytes(d.bytes),
	});
});

// Access requests: an exit device, the first or a further one, needs approval, and the tunnel doesn't ask for it.
const access = useAccessRequests();
const exitGated = computed(() => access.enabled.value && leadsIntoGated(props.door.exitIds, access.devices.value));

/** The devices that need the tunnel in their own config. */
const manual = computed(() => props.door.devices.filter(needsLines).map(x => x.name));
const mixed = computed(() => manual.value.length > 0 && manual.value.length < props.door.devices.length);
/** Whether an entry device runs Windows, whose firewall has to let the machines in. */
const firewall = computed(() => !!firewallCommand(props.door) && props.door.devices.some(x => x.role === 'entry' && osKind(clientOf(x.clientId)) === 'windows'));

// Open while there is something to set up. It stays open when the tunnel starts to work, so that nothing jumps.
const setupOpen = ref(!manual.value.length ? false : props.door.status === 'listening' ? !!props.door.statusDetail || props.door.devices.some(x => !!x.statusDetail) : props.door.status !== 'disabled');
watch(() => props.edited, (edited) => {
	if (edited && (manual.value.length || firewall.value)) setupOpen.value = true;
}, { immediate: true });
// The devices, and with them their systems, may load after the tunnel.
watch(firewall, (needed) => {
	if (needed && !manual.value.length && props.door.enabled && !props.door.today.connections) setupOpen.value = true;
}, { immediate: true });
</script>

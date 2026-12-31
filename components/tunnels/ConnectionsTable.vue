<template>
	<!--
		Tunnel connections, newest first: a table from md up, cards on phones. A person's connection shows who opened it
		instead of a port, and whether it was encrypted to the device. Denied attempts get a red edge,
		allowed connections from unfamiliar addresses a warning row and badge. `operator` adds the organization and
		links servers and organizations to the operator console.
	-->
	<div>
		<div
			v-list-scroll="page"
			class="relative hidden overflow-x-auto md:block"
		>
			<table class="w-full border-collapse text-left">
				<caption
					v-if="caption"
					class="sr-only"
				>
					{{ caption }}
				</caption>
				<thead>
					<tr class="bg-app-surface-2">
						<th
							v-for="col in columns"
							:key="col"
							scope="col"
							class="whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4"
						>
							{{ col }}
						</th>
					</tr>
				</thead>
				<tbody>
					<tr
						v-for="c in rows"
						:key="`${c.org}/${c.id}`"
						:class="[
							'hover:bg-app-hover [&:last-child>td]:border-b-0',
							c.status === 'denied' ? 'shadow-[inset_3px_0_0_rgb(var(--app-danger))]' : '',
							unfamiliar(c) ? 'bg-app-warn-row' : '',
						]"
					>
						<td class="whitespace-nowrap border-b border-app-border-subtle py-3 pl-4 pr-3 align-top font-mono text-xs text-app-text-2">
							<time
								v-if="c.startedAt"
								:datetime="c.startedAt"
								:title="timeAgo(c.startedAt, now)"
							>{{ stamp(c.startedAt) }}</time>
							<span v-else>—</span>
						</td>
						<td
							v-if="operator && !hideOrg"
							class="border-b border-app-border-subtle px-3 py-3 align-top text-[13px]"
						>
							<NuxtLink
								v-if="c.org"
								:to="orgConsoleLink(c.org, 'tunnels')"
								class="block max-w-[160px] truncate rounded font-medium text-app-text hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
							>{{ c.orgName }}</NuxtLink>
							<span
								v-else
								class="text-app-text-3"
							>—</span>
						</td>
						<td class="border-b border-app-border-subtle px-3 py-3 align-top text-[13px]">
							<NuxtLink
								v-if="!operator && c.clientId"
								:to="`/dashboard/${encodeURIComponent(c.clientId)}`"
								class="block max-w-[180px] truncate rounded font-mono font-medium text-app-text hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
							>{{ c.clientName || c.clientId }}</NuxtLink>
							<template v-else>
								<span class="block max-w-[180px] truncate font-medium text-app-text">{{ c.clientName || c.clientId || '—' }}</span>
								<span
									v-if="c.clientName && c.clientId"
									class="block max-w-[180px] truncate font-mono text-xs text-app-text-3"
								>{{ c.clientId }}</span>
							</template>
						</td>
						<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 align-top text-[13px]">
							<DoorConnection
								v-if="c.protocol === 'door'"
								:connection="c"
								:name="doorNames?.[c.tunnelId]"
								:linked="!operator"
							/>
							<template v-else>
								<span class="font-mono text-app-text">{{ tunnelLabel(c) }}</span>
								<span class="block text-xs text-app-text-3">{{ protocolLabel(c.protocol, c.scheme) }}<template v-if="c.tunnelId"> · {{ t('tunnel {id}', { id: c.tunnelId }) }}</template></span>
								<span
									v-if="c.encryption"
									class="block text-xs text-app-text-3"
								>{{ encryptionLabel(c.encryption) }}<template v-if="c.direct"> · {{ t('Direct') }}</template></span>
							</template>
						</td>
						<td class="border-b border-app-border-subtle px-3 py-3 align-top text-[13px]">
							<span class="block whitespace-nowrap font-mono text-app-text">{{ connectionSource(c) }}</span>
							<UnfamiliarBadge
								v-if="unfamiliar(c)"
								class="mt-1"
							/>
						</td>
						<td
							v-if="!hideServer"
							class="border-b border-app-border-subtle px-3 py-3 align-top text-[13px]"
						>
							<NuxtLink
								v-if="operator && c.nodeId"
								:to="serverLink(c.nodeId)"
								class="block max-w-[180px] truncate rounded font-mono text-xs text-app-text-2 hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
							>{{ c.nodeId }}</NuxtLink>
							<span
								v-else
								class="block max-w-[180px] truncate font-mono text-xs text-app-text-2"
							>{{ c.direct ? t('Direct') : nodeLabel(c.nodeId) }}</span>
						</td>
						<td class="border-b border-app-border-subtle px-3 py-3 align-top">
							<ConnectionStatusPill
								:status="c.status"
								:attempts="c.attempts"
								:door="c.protocol === 'door'"
							/>
							<span
								v-if="c.reason"
								class="mt-1 block max-w-[220px] text-xs text-app-text-3"
							>{{ reasonLabel(c.reason, c.protocol) }}</span>
						</td>
						<td class="border-b border-app-border-subtle px-3 py-3 align-top">
							<ConnectionState
								v-if="c.status !== 'denied'"
								:state="c.state"
								v-bind="durationOf(c)"
							/>
							<span
								v-else
								class="text-[13px] text-app-text-4"
							>—</span>
						</td>
						<td class="whitespace-nowrap border-b border-app-border-subtle py-3 pl-3 pr-4 text-right align-top text-[13px] tabular-nums">
							<span
								v-if="c.bytesToDevice || c.bytesToUser"
								class="text-app-text-2"
								:title="directions(c)"
							>
								{{ formatBytes(c.bytesToUser + c.bytesToDevice) }}
								<span class="sr-only">({{ directions(c) }})</span>
							</span>
							<span
								v-else
								class="text-app-text-4"
							>–</span>
						</td>
					</tr>
				</tbody>
			</table>
		</div>

		<ul
			v-list-scroll="page"
			class="divide-y divide-app-border-subtle md:hidden"
		>
			<li
				v-for="c in rows"
				:key="`${c.org}/${c.id}`"
				:class="[
					'flex flex-col gap-1.5 px-4 py-3',
					c.status === 'denied' ? 'shadow-[inset_3px_0_0_rgb(var(--app-danger))]' : '',
					unfamiliar(c) ? 'bg-app-warn-row' : '',
				]"
			>
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0">
						<NuxtLink
							v-if="!operator && c.clientId"
							:to="`/dashboard/${encodeURIComponent(c.clientId)}`"
							class="block truncate font-mono text-sm font-medium text-app-text hover:text-app-link"
						>{{ c.clientName || c.clientId }}</NuxtLink>
						<span
							v-else
							class="block truncate text-sm font-medium text-app-text"
						>{{ c.clientName || c.clientId || '—' }}</span>
						<DoorConnection
							v-if="c.protocol === 'door'"
							class="mt-0.5 text-[13px]"
							:connection="c"
							:name="doorNames?.[c.tunnelId]"
							:linked="!operator"
						/>
						<template v-else>
							<p class="mt-0.5 font-mono text-xs text-app-text-3">
								{{ tunnelLabel(c) }} · {{ protocolLabel(c.protocol, c.scheme) }}
							</p>
							<p
								v-if="c.encryption"
								class="mt-0.5 text-xs text-app-text-3"
							>
								{{ encryptionLabel(c.encryption) }}<template v-if="c.direct">
									· {{ t('Direct') }}
								</template>
							</p>
						</template>
					</div>
					<ConnectionStatusPill
						:status="c.status"
						:attempts="c.attempts"
						:door="c.protocol === 'door'"
					/>
				</div>
				<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-app-text-3">
					<span class="font-mono text-app-text-2">{{ connectionSource(c) }}</span>
					<UnfamiliarBadge v-if="unfamiliar(c)" />
					<template v-if="operator && c.orgName && !hideOrg">
						· <NuxtLink
							:to="orgConsoleLink(c.org, 'tunnels')"
							class="hover:text-app-link hover:underline"
						>{{ c.orgName }}</NuxtLink>
					</template>
					<template v-if="!hideServer">
						· <span class="font-mono">{{ nodeLabel(c.nodeId) }}</span>
					</template>
				</p>
				<p class="flex flex-wrap items-center gap-x-2 text-xs text-app-text-3">
					<span class="font-mono">{{ c.startedAt ? stamp(c.startedAt) : '—' }}</span>
					<template v-if="c.status !== 'denied' && c.state">
						· <span>{{ stateLine(c, c.state) }}</span>
					</template>
					<template v-if="c.bytesToDevice || c.bytesToUser">
						· <span>{{ formatBytes(c.bytesToUser + c.bytesToDevice) }}</span>
					</template>
				</p>
				<p
					v-if="c.reason"
					class="text-xs text-app-text-3"
				>
					{{ reasonLabel(c.reason, c.protocol) }}
				</p>
			</li>
		</ul>
	</div>
</template>

<script setup lang="ts">
import { useDateFormat } from '@vueuse/core';
import DoorConnection from '~/components/doors/DoorConnection.vue';
import ConnectionState from '~/components/tunnels/ConnectionState.vue';
import ConnectionStatusPill from '~/components/tunnels/ConnectionStatusPill.vue';
import UnfamiliarBadge from '~/components/tunnels/UnfamiliarBadge.vue';
import { orgConsoleLink, timeAgo } from '~/utils/operatorConsole';
import { serverLink } from '~/utils/servers';
import {
	CONNECTION_STATE_LABELS, connectionDuration, encryptionLabel, nodeLabel, protocolLabel, reasonLabel, connectionSource, tunnelLabel, type ConnectionState as ConnectionStateCode, type TunnelConnection,
} from '~/utils/tunnelActivity';
import { formatBytes } from '~/utils/usage';
import { t } from '~/utils/i18n';

const props = withDefaults(defineProps<{
	rows: TunnelConnection[];
	/** The operator console: organization column, links to servers and organizations. */
	operator?: boolean;
	hideOrg?: boolean;
	hideServer?: boolean;
	caption?: string;
	/** Names of tunnels between devices, by ID. */
	doorNames?: Record<string, string>;
	/** The page shown, for a paged list: another page starts at the top. */
	page?: number;
	/** The clock for live durations (ticks in the parent). */
	now?: Date;
}>(), {
	operator: false,
	hideOrg: false,
	hideServer: false,
	caption: undefined,
	doorNames: undefined,
	page: undefined,
	now: () => new Date(),
});

const columns = computed(() => [
	t('Time'),
	...(props.operator && !props.hideOrg ? [t('Organization')] : []),
	t('Device'),
	t('Tunnel'),
	t('Source'),
	...(props.hideServer ? [] : [t('Server')]),
	t('Status'),
	t('State'),
	t('Transfer'),
]);

const stamp = (iso: string) => useDateFormat(iso, 'YYYY-MM-DD HH:mm:ss').value;
const unfamiliar = (c: TunnelConnection) => c.sourceFamiliar === false && c.status !== 'denied';
const directions = (c: TunnelConnection) => (c.protocol === 'door'
	? t('{toTarget} to the target, {back} back', { toTarget: formatBytes(c.bytesToDevice), back: formatBytes(c.bytesToUser) })
	: t('{toUser} to the user, {toDevice} to the device', { toUser: formatBytes(c.bytesToUser), toDevice: formatBytes(c.bytesToDevice) }));
const durationOf = (c: TunnelConnection) => {
	const d = connectionDuration(c, props.now);
	return { duration: d.label, live: d.live };
};
/** The state, with how long it lasted. */
const stateLine = (c: TunnelConnection, state: ConnectionStateCode) => {
	const label = CONNECTION_STATE_LABELS[state];
	const { duration, live } = durationOf(c);
	if (duration === '—') return label;
	return live ? t('{state} for {duration}', { state: label, duration }) : `${label} ${duration}`;
};
</script>

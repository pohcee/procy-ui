<template>
	<!--
		All kinds of tunnels in one list: where each starts, where it leads, who may connect, and how it is doing.
		A table where there is room for it, cards elsewhere. With `device`, the list is that device's own.
	-->
	<div class="flex min-w-0 flex-col gap-4">
		<LoadFailures
			:parts="[devicePart, betweenPart, webPart]"
			@retry="$emit('retry')"
		/>
		<p
			v-if="intoGated.length"
			class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-4 text-sm text-app-warn"
			role="status"
		>
			{{ doorWarning(intoGated) }}
		</p>
		<section
			:aria-label="t('Tunnels')"
			class="@container overflow-hidden rounded-xl border border-app-border bg-app-surface"
		>
			<div class="flex min-h-[60px] flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-app-border px-4 py-3">
				<h2 class="text-[15px] font-semibold text-app-text">
					<SectionToggle id="tunnels">
						{{ t('Tunnels') }}
						<span
							v-if="!waiting || rows.length"
							class="font-medium text-app-text-3"
						>· {{ rows.length }}</span>
					</SectionToggle>
				</h2>
				<div class="flex max-w-full flex-wrap items-center gap-2.5">
					<OpSegmented
						v-if="filterShown"
						:model-value="filter"
						size="sm"
						:label="t('Kind of tunnel')"
						:options="filters"
						@update:model-value="$emit('update:filter', $event)"
					/>
					<slot name="actions" />
				</div>
			</div>

			<OpEmpty
				v-if="!rows.length && waiting"
				loading
				:title="t('Loading tunnels…')"
			/>
			<OpEmpty
				v-else-if="!rows.length && allForbidden"
				:icon="Lock"
				:title="t('You can’t see tunnels')"
				:description="t('They need the tunnels permission. Ask an administrator to add you to a user group that has it.')"
			/>
			<OpEmpty
				v-else-if="!rows.length && allFailed"
				:icon="ArrowLeftRight"
				:title="t('The tunnels couldn’t be loaded')"
			/>
			<OpEmpty
				v-else-if="!rows.length"
				:icon="ArrowLeftRight"
				:title="empty.title"
				:description="empty.description"
			>
				<AppButton
					v-if="canCreate"
					@click="$emit('new')"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('New tunnel') }}
				</AppButton>
				<a
					v-if="current === 'between' || current === 'web'"
					:href="current === 'web' ? DIRECT_DOCS_URL : DOORS_DOCS_URL"
					target="_blank"
					rel="noopener"
					class="inline-flex h-11 items-center rounded-[10px] border border-app-border-strong bg-app-surface px-4 text-sm font-medium text-app-text hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				>{{ t('Read the guide') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
			</OpEmpty>
			<template v-else>
				<!-- Table -->
				<div
					v-list-scroll
					class="hidden @[900px]:block"
				>
					<table class="w-full table-fixed border-collapse text-left">
						<caption class="sr-only">
							{{ t('Tunnels, by the device they lead to') }}
						</caption>
						<thead>
							<tr class="bg-app-surface-2">
								<th
									v-for="col in columns"
									:key="col.label"
									scope="col"
									:class="['border-b border-app-border px-3 py-2.5 align-bottom text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4', col.width]"
								>
									<span :class="col.hidden ? 'sr-only' : ''">{{ col.label }}</span>
								</th>
							</tr>
						</thead>
						<tbody>
							<tr
								v-for="row in rows"
								:key="row.key"
								:class="rowClass(row)"
							>
								<td :class="[tdClass, 'pl-4']">
									<TunnelKindCell
										:row="row"
										:device-id="device?.id"
									/>
								</td>
								<td :class="tdClass">
									<TunnelEnd v-bind="fromOf(row)" />
								</td>
								<td :class="tdClass">
									<TunnelEnd v-bind="toOf(row)" />
								</td>
								<td :class="tdClass">
									<TunnelWho :row="row" />
								</td>
								<td :class="tdClass">
									<TunnelState :row="row" />
								</td>
								<td :class="[tdClass, 'whitespace-nowrap pr-4 text-right']">
									<div class="inline-flex items-center gap-1">
										<template v-if="row.kind === 'device'">
											<TunnelActions
												compact
												:tunnel="row.tunnel"
												@connect="$emit('connect', row.tunnel)"
												@close="$emit('close', row.tunnel)"
											/>
										</template>
										<AppButton
											v-else
											size="sm"
											variant="secondary"
											:to="row.kind === 'web' ? webLink(row.web.clientId) : betweenLink(row.door.id)"
											:aria-label="t('Details of {name}', { name: row.kind === 'web' ? row.web.tunnel.name : row.door.name })"
										>
											{{ t('Details') }}
										</AppButton>
									</div>
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<!-- Cards -->
				<ul
					v-list-scroll
					class="divide-y divide-app-border-subtle @[900px]:hidden"
				>
					<li
						v-for="row in rows"
						:key="row.key"
						:class="['flex flex-col gap-3 px-4 py-4', rowClass(row)]"
					>
						<TunnelKindCell
							:row="row"
							:device-id="device?.id"
						/>
						<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px] [&>dt]:text-app-text-3">
							<dt>{{ t('From') }}</dt>
							<dd><TunnelEnd v-bind="fromOf(row)" /></dd>
							<dt>{{ t('To') }}</dt>
							<dd><TunnelEnd v-bind="toOf(row)" /></dd>
							<dt>{{ t('Allowed') }}</dt>
							<dd class="min-w-0">
								<TunnelWho :row="row" />
							</dd>
							<dt>{{ t('Status') }}</dt>
							<dd class="min-w-0">
								<TunnelState :row="row" />
							</dd>
						</dl>
						<div class="flex flex-wrap gap-2">
							<TunnelActions
								v-if="row.kind === 'device'"
								:tunnel="row.tunnel"
								@connect="$emit('connect', row.tunnel)"
								@close="$emit('close', row.tunnel)"
							/>
							<AppButton
								v-else
								size="sm"
								variant="secondary"
								:to="row.kind === 'web' ? webLink(row.web.clientId) : betweenLink(row.door.id)"
								:aria-label="t('Details of {name}', { name: row.kind === 'web' ? row.web.tunnel.name : row.door.name })"
							>
								{{ t('Details') }}
							</AppButton>
						</div>
					</li>
				</ul>
			</template>
			<p
				v-if="rows.length && waiting"
				role="status"
				class="border-t border-app-border px-4 py-3 text-[13px] text-app-text-3"
			>
				{{ parts.find(p => p.state === 'loading') === devicePart ? t('Loading the tunnels to a device…') : t('Loading more tunnels…') }}
			</p>
		</section>
		<p
			v-if="(current === 'all' || current === 'between') && betweenPart.items.length && profileReady && !isAdmin"
			class="text-[13px] text-app-text-3"
		>
			{{ t('You see a tunnel between devices only if you can access both. Only administrators can change them.') }}
		</p>
	</div>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { ArrowLeftRight, Lock, Plus } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import LoadFailures from '~/components/tunnels/LoadFailures.vue';
import TunnelActions, { type TunnelRow } from '~/components/tunnels/TunnelActions.vue';
import TunnelEnd from '~/components/tunnels/TunnelEnd.vue';
import TunnelKindCell from '~/components/tunnels/TunnelKindCell.vue';
import TunnelState from '~/components/tunnels/TunnelState.vue';
import TunnelWho from '~/components/tunnels/TunnelWho.vue';
import type { Tunnel } from '~/types';
import { DIRECT_DOCS_URL, type DirectOutlook, type Path, type WebTunnel } from '~/utils/direct';
import { DOORS_DOCS_URL, withOthers, type Door } from '~/utils/doors';
import { doorWarning, leadsIntoGated } from '~/utils/accessRequests';
import { t } from '~/utils/i18n';
import { betweenLink, filterFor, mergeTunnels, partOffered, tunnelFilters, type TunnelFilter, type TunnelListRow, type TunnelPart, webLink } from '~/utils/tunnelList';

const props = defineProps<{
	/** The state of each kind; the rows of the tunnels to a device come ready to show in `tunnels`. */
	devicePart: TunnelPart<Tunnel>;
	betweenPart: TunnelPart<Door>;
	webPart: TunnelPart<WebTunnel>;
	tunnels: TunnelRow[];
	filter: TunnelFilter;
	canCreate?: boolean;
	/** A tunnel to a device whose "how to connect" is shown. */
	selected?: { id: string; client_id: string } | null;
	device?: { id: string; name: string };
	/** The Drives choice of the Tunnels page: mapped drives, cloud drives and copies. */
	drivesOffered?: boolean;
	/** What to expect of direct connections, by device; only those that use them. */
	direct?: Record<string, DirectOutlook>;
}>();
defineEmits<{
	(e: 'update:filter', value: TunnelFilter): void;
	(e: 'connect' | 'close', tunnel: TunnelRow): void;
	(e: 'new' | 'retry'): void;
}>();

const { isAdmin, profileReady } = useIsAdmin();

const columns = computed(() => [
	{ label: t('Tunnel'), width: 'w-[16%]' },
	{ label: t('From'), width: 'w-[16%]' },
	{ label: t('To'), width: 'w-[16%]' },
	{ label: t('Who may connect'), width: 'w-[15%]' },
	{ label: t('Status'), width: '' },
	{ label: t('Actions'), width: 'w-[204px]', hidden: true },
]);
const tdClass = 'border-b border-app-border-subtle px-3 py-3.5 align-top text-[13px]';

// Where one kind isn't there, there is nothing to choose.
const filters = computed(() => tunnelFilters({ device: partOffered(props.devicePart), between: partOffered(props.betweenPart), web: partOffered(props.webPart), drives: props.drivesOffered === true }));
const filterShown = computed(() => filters.value.length > 0);
const current = computed(() => filterFor(props.filter, props.devicePart, props.betweenPart, props.webPart));
const rows = computed(() => mergeTunnels(props.tunnels, props.betweenPart.items, current.value, props.webPart.items));

const parts = computed(() => [
	...(['all', 'device'].includes(current.value) ? [props.devicePart] : []),
	...(['all', 'between'].includes(current.value) ? [props.betweenPart] : []),
	...(['all', 'web'].includes(current.value) ? [props.webPart] : []),
]);
const waiting = computed(() => parts.value.some(p => p.state === 'loading'));
const allForbidden = computed(() => parts.value.every(p => p.state === 'forbidden' || p.state === 'absent'));
const allFailed = computed(() => parts.value.some(p => p.state === 'failed') && !parts.value.some(p => p.state === 'ready'));

const empty = computed(() => {
	const device = props.device?.name;
	if (current.value === 'between') {
		const text = t('A tunnel between devices starts at an address on one device and leads to a service near another. Use it when a machine can’t run Procy itself, such as a warehouse terminal that talks to a server at another site.');
		return {
			title: device ? t('No tunnels between devices on {device}', { device }) : t('No tunnels between devices'),
			description: isAdmin.value ? text : t('{text} An administrator can create one.', { text }),
		};
	}
	if (current.value === 'web') {
		return {
			title: device ? t('No tunnel from web pages on {device}', { device }) : t('No tunnels from web pages'),
			description: t('Pages of your organization’s web application can exchange data with a program on a device directly from the browser, not through the Procy server.'),
		};
	}
	if (current.value === 'device') {
		return {
			title: device ? t('No open tunnels to {device}', { device }) : t('No open tunnels to a device'),
			description: t('Open one to reach SSH, remote desktop, VNC or a web page on a device from anywhere.'),
		};
	}
	return {
		title: device ? t('No tunnels on {device}', { device }) : t('No tunnels'),
		description: partOffered(props.betweenPart)
			? t('A tunnel lets you reach a port on a device from anywhere, or lets a machine on one network reach a service on another.')
			: t('Open one to reach SSH, remote desktop, VNC or a web page on a device from anywhere.'),
	};
});

// Access requests: tunnels between devices into a device that needs approval keep working, without a request.
const access = useAccessRequests();
const gated = (door: Door) => access.enabled.value && leadsIntoGated(door.exitIds, access.devices.value);
const intoGated = computed(() => (current.value === 'all' || current.value === 'between' ? props.betweenPart.items : [])
	.filter(gated)
	.map(d => ({ id: d.id, name: d.name, exit_client_id: d.exitIds.find(id => leadsIntoGated(id, access.devices.value)) ?? d.exitId })));

type Row = TunnelListRow<TunnelRow>;
const rowClass = (row: Row) => {
	if (row.kind === 'between') return gated(row.door) ? 'bg-app-warn-row' : '';
	if (row.kind === 'web') return '';
	return [
		row.tunnel.openToAll ? 'bg-app-warn-row' : '',
		props.selected?.id === row.tunnel.id && props.selected.client_id === row.tunnel.client_id ? 'shadow-[inset_3px_0_0_rgb(var(--app-accent))]' : '',
	];
};
const waysOf = (path: Path): string => ({ relay: t('through Procy'), direct_first: t('directly when possible'), direct: t('directly') })[path];
/** A device's place, with what to expect of its direct connections where the tunnel goes directly. */
const directOf = (id: string, path: Path) => (path === 'relay' ? undefined : props.direct?.[id]);
const fromOf = (row: Row) => (row.kind === 'device'
	? { place: t('Procy server'), address: t('Port {port}', { port: String(row.tunnel.lport) }) }
	: row.kind === 'web' ? { place: t('Web pages'), address: waysOf(row.web.tunnel.path), words: true } : { place: withOthers(row.door.entryName, row.door.entryIds), deviceId: row.door.entryId, address: row.door.listen, direct: directOf(row.door.entryId, row.door.path) });
const toOf = (row: Row) => (row.kind === 'device'
	? { place: row.tunnel.client_name, deviceId: row.tunnel.client_id, address: row.tunnel.destination.includes(':') ? row.tunnel.destination : t('Port {port}', { port: row.tunnel.destination }) }
	: row.kind === 'web' ? { place: row.web.clientName, deviceId: row.web.clientId, address: row.web.tunnel.target, direct: directOf(row.web.clientId, row.web.tunnel.path) } : { place: withOthers(row.door.exitName, row.door.exitIds), deviceId: row.door.exitId, address: row.door.target, direct: directOf(row.door.exitId, row.door.path) });
</script>

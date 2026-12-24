<template>
	<div class="flex flex-col gap-5">
		<!-- Phone: compact usage bars (PhoneDevice mockup) -->
		<section
			v-if="hasMetrics || rootDisk"
			:aria-label="t('Resource usage')"
			class="flex flex-col gap-3 rounded-xl border border-app-border bg-app-surface p-3.5 md:hidden"
		>
			<div
				v-for="bar in phoneBars"
				:key="bar.label"
			>
				<div class="flex justify-between text-[13px]">
					<span class="font-medium text-app-text-3">{{ bar.label }}</span>
					<span class="font-semibold text-app-text">{{ bar.value }}% <span
						v-if="bar.detail"
						class="font-normal text-app-text-3"
					>· {{ bar.detail }}</span></span>
				</div>
				<div
					role="meter"
					:aria-label="bar.label"
					aria-valuemin="0"
					aria-valuemax="100"
					:aria-valuenow="bar.value"
					class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-app-chip"
				>
					<div
						class="h-1.5 bg-app-accent"
						:style="{ width: `${bar.value}%` }"
					/>
				</div>
			</div>
		</section>

		<!-- Phone: updates row -->
		<button
			v-if="updates.tone === 'security' || updates.tone === 'pending'"
			type="button"
			:class="['flex items-center gap-3 rounded-xl border border-app-border px-3.5 py-3 text-left text-app-text md:hidden', updates.tone === 'security' ? 'bg-app-warn-row' : 'bg-app-surface']"
			@click="scrollToUpdates"
		>
			<ShieldAlert
				class="h-5 w-5 text-app-warn"
				aria-hidden="true"
			/>
			<span class="flex-1 text-sm"><strong class="font-semibold">{{ tn('{n} update', '{n} updates', updates.pending) }}</strong>
				<span
					v-if="updates.security"
					class="font-semibold text-app-warn"
				> · {{ tn('{n} security', '{n} security', updates.security) }}</span></span>
			<ChevronRight
				class="h-4 w-4 text-app-text-3"
				aria-hidden="true"
			/>
		</button>

		<!-- Phone: section list -->
		<nav
			:aria-label="t('Device sections')"
			class="overflow-hidden rounded-xl border border-app-border bg-app-surface md:hidden"
		>
			<button
				v-for="(section, i) in sections"
				:key="section.id"
				type="button"
				:class="['flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px] text-app-text hover:bg-app-hover', i > 0 ? 'border-t border-app-border-subtle' : '']"
				@click="emit('select-tab', section.id)"
			>
				{{ section.label }}
				<span class="ml-auto text-app-text-3">
					<ChevronRight
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</span>
			</button>
		</nav>

		<!-- Desktop/tablet metric tiles -->
		<div class="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-4">
			<section
				aria-label="CPU"
				class="rounded-xl border border-app-border bg-app-surface p-[18px]"
			>
				<div class="flex items-baseline justify-between gap-2">
					<h2 class="text-[13px] font-semibold text-app-text-3">
						CPU
					</h2>
					<span class="truncate text-xs text-app-text-3">{{ device?.num_cpus ? tn('{n} cores', '{n} cores', device.num_cpus) : '' }}{{ hasMetrics ? ` · ${t('last {span}', { span: metricsSpan })}` : '' }}</span>
				</div>
				<div class="mt-2 text-[28px] font-bold tracking-tight text-app-text">
					{{ hasMetrics ? `${latest.cpu}%` : '—' }}
				</div>
				<svg
					v-if="sparkPath"
					viewBox="0 0 240 48"
					width="100%"
					height="48"
					preserveAspectRatio="none"
					role="img"
					:aria-label="t('CPU usage over the last {span}, between {min} and {max} percent, currently {current} percent', { span: metricsSpan, min: cpuMin, max: cpuMax, current: latest.cpu })"
					class="mt-2 block"
				>
					<path
						:d="sparkPath"
						fill="none"
						class="stroke-app-accent"
						stroke-width="2"
						stroke-linejoin="round"
						vector-effect="non-scaling-stroke"
					/>
				</svg>
				<p
					v-else
					class="mt-6 text-xs text-app-text-3"
				>
					{{ t('No monitoring data yet.') }}
				</p>
			</section>

			<section
				:aria-label="t('Memory')"
				class="rounded-xl border border-app-border bg-app-surface p-[18px]"
			>
				<div class="flex items-baseline justify-between gap-2">
					<h2 class="text-[13px] font-semibold text-app-text-3">
						{{ t('Memory') }}
					</h2>
					<span
						v-if="device?.mem_total"
						class="truncate text-xs text-app-text-3"
					>{{ hasMetrics ? t('{used} of {total}', { used: bytesToSize(device.mem_total * latest.mem / 100), total: bytesToSize(device.mem_total) }) : bytesToSize(device.mem_total) }}</span>
				</div>
				<div class="mt-2 text-[28px] font-bold tracking-tight text-app-text">
					{{ hasMetrics ? `${latest.mem}%` : '—' }}
				</div>
				<UsageMeter
					v-if="hasMetrics"
					:label="t('Memory used')"
					:value="latest.mem"
					class="mt-[26px]"
				/>
			</section>

			<section
				:aria-label="t('Disk')"
				class="rounded-xl border border-app-border bg-app-surface p-[18px]"
			>
				<div class="flex items-baseline justify-between gap-2">
					<h2 class="text-[13px] font-semibold text-app-text-3">
						{{ t('Disk') }}
					</h2>
					<span
						v-if="rootDisk"
						class="truncate text-xs text-app-text-3"
					><span class="font-mono">{{ rootDisk.mount }}</span> · {{ t('{used} of {total}', { used: bytesToSize(rootDisk.total - rootDisk.free), total: bytesToSize(rootDisk.total) }) }}</span>
				</div>
				<div class="mt-2 text-[28px] font-bold tracking-tight text-app-text">
					{{ rootDisk ? `${Math.round(rootDisk.usedPercent)}%` : '—' }}
				</div>
				<UsageMeter
					v-if="rootDisk"
					:label="t('{mount} used', { mount: rootDisk.mount })"
					:value="Math.round(rootDisk.usedPercent)"
					class="mt-[26px]"
				/>
				<div
					v-if="otherDisk"
					class="mt-2 truncate text-xs text-app-text-3"
				>
					<span class="font-mono">{{ otherDisk.mount }}</span> {{ t('{used} of {total}', { used: bytesToSize(otherDisk.total - otherDisk.free), total: bytesToSize(otherDisk.total) }) }} · {{ Math.round(otherDisk.usedPercent) }}%
				</div>
			</section>

			<section
				:aria-label="t('IO usage')"
				class="rounded-xl border border-app-border bg-app-surface p-[18px]"
			>
				<div class="flex items-baseline justify-between gap-2">
					<h2 class="text-[13px] font-semibold text-app-text-3">
						{{ t('IO usage') }}
					</h2>
					<span
						v-if="lastSample"
						class="truncate text-xs text-app-text-3"
					>{{ relativeTime(lastSample) }}</span>
				</div>
				<div class="mt-2 text-[28px] font-bold tracking-tight text-app-text">
					{{ hasMetrics ? `${latest.io}%` : '—' }}
				</div>
				<UsageMeter
					v-if="hasMetrics"
					:label="t('IO usage')"
					:value="latest.io"
					class="mt-[26px]"
				/>
				<button
					type="button"
					class="mt-2 text-xs font-medium text-app-link hover:underline"
					@click="emit('select-tab', 'monitoring')"
				>
					{{ t('View monitoring') }}
				</button>
			</section>
		</div>

		<!-- System + network -->
		<div class="grid gap-4 lg:grid-cols-2">
			<AppCard :title="t('System')">
				<dl class="kv">
					<dt>{{ t('Hostname') }}</dt>
					<dd class="font-mono">
						{{ device?.hostname || '—' }}
					</dd>
					<dt>{{ t('Operating system') }}</dt>
					<dd>{{ device?.os_full_name || '—' }}<span v-if="device?.os_version && !device?.os_full_name?.includes(device.os_version)"> {{ device.os_version }}</span></dd>
					<dt>{{ t('Kernel') }}</dt>
					<dd class="font-mono">
						{{ device?.os_kernel || '—' }}<span v-if="device?.os_arch"> · {{ device.os_arch }}</span>
					</dd>
					<template v-if="device?.cpu_model_name || device?.num_cpus">
						<dt>CPU</dt>
						<dd>{{ device?.cpu_model_name }}<span v-if="device?.num_cpus"> · {{ device.num_cpus }} vCPU</span></dd>
					</template>
					<template v-if="device?.mem_total">
						<dt>{{ t('Memory') }}</dt>
						<dd>{{ bytesToSize(device.mem_total) }}</dd>
					</template>
					<template v-if="virtualization">
						<dt>{{ t('Virtualization') }}</dt>
						<dd>{{ virtualization }}</dd>
					</template>
					<template v-if="device?.timezone">
						<dt>{{ t('Timezone') }}</dt>
						<dd>{{ device.timezone }}</dd>
					</template>
					<dt>{{ t('rport client') }}</dt>
					<dd class="font-mono">
						{{ device?.version || '—' }}
					</dd>
					<template v-if="device?.last_heartbeat_at">
						<dt>{{ t('Last heartbeat') }}</dt>
						<dd>{{ formatedDate(String(device.last_heartbeat_at)) }}</dd>
					</template>
					<template v-else-if="device?.disconnected_at">
						<dt>{{ t('Disconnected since') }}</dt>
						<dd>{{ formatedDate(String(device.disconnected_at)) }}</dd>
					</template>
					<template v-if="device?.client_auth_id">
						<dt>{{ t('Auth ID') }}</dt>
						<dd class="font-mono">
							<NuxtLink
								:to="`/device-credentials#${device.client_auth_id}`"
								class="text-app-link hover:underline"
							>
								{{ device.client_auth_id }}
							</NuxtLink>
						</dd>
					</template>
					<dt>{{ t('Client ID') }}</dt>
					<dd class="font-mono text-xs">
						{{ device?.id }}
					</dd>
				</dl>
			</AppCard>

			<AppCard :title="t('Network')">
				<div class="flex flex-col">
					<div
						v-if="device?.connected_host"
						class="flex justify-between gap-3 border-b border-app-border-subtle py-2.5"
					>
						<span class="flex-none text-[13px] text-app-text-3">{{ t('Connected via') }}</span>
						<span class="min-w-0 truncate text-right font-mono text-[13px] text-app-text">{{ device.connected_host }}</span>
					</div>
					<div
						v-if="device?.address"
						class="flex justify-between gap-3 border-b border-app-border-subtle py-2.5"
					>
						<span class="flex-none text-[13px] text-app-text-3">{{ t('Connected from') }}</span>
						<span class="min-w-0 truncate text-right font-mono text-[13px] text-app-text">{{ device.address }}</span>
					</div>
					<div
						v-for="(ip, i) in visibleIps"
						:key="ip.value"
						:class="['flex justify-between gap-3 py-2.5', i < visibleIps.length - 1 || hiddenIpCount ? 'border-b border-app-border-subtle' : '']"
					>
						<span class="flex-none text-[13px] text-app-text-3">{{ ip.label }}</span>
						<span class="min-w-0 truncate text-right font-mono text-[13px] text-app-text">{{ ip.value }}</span>
					</div>
					<button
						v-if="hiddenIpCount || showAllIps"
						type="button"
						class="self-start py-2 text-[13px] font-medium text-app-link hover:underline"
						:aria-expanded="showAllIps"
						@click="showAllIps = !showAllIps"
					>
						{{ showAllIps ? t('Show fewer addresses') : tn('Show {n} more address', 'Show {n} more addresses', hiddenIpCount) }}
					</button>
					<p
						v-if="!allIps.length && !device?.address"
						class="text-[13px] text-app-text-3"
					>
						{{ t('No IP addresses reported.') }}
					</p>
				</div>

				<DeviceConnections
					v-if="device"
					:device="device"
				/>

				<h3 class="mb-2.5 mt-[18px] text-[13px] font-semibold text-app-text-3">
					{{ t('Tags & labels') }}
				</h3>
				<div class="flex flex-wrap gap-1.5">
					<span
						v-for="tag in device?.tags ?? []"
						:key="`t-${tag}`"
						class="inline-flex max-w-full items-center gap-1 rounded-md border border-app-border-strong bg-app-surface px-2 py-[3px] text-xs font-medium text-app-text-2"
						:title="tagUse[tag]?.length ? t('Puts this device in {groups}', { groups: tagUse[tag]!.join(', ') }) : undefined"
					>
						<Tag
							class="h-3 w-3 flex-none text-app-text-3"
							aria-hidden="true"
						/><span class="min-w-0 truncate">{{ tag }}</span>
					</span>
					<span
						v-for="[key, value] in labels"
						:key="`l-${key}`"
						class="max-w-full truncate rounded-md border border-app-border-strong bg-app-surface px-2 py-[3px] font-mono text-xs font-medium text-app-text-2"
					>{{ key }}={{ value }}</span>
					<button
						v-if="!needsRequest"
						type="button"
						class="h-7 rounded-md border border-dashed border-app-border-strong px-2 text-xs text-app-text-2 hover:bg-app-hover disabled:cursor-not-allowed disabled:opacity-50"
						:disabled="!tagEdit.can"
						:title="tagEdit.reason || undefined"
						@click="emit('edit-tags', [])"
					>
						{{ t('+ Edit tags & labels') }}
					</button>
				</div>
				<p
					v-if="tagEdit.reason && !needsRequest"
					class="mt-2 text-xs text-app-text-3"
				>
					{{ tagEdit.reason }}
				</p>
			</AppCard>
		</div>

		<!-- Who can reach the device, and its device groups -->
		<div
			v-if="device?.id"
			class="grid gap-4 lg:grid-cols-2"
		>
			<DeviceAccessCard :device="device" />
			<DeviceGroupsCard
				:device="device"
				@add-tags="emit('edit-tags', $event)"
			/>
		</div>

		<!-- Updates + activity -->
		<div class="grid gap-4 lg:grid-cols-2">
			<section
				ref="updatesEl"
				class="rounded-xl border border-app-border bg-app-surface p-5"
			>
				<div class="mb-3.5 flex items-center justify-between gap-3">
					<div class="min-w-0">
						<h2 class="text-[15px] font-semibold text-app-text">
							{{ t('Updates') }}
						</h2>
						<p
							v-if="device?.updates_status"
							class="mt-1 text-[13px] text-app-text-3"
						>
							{{ tn('{n} pending', '{n} pending', updates.pending) }}
							<template v-if="updates.security">
								· <span class="font-semibold text-app-warn">{{ tn('{n} security', '{n} security', updates.security) }}</span>
							</template>
							<template v-if="device.updates_status.reboot_pending">
								· <span class="font-semibold text-app-warn">{{ t('reboot pending') }}</span>
							</template>
							· {{ t('checked {time}', { time: relativeTime(device.updates_status.refreshed) }) }}
						</p>
					</div>
					<AppButton
						v-if="device?.updates_status && isClientOnline(device)"
						variant="secondary"
						size="sm"
						:disabled="isRefreshing"
						:title="t('Ask the device to check for updates again')"
						@click="refreshUpdates"
					>
						<RefreshCw
							:class="['h-3.5 w-3.5', isRefreshing ? 'animate-spin' : '']"
							aria-hidden="true"
						/>
						{{ isRefreshing ? t('Refreshing…') : t('Refresh') }}
					</AppButton>
				</div>
				<template v-if="device?.updates_status">
					<div
						v-if="summaries.length"
						class="flex flex-col"
					>
						<div
							v-for="(update, i) in visibleSummaries"
							:key="i"
							class="flex justify-between gap-3 border-t border-app-border-subtle py-2.5 text-[13px]"
						>
							<span class="min-w-0 truncate font-mono text-app-text">{{ update.title }}</span>
							<span
								v-if="update.is_security_update"
								class="h-fit flex-none rounded px-1.5 py-0.5 text-[11px] font-bold text-app-warn bg-app-warn-bg"
							>{{ t('SECURITY') }}</span>
						</div>
						<button
							v-if="summaries.length > 5"
							type="button"
							class="self-start pt-2 text-[13px] font-medium text-app-link hover:underline"
							:aria-expanded="showAllUpdates"
							@click="showAllUpdates = !showAllUpdates"
						>
							{{ showAllUpdates ? t('Show fewer') : t('Show all {n} updates', { n: summaries.length }) }}
						</button>
					</div>
					<p
						v-else
						class="border-t border-app-border-subtle pt-3 text-[13px] text-app-text-3"
					>
						{{ t('Everything is up to date.') }}
					</p>
				</template>
				<p
					v-else
					class="rounded-lg bg-app-warn-bg px-4 py-3 text-[13px] text-app-warn"
				>
					{{ t('The client version does not support update supervision, or update supervision is disabled.') }}
				</p>
			</section>

			<section class="rounded-xl border border-app-border bg-app-surface p-5">
				<div class="mb-3.5 flex items-center justify-between gap-3">
					<h2 class="text-[15px] font-semibold text-app-text">
						{{ t('Recent activity') }}
					</h2>
					<button
						type="button"
						class="text-[13px] font-medium text-app-link hover:underline"
						@click="emit('select-tab', 'audit')"
					>
						{{ t('View audit log') }}
					</button>
				</div>
				<ol
					v-if="activity.length"
					class="flex flex-col"
				>
					<li
						v-for="(entry, i) in activity"
						:key="i"
						class="flex gap-3 border-t border-app-border-subtle py-2.5"
					>
						<span
							aria-hidden="true"
							:class="['mt-[5px] h-2 w-2 flex-none rounded-full', entry.action === 'delete' ? 'border-2 border-app-danger' : entry.action === 'create' ? 'bg-app-accent' : 'bg-[#22C55E]']"
						/>
						<div class="min-w-0 flex-1">
							<div class="truncate text-[13px] text-app-text">
								<strong class="font-semibold">{{ entry.username || t('system') }}</strong>
								{{ entry.action }}
								<code class="rounded bg-app-muted px-1.5 py-px font-mono text-xs">{{ entry.application }}</code>
							</div>
							<div class="mt-0.5 text-xs text-app-text-3">
								{{ relativeTime(entry.timestamp) }}<span v-if="entry.remote_ip"> · <AppRich :text="t('from {ip}')"><template #ip><span class="font-mono">{{ entry.remote_ip }}</span></template></AppRich></span>
							</div>
						</div>
					</li>
				</ol>
				<p
					v-else
					class="border-t border-app-border-subtle pt-3 text-[13px] text-app-text-3"
				>
					{{ activityLoaded ? t('No recorded activity for this device yet.') : t('Loading…') }}
				</p>
			</section>
		</div>
	</div>
</template>

<script setup lang="ts">
import { t, tn } from '~/utils/i18n';
import { ChevronRight, RefreshCw, ShieldAlert, Tag } from 'lucide-vue-next';
import UsageMeter from '~/components/device/UsageMeter.vue';
import DeviceConnections from '~/components/device/DeviceConnections.vue';
import DeviceAccessCard from '~/components/device/DeviceAccessCard.vue';
import DeviceGroupsCard from '~/components/device/DeviceGroupsCard.vue';
import { tagEditState, tagsUsedBy } from '~/utils/deviceAccess';
import { isClientOnline, relativeTime, updatesInfo } from '~/components/device/deviceHelpers';
import { bytesToSize, formatedDate } from '~/lib/utils';
import type { AuditLog, Client, ClientMetric, DiskUsage } from '~/types';

const props = defineProps<{
	device: Client;
	metrics: ClientMetric[];
	disks: DiskUsage[];
	sections: { id: string; label: string }[];
}>();

const emit = defineEmits<{
	(e: 'select-tab', tab: string): void;
	/** Open the tag editor, with tags to add filled in (from "Add tag" on a device group). */
	(e: 'edit-tags', prefill: string[]): void;
}>();

const { $api } = useNuxtApp();

const sorted = computed(() => [...(props.metrics ?? [])].sort(
	(a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
));
const hasMetrics = computed(() => sorted.value.length > 0);
const round = (n: number | undefined) => Math.round(Number(n) || 0);
const latest = computed(() => {
	const last = sorted.value[sorted.value.length - 1];
	return { cpu: round(last?.cpu_usage_percent), mem: round(last?.memory_usage_percent), io: round(last?.io_usage_percent) };
});
const lastSample = computed(() => sorted.value[sorted.value.length - 1]?.timestamp);
const metricsSpan = computed(() => {
	const first = sorted.value[0];
	const last = sorted.value[sorted.value.length - 1];
	if (sorted.value.length < 2 || !first || !last) return t('sample');
	const ms = new Date(last.timestamp).getTime() - new Date(first.timestamp).getTime();
	const minutes = Math.max(1, Math.round(ms / 60000));
	return minutes < 120 ? tn('{n} min', '{n} min', minutes) : tn('{n} h', '{n} h', Math.round(minutes / 60));
});
const cpuValues = computed(() => sorted.value.map(m => Number(m.cpu_usage_percent) || 0));
const cpuMin = computed(() => round(Math.min(...cpuValues.value)));
const cpuMax = computed(() => round(Math.max(...cpuValues.value)));
const sparkPath = computed(() => {
	const values = cpuValues.value;
	if (values.length < 2) return '';
	const max = Math.max(10, ...values);
	const step = 240 / (values.length - 1);
	return values.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)} ${(46 - (v / max) * 42).toFixed(1)}`).join(' ');
});

const rootDisk = computed<DiskUsage | undefined>(() => props.disks?.find(d => d.mount === '/' || d.mount.toUpperCase() === 'C:') ?? props.disks?.[0]);
const otherDisk = computed<DiskUsage | undefined>(() => props.disks?.find(d => d !== rootDisk.value));

const phoneBars = computed(() => {
	const bars: { label: string; value: number; detail?: string }[] = [];
	if (hasMetrics.value) {
		bars.push({ label: 'CPU', value: latest.value.cpu });
		bars.push({
			label: t('Memory'),
			value: latest.value.mem,
			detail: props.device?.mem_total ? `${bytesToSize(props.device.mem_total * latest.value.mem / 100)} / ${bytesToSize(props.device.mem_total)}` : undefined,
		});
	}
	if (rootDisk.value) {
		bars.push({
			label: t('Disk {mount}', { mount: rootDisk.value.mount }),
			value: Math.round(rootDisk.value.usedPercent),
			detail: `${bytesToSize(rootDisk.value.total - rootDisk.value.free)} / ${bytesToSize(rootDisk.value.total)}`,
		});
	}
	return bars;
});

const virtualization = computed(() => {
	const system = props.device?.os_virtualization_system;
	const role = props.device?.os_virtualization_role;
	if (!system || system.toUpperCase() === 'UNKNOWN') return '';
	return role && role !== 'unknown' ? `${system} ${role}` : system;
});

const allIps = computed(() => [
	...(props.device?.ipv4 ?? []).map(value => ({ label: 'IPv4', value })),
	...(props.device?.ipv6 ?? []).map(value => ({ label: 'IPv6', value })),
]);
const showAllIps = ref(false);
const visibleIps = computed(() => (showAllIps.value ? allIps.value : allIps.value.slice(0, 4)));
const hiddenIpCount = computed(() => (showAllIps.value ? 0 : Math.max(0, allIps.value.length - 4)));

const labels = computed(() => Object.entries(props.device?.labels ?? {}));

const updates = computed(() => updatesInfo(props.device));
const { isRefreshing, refresh: refreshUpdates } = useUpdatesStatusRefresh(() => props.device);
const summaries = computed(() => props.device?.updates_status?.update_summaries ?? []);
const showAllUpdates = ref(false);
const visibleSummaries = computed(() => (showAllUpdates.value ? summaries.value : summaries.value.slice(0, 5)));
const updatesEl = ref<HTMLElement | null>(null);
const scrollToUpdates = () => updatesEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** The device needs an approved access request, and none runs: its tags can't be changed. */
const accessRequests = useAccessRequests();
const needsRequest = computed(() => accessRequests.blocked(props.device?.id));
const { serverAttributes } = useCapabilities();
const tagEdit = computed(() => tagEditState({ serverAttributes: serverAttributes.value, online: isClientOnline(props.device), needsRequest: needsRequest.value }));
const { access } = useDeviceAccess(() => props.device?.id);
const tagUse = computed(() => tagsUsedBy(access.value?.groups ?? []));
watch(needsRequest, (is, was) => {
	if (was && !is) void loadActivity();
});

const activity = ref<AuditLog[]>([]);
const activityLoaded = ref(false);
async function loadActivity() {
	if (!props.device?.id) return;
	// The device's audit log is refused while it needs an approved access request.
	if (await accessBlocked(props.device.id)) {
		activity.value = [];
		activityLoaded.value = true;
		return;
	}
	try {
		const response = await $api.auditLog.paginate(0, 5, { client_id: props.device.id });
		activity.value = response?.data ?? [];
	}
	catch {
		activity.value = [];
	}
	activityLoaded.value = true;
}
watch(() => props.device?.id, loadActivity, { immediate: true });
</script>

<style scoped>
.kv {
	display: grid;
	grid-template-columns: minmax(110px, 150px) minmax(0, 1fr);
	gap: 10px 16px;
	margin: 0;
}
.kv dt {
	font-size: 13px;
	color: rgb(var(--app-text-3));
}
.kv dd {
	margin: 0;
	font-size: 13px;
	color: rgb(var(--app-text));
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>

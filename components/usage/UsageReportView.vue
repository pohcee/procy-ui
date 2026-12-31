<template>
	<!--
		A month of an organization's usage: headline tiles, the daily transfer chart and the top devices.
		Used by the Usage page (own organization) and the operator's organization detail.
	-->
	<div class="flex flex-col gap-5">
		<div
			v-if="error"
			role="alert"
			class="flex items-start gap-2.5 rounded-xl border border-app-border bg-app-danger-bg p-4 text-sm text-app-danger"
		>
			<CircleAlert
				class="mt-px h-[18px] w-[18px] shrink-0"
				aria-hidden="true"
			/>
			<span>{{ error }}</span>
		</div>

		<div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
			<UsageTile
				:label="t('Transfer')"
				:icon="ArrowLeftRight"
				:value="formatBytes(transferOf(totals))"
				:detail="t('{toUsers} to users · {toDevices} to devices', { toUsers: formatBytes(totals.tunnel_bytes_to_user), toDevices: formatBytes(totals.tunnel_bytes_to_device) })"
				:loading="loading"
			/>
			<UsageTile
				:label="t('Billable devices')"
				:icon="Monitor"
				:value="formatCount(totals.devices_billable)"
				:detail="t('Peak day {day} · at once {once}', { day: formatCount(totals.devices_peak_day), once: formatCount(totals.devices_peak) })"
				:loading="loading"
			/>
			<UsageTile
				:label="t('Jobs run')"
				:icon="Terminal"
				:value="formatCount(totals.jobs_run)"
				:detail="t('{commands} commands · {scripts} scripts · {library} library', { commands: formatCount(totals.jobs_command), scripts: formatCount(totals.jobs_script), library: formatCount(totals.jobs_library) })"
				:loading="loading"
			/>
			<UsageTile
				:label="t('Uploads to devices')"
				:icon="Upload"
				:value="formatBytes(totals.upload_bytes_to_devices)"
				:detail="t('Each device\'s copy counts')"
				:loading="loading"
			/>
		</div>

		<AppCard
			:title="t('Daily transfer')"
			:description="t('Payload bytes per UTC day. Transfer is what tunnels carried both ways plus the uploads the devices read.')"
		>
			<div
				v-if="loading && !report"
				class="flex h-[280px] items-center justify-center"
			>
				<div
					class="h-6 w-6 animate-spin rounded-full border-2 border-app-border-strong border-t-app-accent"
					aria-hidden="true"
				/>
				<span class="sr-only">{{ t('Loading usage…') }}</span>
			</div>
			<UsageTransferChart
				v-else
				:series="series"
				:month="month"
			/>
		</AppCard>

		<div class="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
			<AppCard
				:title="t('Top devices by transfer')"
				:description="topDevices.length === 10 ? t('The 10 devices that moved the most in {month}.', { month: monthLabel(month) }) : t('The devices that moved the most in {month}.', { month: monthLabel(month) })"
				flush
			>
				<OpEmpty
					v-if="!topDevices.length"
					:icon="Monitor"
					:loading="loading && !report"
					:title="loading && !report ? t('Loading…') : t('No device transfer this month')"
				/>
				<template v-else>
					<div
						v-list-scroll
						class="hidden overflow-x-auto md:block"
					>
						<table class="w-full border-collapse">
							<thead>
								<tr class="bg-app-surface-2">
									<th
										v-for="(h, i) in [t('Device'), t('To users'), t('To devices'), t('Uploads'), t('Transfer')]"
										:key="h"
										scope="col"
										:class="['whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4', i ? 'text-right' : 'text-left']"
									>
										{{ h }}
									</th>
								</tr>
							</thead>
							<tbody>
								<tr
									v-for="d in topDevices"
									:key="d.client_id"
								>
									<td class="max-w-[280px] border-b border-app-border-subtle py-3 pl-4 pr-3 text-[13px]">
										<DeviceRef
											:id="d.client_id"
											:name="deviceNames?.[d.client_id]"
											:link="linkDevices"
										/>
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
										{{ formatBytes(d.tunnel_bytes_to_user) }}
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
										{{ formatBytes(d.tunnel_bytes_to_device) }}
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
										{{ formatBytes(d.upload_bytes_to_devices) }}
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle py-3 pl-3 pr-4 text-right text-[13px]">
										<div class="flex items-center justify-end gap-2.5">
											<span
												class="hidden h-1.5 w-16 overflow-hidden rounded-full bg-app-muted align-middle lg:inline-block"
												aria-hidden="true"
											>
												<span
													class="block h-full rounded-full bg-app-accent"
													:style="{ width: `${share(d)}%` }"
												/>
											</span>
											<span class="font-semibold text-app-text">{{ formatBytes(transferOf(d)) }}</span>
										</div>
									</td>
								</tr>
							</tbody>
						</table>
					</div>
					<ul
						v-list-scroll
						class="divide-y divide-app-border-subtle md:hidden"
					>
						<li
							v-for="d in topDevices"
							:key="d.client_id"
							class="flex flex-col gap-1 px-4 py-3"
						>
							<div class="flex items-center justify-between gap-3">
								<DeviceRef
									:id="d.client_id"
									:name="deviceNames?.[d.client_id]"
									:link="linkDevices"
									class="min-w-0"
								/>
								<span class="shrink-0 text-sm font-semibold text-app-text">{{ formatBytes(transferOf(d)) }}</span>
							</div>
							<p class="text-xs text-app-text-3">
								<template v-if="d.upload_bytes_to_devices">
									{{ t('{toUsers} to users · {toDevices} to devices · {uploads} uploads', { toUsers: formatBytes(d.tunnel_bytes_to_user), toDevices: formatBytes(d.tunnel_bytes_to_device), uploads: formatBytes(d.upload_bytes_to_devices) }) }}
								</template>
								<template v-else>
									{{ t('{toUsers} to users · {toDevices} to devices', { toUsers: formatBytes(d.tunnel_bytes_to_user), toDevices: formatBytes(d.tunnel_bytes_to_device) }) }}
								</template>
							</p>
						</li>
					</ul>
				</template>
			</AppCard>

			<AppCard :title="t('Also metered')">
				<dl class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2.5 text-[13px]">
					<dt class="text-app-text-3">
						{{ t('API and UI responses') }}
					</dt>
					<dd class="text-right font-medium text-app-text">
						{{ loading ? '–' : formatBytes(totals.api_bytes_out) }}
					</dd>
					<dt class="text-app-text-3">
						{{ t('Average devices connected') }}
					</dt>
					<dd class="text-right font-medium text-app-text">
						{{ loading ? '–' : formatCount(totals.devices_avg) }}
					</dd>
					<dt class="text-app-text-3">
						{{ t('Device-days') }}
					</dt>
					<dd class="text-right font-medium text-app-text">
						{{ loading ? '–' : formatCount(totals.device_days) }}
					</dd>
					<dt class="text-app-text-3">
						{{ t('Connected device-hours') }}
					</dt>
					<dd class="text-right font-medium text-app-text">
						{{ loading ? '–' : formatCount(Math.round(totals.device_hours ?? 0)) }}
					</dd>
					<dt class="text-app-text-3">
						{{ t('Monitoring measurements') }}
					</dt>
					<dd class="text-right font-medium text-app-text">
						{{ loading ? '–' : formatCount(totals.monitoring_rows) }}
					</dd>
					<template v-if="procy.any">
						<dt class="text-app-text-3">
							{{ t('Procy storage, stored') }}
						</dt>
						<dd class="text-right font-medium text-app-text">
							{{ loading ? '–' : formatStorageMonths(procy.byteMonths) }}
						</dd>
						<dt class="text-app-text-3">
							{{ t('Procy storage, downloaded') }}
						</dt>
						<dd class="text-right font-medium text-app-text">
							{{ loading ? '–' : formatStorageBytes(procy.downloads) }}
						</dd>
						<dt class="text-app-text-3">
							{{ t('Procy storage, requests') }}
						</dt>
						<dd class="text-right font-medium text-app-text">
							{{ loading ? '–' : formatCount(procy.requests) }}
						</dd>
					</template>
				</dl>
				<p class="mt-4 text-xs text-app-text-3">
					{{ t('Billable devices is the average of the daily device counts so far, rounded up. Days are UTC.') }}
				</p>
				<p
					v-if="procy.any"
					class="mt-2 text-xs text-app-text-3"
				>
					{{ t('Procy storage is shared storage kept in Procy’s bucket. Your own buckets aren’t counted here: Google bills you for them.') }}
				</p>
			</AppCard>
		</div>
	</div>
</template>

<script setup lang="ts">
import { ArrowLeftRight, CircleAlert, Monitor, Terminal, Upload } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import UsageTile from '~/components/usage/UsageTile.vue';
import UsageTransferChart from '~/components/usage/UsageTransferChart.vue';
import { t } from '~/utils/i18n';
import {
	dailyTransferSeries,
	formatBytes,
	formatCount,
	formatStorageBytes,
	formatStorageMonths,
	monthLabel,
	procyStorageOf,
	transferOf,
	type UsageReport,
	type UsageTopDevice,
	type UsageTotals,
} from '~/utils/usage';

const props = defineProps<{
	report: UsageReport | null | undefined;
	month: string;
	loading?: boolean;
	error?: string | null;
	/** client id → name, for the device column (operators don't see the organization's devices). */
	deviceNames?: Record<string, string>;
	/** Link device rows to their device page (the organization's own users only). */
	linkDevices?: boolean;
}>();

const totals = computed<UsageTotals>(() => props.report?.totals ?? {});
const procy = computed(() => procyStorageOf(totals.value));
const series = computed(() => dailyTransferSeries(props.report?.periods, props.month));
const topDevices = computed(() => props.report?.top_devices ?? []);
const topMax = computed(() => Math.max(1, ...topDevices.value.map(transferOf)));
const share = (d: UsageTopDevice) => Math.max(2, Math.round((transferOf(d) / topMax.value) * 100));

// Device cell: name over id (or just the id), optionally a link to the device page.
const DeviceRef = defineComponent({
	props: { id: { type: String, required: true }, name: { type: String, default: '' }, link: { type: Boolean, default: false } },
	setup(p) {
		return () => {
			const body = [
				h('span', { class: 'block truncate font-mono font-medium' }, p.name || p.id),
				p.name && p.name !== p.id ? h('span', { class: 'block truncate font-mono text-xs text-app-text-3' }, p.id) : null,
			];
			return p.link
				? h(resolveComponent('NuxtLink'), { to: `/dashboard/${encodeURIComponent(p.id)}`, class: 'block min-w-0 text-app-text hover:text-app-link' }, () => body)
				: h('div', { class: 'min-w-0 text-app-text' }, body);
		};
	},
});
</script>

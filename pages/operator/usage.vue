<template>
	<new-page-wrapper>
		<AppPage
			title="Platform usage"
			description="Every organization's usage and estimated cost for a month (UTC), heaviest transfer first."
		>
			<template
				v-if="available"
				#actions
			>
				<UsageMonthPicker v-model="month" />
				<AppButton
					variant="secondary"
					:disabled="!rows.length"
					aria-label="Export as CSV"
					@click="exportCsv"
				>
					<Download
						class="h-4 w-4"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">CSV</span>
				</AppButton>
				<AppButton
					variant="secondary"
					:disabled="loading"
					aria-label="Reload usage"
					@click="load"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">Reload</span>
				</AppButton>
			</template>

			<AppCard
				v-if="!available"
				flush
			>
				<OpEmpty
					:icon="BarChart3"
					:loading="!statusReady"
					:title="statusReady ? 'Platform usage is not available' : 'Loading…'"
					:description="statusReady ? 'Usage metering is off on this server, or your account is not a platform operator.' : undefined"
				/>
			</AppCard>

			<template v-else>
				<div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
					<UsageTile
						label="Transfer"
						:value="formatBytes(totals.transfer)"
						:detail="`${formatBytes(totals.toUser)} to users · ${formatBytes(totals.toDevice + totals.uploads)} to devices`"
						:loading="loading && !data"
					/>
					<UsageTile
						label="Website and API"
						:value="formatBytes(totals.api)"
						:detail="newServer ? `Egress ${formatBytes(totals.egress)}, each byte once` : 'Not in the estimate on this server'"
						:loading="loading && !data"
					/>
					<UsageTile
						label="Recordings stored"
						:value="newServer ? formatGiBMonths(totals.storage) : '–'"
						:detail="newServer ? `GiB-months · ${formatGiBMonths(totals.terminal)} terminals · ${formatGiBMonths(totals.desktop)} desktops` : 'Not counted on this server'"
						:loading="loading && !data"
					/>
					<UsageTile
						label="Estimated cost"
						:value="costText(sum.total)"
						:detail="fixedSum > 0 ? `Plus ${formatUsd(fixedSum)} a month fixed costs` : 'An estimate, not billed'"
						:loading="loading && !data"
					/>
				</div>

				<section
					aria-labelledby="rates-title"
					class="rounded-xl border border-app-border bg-app-surface"
				>
					<div class="flex flex-wrap items-start justify-between gap-3 border-b border-app-border px-4 py-3.5">
						<div class="min-w-0">
							<h2
								id="rates-title"
								class="text-[15px] font-semibold text-app-text"
							>
								<SectionToggle id="rates">
									Rates <span class="font-medium text-app-text-3">· estimate</span>
								</SectionToggle>
							</h2>
							<p class="mt-0.5 text-xs text-app-text-3">
								{{ newServer ? 'From the server settings. Try other rates here: they stay in this browser.' : 'This server sets no rates. Try rates here: they stay in this browser.' }}
							</p>
						</div>
						<AppButton
							v-if="tried"
							variant="secondary"
							@click="resetTries"
						>
							Use the server's rates
						</AppButton>
					</div>
					<div class="grid gap-3 px-4 py-3.5 sm:grid-cols-3">
						<div
							v-for="field in rateFields"
							:key="field.key"
							class="min-w-0"
						>
							<label
								:for="`rate-${field.key}`"
								class="block text-[13px] font-medium text-app-text-2"
							>{{ field.label }}</label>
							<div class="relative mt-1">
								<span
									class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-app-text-3"
									aria-hidden="true"
								>$</span>
								<input
									:id="`rate-${field.key}`"
									v-model="tries[field.key]"
									inputmode="decimal"
									autocomplete="off"
									:placeholder="serverRateText(field.key)"
									:aria-invalid="triedInvalid(tries[field.key]) || undefined"
									:aria-describedby="`rate-${field.key}-help`"
									:class="[
										'h-10 w-full rounded-[10px] border bg-app-surface-2 pl-6 pr-20 font-mono text-[13px] text-app-text placeholder:text-app-text-4 focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25',
										triedInvalid(tries[field.key]) ? 'border-app-danger' : 'border-app-border-strong',
									]"
								>
								<span
									class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-app-text-3"
									aria-hidden="true"
								>{{ field.unit }}</span>
							</div>
							<p
								:id="`rate-${field.key}-help`"
								:class="['mt-1 text-xs', triedInvalid(tries[field.key]) ? 'text-app-danger' : 'text-app-text-3']"
							>
								{{ rateHelp(field.key) }}
							</p>
						</div>
					</div>
				</section>

				<section
					aria-label="Usage by organization"
					class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
				>
					<div class="flex flex-wrap items-center justify-between gap-3 border-b border-app-border px-4 py-3.5">
						<h2 class="text-[15px] font-semibold text-app-text">
							<SectionToggle id="organizations">
								By organization <span class="font-medium text-app-text-3">· {{ rows.length }}</span>
							</SectionToggle>
						</h2>
					</div>

					<div
						v-if="error"
						role="alert"
						class="m-4 rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
					>
						{{ error }}
					</div>
					<OpEmpty
						v-if="loading && !data"
						loading
						title="Loading usage…"
					/>
					<OpEmpty
						v-else-if="data && !rows.length"
						:icon="BarChart3"
						title="No organizations"
					/>
					<template v-else-if="rows.length">
						<div
							v-list-scroll
							class="hidden overflow-x-auto md:block"
						>
							<table class="w-full border-collapse">
								<thead>
									<tr class="bg-app-surface-2">
										<th
											v-for="col in columns"
											:key="col.label"
											scope="col"
											:title="col.title"
											:class="['whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4', col.right ? 'text-right' : 'text-left']"
										>
											{{ col.label }}
										</th>
									</tr>
								</thead>
								<tbody>
									<tr
										v-for="row in rows"
										:key="row.id"
										class="hover:bg-app-hover"
									>
										<td class="border-b border-app-border-subtle py-3 pl-4 pr-3 text-[13px]">
											<NuxtLink
												:to="orgLink(row.id)"
												class="block max-w-[220px] truncate font-medium text-app-text hover:text-app-link hover:underline"
											>
												{{ row.name || row.id }}
											</NuxtLink>
											<span class="flex items-center gap-1.5 font-mono text-xs text-app-text-3">
												{{ row.id }}
												<span
													v-if="row.status === 'suspended'"
													class="rounded bg-app-danger-bg px-1 font-sans font-semibold text-app-danger"
												>suspended</span>
											</span>
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px]">
											<div class="flex items-center justify-end gap-2.5">
												<span
													class="hidden h-1.5 w-12 overflow-hidden rounded-full bg-app-muted align-middle lg:inline-block"
													aria-hidden="true"
												>
													<span
														class="block h-full rounded-full bg-app-accent"
														:style="{ width: `${row.share}%` }"
													/>
												</span>
												<span class="font-semibold text-app-text">{{ formatBytes(row.transfer) }}</span>
											</div>
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
											{{ formatBytes(row.api) }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
											{{ newServer ? formatGiBMonths(row.storage.total) : '–' }}
										</td>
										<td
											class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2"
											:title="`${formatBytes(row.cloud.up)} up, ${formatBytes(row.cloud.down)} down`"
										>
											{{ row.cloud.total ? formatBytes(row.cloud.total) : '–' }}
										</td>
										<td
											class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2"
											:title="`${formatStorageBytes(row.procy.downloads)} downloaded, ${formatCount(row.procy.requests)} requests`"
										>
											{{ row.procy.any ? formatStorageMonths(row.procy.byteMonths) : '–' }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
											{{ formatCount(row.totals?.devices_billable) }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
											{{ formatCount(row.totals?.jobs_run) }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
											<CostValue :value="row.cost.egress" />
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
											<CostValue
												v-if="newServer"
												:value="storageCost(row.cost)"
											/>
											<template v-else>
												–
											</template>
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle py-3 pl-3 pr-4 text-right text-[13px] font-medium text-app-text">
											<CostValue :value="row.cost.total" />
										</td>
									</tr>
								</tbody>
								<tfoot>
									<tr class="bg-app-surface-2 text-[13px] font-semibold text-app-text">
										<th
											scope="row"
											class="py-3 pl-4 pr-3 text-left"
										>
											Total
										</th>
										<td class="px-3 py-3 text-right">
											{{ formatBytes(totals.transfer) }}
										</td>
										<td class="px-3 py-3 text-right">
											{{ formatBytes(totals.api) }}
										</td>
										<td class="px-3 py-3 text-right">
											{{ newServer ? formatGiBMonths(totals.storage) : '–' }}
										</td>
										<td class="px-3 py-3 text-right">
											{{ totals.cloud ? formatBytes(totals.cloud) : '–' }}
										</td>
										<td class="px-3 py-3 text-right">
											{{ totals.procy ? formatStorageMonths(totals.procy) : '–' }}
										</td>
										<td class="px-3 py-3 text-right">
											{{ formatCount(totals.devices) }}
										</td>
										<td class="px-3 py-3 text-right">
											{{ formatCount(totals.jobs) }}
										</td>
										<td class="px-3 py-3 text-right">
											<CostValue :value="sum.egress" />
										</td>
										<td class="px-3 py-3 text-right">
											<CostValue
												v-if="newServer"
												:value="storageCost(sum)"
											/>
											<template v-else>
												–
											</template>
										</td>
										<td class="py-3 pl-3 pr-4 text-right">
											<CostValue :value="sum.total" />
										</td>
									</tr>
								</tfoot>
							</table>
						</div>

						<ul
							v-list-scroll
							class="divide-y divide-app-border-subtle md:hidden"
						>
							<li
								v-for="row in rows"
								:key="row.id"
							>
								<NuxtLink
									:to="orgLink(row.id)"
									class="flex flex-col gap-1.5 px-4 py-3 hover:bg-app-hover"
								>
									<div class="flex items-center justify-between gap-3">
										<span class="min-w-0 truncate text-[15px] font-medium text-app-text">{{ row.name || row.id }}</span>
										<span class="shrink-0 text-sm font-semibold text-app-text"><CostValue :value="row.cost.total" /></span>
									</div>
									<span
										class="block h-1.5 w-full overflow-hidden rounded-full bg-app-muted"
										aria-hidden="true"
									>
										<span
											class="block h-full rounded-full bg-app-accent"
											:style="{ width: `${row.share}%` }"
										/>
									</span>
									<p class="text-xs text-app-text-3">
										<span class="font-mono">{{ row.id }}</span> · {{ formatBytes(row.transfer) }} transfer · {{ formatBytes(row.api) }} website and API{{ newServer ? ` · ${formatGiBMonths(row.storage.total)} GiB-months stored` : '' }}{{ row.cloud.total ? ` · ${formatBytes(row.cloud.total)} cloud storage (no cost)` : '' }}{{ row.procy.any ? ` · ${formatStorageMonths(row.procy.byteMonths)} in Procy storage` : '' }}
									</p>
								</NuxtLink>
							</li>
							<li class="flex items-center justify-between gap-3 bg-app-surface-2 px-4 py-3 text-sm font-semibold text-app-text">
								<span>Total (estimate)</span>
								<CostValue :value="sum.total" />
							</li>
						</ul>
					</template>
					<p class="border-t border-app-border px-4 py-3 text-xs text-app-text-3">
						The cost is an estimate for platform operators only. It is not billed and organizations don't see it.
						{{ newServer
							? 'Egress counts each byte the servers send once: what came from a device and went on to the website is not counted twice. Storage is in GiB-months: the GiB kept each day, divided by the days of the month.'
							: 'This server is older: the estimate covers tunnel and upload bytes only.' }}
						Free tiers and protocol overhead (about 5 to 10 % more) are left out. “No rate” means a part has usage but no rate.
						Cloud storage goes directly between devices and the organizations’ own buckets: it is shown for information and costs the platform nothing.
					</p>
				</section>

				<section
					v-if="fixed.length"
					aria-labelledby="fixed-title"
					class="rounded-xl border border-app-border bg-app-surface"
				>
					<div class="border-b border-app-border px-4 py-3.5">
						<h2
							id="fixed-title"
							class="text-[15px] font-semibold text-app-text"
						>
							<SectionToggle id="fixed">
								Fixed costs <span class="font-medium text-app-text-3">· a month</span>
							</SectionToggle>
						</h2>
						<p class="mt-0.5 text-xs text-app-text-3">
							From the server settings. Not in any organization's cost.
						</p>
					</div>
					<dl class="divide-y divide-app-border-subtle">
						<div
							v-for="f in fixed"
							:key="f.name"
							class="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]"
						>
							<dt class="min-w-0 truncate text-app-text-2">
								{{ fixedCostLabel(f.name) }}
							</dt>
							<dd class="font-medium text-app-text">
								{{ formatUsd(f.monthly_usd) }}
							</dd>
						</div>
						<div class="flex items-center justify-between gap-3 bg-app-surface-2 px-4 py-2.5 text-[13px] font-semibold text-app-text">
							<dt>Total</dt>
							<dd>{{ formatUsd(fixedSum) }}</dd>
						</div>
					</dl>
				</section>
			</template>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { useLocalStorage } from '@vueuse/core';
import { BarChart3, Download, RefreshCw } from 'lucide-vue-next';
import { defineComponent, h, type PropType } from 'vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import UsageMonthPicker from '~/components/usage/UsageMonthPicker.vue';
import UsageTile from '~/components/usage/UsageTile.vue';
import type { OperatorUsage } from '~/repository/modules/operator';
import { downloadText } from '~/utils/download';
import {
	currentMonth,
	formatBytes,
	formatCount,
	formatStorageBytes,
	formatStorageMonths,
	formatUsd,
	isMonth,
	orgLink,
	procyStorageOf,
	sortByTransfer,
	transferOf,
} from '~/utils/usage';
import {
	NO_TRIES,
	apiBytesOf,
	cloudStorageBytes,
	effectiveRates,
	egressBytesOf,
	estimateCosts,
	fixedCostLabel,
	fixedTotal,
	hasServerCosts,
	storageGiBMonths,
	sumCosts,
	triedInvalid,
	usageCostsCsv,
	type CostEstimate,
	type RateTries,
} from '~/utils/usageCosts';

definePageMeta({ layout: 'operator' });
useHead({ title: 'Platform usage' });

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const statusStore = useStatusStore();
const { operator, usage } = useCapabilities();
const statusReady = computed(() => !!statusStore.status?.version);
const available = computed(() => operator.value && usage.value);

const month = ref(isMonth(String(route.query.month ?? '')) ? String(route.query.month) : currentMonth());
const data = ref<OperatorUsage | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

let seq = 0;
const load = async () => {
	if (!available.value) return;
	const mine = ++seq;
	loading.value = true;
	error.value = null;
	try {
		const res = await $api.operator.usage(month.value);
		if (mine === seq) data.value = res;
	}
	catch (e) {
		if (mine !== seq) return;
		data.value = null;
		error.value = `Couldn't load the usage: ${apiErrorMessage(e)}`;
	}
	finally {
		if (mine === seq) loading.value = false;
	}
};
watch(month, (m) => {
	router.replace({ query: { ...route.query, month: m === currentMonth() ? undefined : m } });
	load();
});
watch(available, ok => ok && load(), { immediate: true });

// A server of an earlier release has no rates, egress or storage figures: the page estimates as it did then.
const newServer = computed(() => hasServerCosts(data.value));

// Rates the operator tries instead of the server's; kept in this browser.
const tries = useLocalStorage<RateTries>('operator_cost_rate_tries', { ...NO_TRIES }, { mergeDefaults: true });
const tried = computed(() => Object.values(tries.value).some(v => String(v ?? '').trim() !== ''));
const resetTries = () => {
	tries.value = { ...NO_TRIES };
};
const rates = computed(() => effectiveRates(data.value?.rates, tries.value, newServer.value));

type RateKey = keyof RateTries;
const rateFields: { key: RateKey; label: string; unit: string }[] = [
	{ key: 'egress', label: 'Egress', unit: '/ GiB' },
	{ key: 'database', label: 'Database (terminal recordings)', unit: '/ GiB-month' },
	{ key: 'object', label: 'Object storage (desktop recordings, Procy storage)', unit: '/ GiB-month' },
];
const serverRate = (key: RateKey): number | null | undefined => {
	const r = data.value?.rates;
	if (!r) return undefined;
	return { egress: r.egress_per_gib, database: r.database_per_gib_month, object: r.object_per_gib_month }[key];
};
const serverRateText = (key: RateKey): string => {
	const v = serverRate(key);
	if (typeof v === 'number') return String(v);
	if (!newServer.value && key === 'egress') return String(rates.value.egress ?? '');
	return 'No rate';
};
const rateHelp = (key: RateKey): string => {
	if (triedInvalid(tries.value[key])) return 'Enter an amount in USD, such as 0.12.';
	if (String(tries.value[key]).trim() !== '') return 'Trying this rate.';
	if (typeof serverRate(key) === 'number') return 'The server\'s rate.';
	if (!newServer.value) return key === 'egress' ? 'The default of this page.' : 'Not counted on this server.';
	return 'Not set on the server.';
};

const rows = computed(() => {
	const sorted = sortByTransfer(data.value?.organizations ?? []);
	const max = Math.max(1, ...sorted.map(o => transferOf(o.totals)));
	return sorted.map((o) => {
		const transfer = transferOf(o.totals);
		return {
			...o,
			transfer,
			api: apiBytesOf(o.totals),
			egress: egressBytesOf(o.totals, newServer.value),
			storage: storageGiBMonths(o.totals),
			cloud: cloudStorageBytes(o.totals),
			procy: procyStorageOf(o.totals),
			cost: estimateCosts(o.totals, rates.value, newServer.value),
			share: transfer ? Math.max(2, Math.round((transfer / max) * 100)) : 0,
		};
	});
});
const totals = computed(() => rows.value.reduce((t, r) => ({
	transfer: t.transfer + r.transfer,
	toUser: t.toUser + (r.totals?.tunnel_bytes_to_user ?? 0),
	toDevice: t.toDevice + (r.totals?.tunnel_bytes_to_device ?? 0),
	uploads: t.uploads + (r.totals?.upload_bytes_to_devices ?? 0),
	api: t.api + r.api,
	egress: t.egress + r.egress,
	terminal: t.terminal + r.storage.terminal,
	desktop: t.desktop + r.storage.desktop,
	storage: t.storage + r.storage.total,
	cloud: t.cloud + r.cloud.total,
	procy: t.procy + r.procy.byteMonths,
	devices: t.devices + (r.totals?.devices_billable ?? 0),
	jobs: t.jobs + (r.totals?.jobs_run ?? 0),
}), { transfer: 0, toUser: 0, toDevice: 0, uploads: 0, api: 0, egress: 0, terminal: 0, desktop: 0, storage: 0, cloud: 0, procy: 0, devices: 0, jobs: 0 }));
const sum = computed(() => sumCosts(rows.value.map(r => r.cost)));
const fixed = computed(() => data.value?.fixed_costs ?? []);
const fixedSum = computed(() => fixedTotal(fixed.value));

const storageCost = (c: CostEstimate): number | null =>
	c.database === null || c.object === null ? null : c.database + c.object;
const costText = (v: number | null): string => (v === null ? 'No rate' : formatUsd(v));
const formatGiBMonths = (v: number): string =>
	v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : v >= 1 ? 1 : 3 });

const exportCsv = () => {
	downloadText(usageCostsCsv(rows.value, rates.value, fixed.value, month.value, newServer.value), `platform-usage-${month.value}.csv`);
};

// A cost, or "No rate" when a part has usage but no rate.
const CostValue = defineComponent({
	props: { value: { type: Number as PropType<number | null>, default: null } },
	setup: props => () => props.value === null
		? h('span', { class: 'font-normal text-app-text-3', title: 'Some of it has usage but no rate' }, 'No rate')
		: h('span', formatUsd(props.value)),
});

const columns = [
	{ label: 'Organization' },
	{ label: 'Transfer', right: true, title: 'Tunnel bytes both ways and uploads read by devices' },
	{ label: 'Website and API', right: true, title: 'What the server sent for the organization’s web and API requests' },
	{ label: 'Stored', right: true, title: 'Recordings stored, in GiB-months' },
	{ label: 'Cloud storage', right: true, title: 'Devices to and from their own Google Cloud Storage buckets. Not through Procy: no cost' },
	{ label: 'Procy storage', right: true, title: 'Shared storage in the operator’s bucket: what was kept this month, in GB-months (downloads and requests in the tooltip)' },
	{ label: 'Billable devices', right: true },
	{ label: 'Jobs', right: true },
	{ label: 'Egress', right: true, title: 'Estimated cost of what the servers sent out' },
	{ label: 'Storage', right: true, title: 'Estimated cost of the recordings stored' },
	{ label: 'Total (estimate)', right: true },
];
</script>

<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Tunnel activity')"
			:description="t('Who connected to your tunnels, from which address, and through which server. Kept for 30 days; only addresses, ports, counts and timing.')"
		>
			<template
				v-if="tunnelActivity"
				#actions
			>
				<AppButton
					variant="secondary"
					:disabled="loading"
					:aria-label="t('Reload tunnel activity')"
					@click="reload"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">{{ t('Reload') }}</span>
				</AppButton>
			</template>

			<AppCard
				v-if="!tunnelActivity"
				flush
			>
				<OpEmpty
					:icon="ArrowLeftRight"
					:title="t('Tunnel activity isn’t recorded on this server')"
					:description="t('This server doesn\'t record tunnel connections. It is available on Procy servers from the release that added tunnel activity.')"
				/>
			</AppCard>

			<AppCard
				v-else-if="forbidden"
				flush
			>
				<OpEmpty
					:icon="Lock"
					:title="t('You can’t see tunnel activity')"
					:description="t('Tunnel activity needs the audit log permission. Ask an administrator to add you to a user group that grants it.')"
				/>
			</AppCard>

			<template v-else>
				<!-- Last 24 hours -->
				<section
					aria-labelledby="ta-summary"
					class="flex flex-col gap-3"
				>
					<h2
						id="ta-summary"
						class="text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3"
					>
						<SectionToggle id="summary">
							{{ t('Last 24 hours') }}
						</SectionToggle>
					</h2>
					<div
						v-if="summaryError"
						role="alert"
						class="rounded-xl bg-app-danger-bg p-4 text-sm text-app-danger"
					>
						{{ summaryError }}
					</div>
					<div :class="['grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4', summary?.unfamiliarSources === null ? 'xl:grid-cols-4' : 'xl:grid-cols-5']">
						<component
							:is="tile.to ? NuxtLink : 'div'"
							v-for="tile in tiles"
							:key="tile.id"
							:to="tile.to"
							:class="['block rounded-xl', tile.to ? 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent' : '', tile.alert ? 'ring-1 ring-inset ring-app-warn/40' : '']"
						>
							<UsageTile
								class="h-full"
								:label="tile.label"
								:icon="tile.icon"
								:value="tile.value"
								:detail="tile.detail"
								:loading="!summary && !summaryError"
							/>
						</component>
					</div>

					<!-- Per server -->
					<AppCard
						v-if="summary && summary.byNode.length"
						flush
						:title="t('Connections per server')"
						:description="t('Which servers carried your tunnels in the last 24 hours.')"
					>
						<div v-list-scroll>
							<table class="w-full border-collapse text-left">
								<caption class="sr-only">
									{{ t('Tunnel connections per server, last 24 hours') }}
								</caption>
								<thead>
									<tr class="bg-app-surface-2">
										<th
											v-for="(h, i) in [t('Server'), tc('connection', 'Allowed'), t('Denied'), t('Failed')]"
											:key="i"
											scope="col"
											class="whitespace-nowrap border-b border-app-border px-3 py-2 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4 [&:not(:first-child)]:text-right"
										>
											{{ h }}
										</th>
									</tr>
								</thead>
								<tbody>
									<tr
										v-for="n in summary.byNode"
										:key="n.nodeId"
										class="hover:bg-app-hover [&:last-child>td]:border-b-0"
									>
										<td class="border-b border-app-border-subtle py-2.5 pl-4 pr-3 text-[13px]">
											<NuxtLink
												v-if="n.nodeId"
												:to="{ query: activityQuery({ ...emptyFilters(), nodeId: n.nodeId, range: '24h' }) }"
												class="font-mono text-app-text hover:text-app-link hover:underline"
											>{{ n.nodeId }}</NuxtLink>
											<span
												v-else
												class="text-app-text"
											>{{ nodeLabel(n.nodeId) }}</span>
											<div
												class="ml-3 inline-flex h-1.5 w-40 overflow-hidden rounded-full bg-app-muted"
												aria-hidden="true"
											>
												<span
													class="bg-app-ok"
													:style="{ width: share(n.allowed) }"
												/>
												<span
													class="bg-app-danger"
													:style="{ width: share(n.denied) }"
												/>
												<span
													class="bg-app-warn"
													:style="{ width: share(n.failed) }"
												/>
											</div>
										</td>
										<td class="border-b border-app-border-subtle px-3 py-2.5 text-right text-[13px] font-semibold tabular-nums text-app-text">
											{{ formatCount(n.allowed) }}
										</td>
										<td :class="['border-b border-app-border-subtle px-3 py-2.5 text-right text-[13px] tabular-nums', n.denied ? 'font-semibold text-app-danger' : 'text-app-text-3']">
											{{ formatCount(n.deniedAttempts) }}
										</td>
										<td :class="['border-b border-app-border-subtle py-2.5 pl-3 pr-4 text-right text-[13px] tabular-nums', n.failed ? 'font-semibold text-app-warn' : 'text-app-text-3']">
											{{ formatCount(n.failed) }}
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</AppCard>
				</section>

				<!-- Filters -->
				<form
					class="grid grid-cols-1 gap-3 rounded-xl border border-app-border bg-app-surface p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
					:aria-label="t('Filter tunnel activity')"
					@submit.prevent="apply"
				>
					<CustomThemedSelect
						id="ta-status"
						v-model="draft.status"
						:label="t('Status')"
						:options="STATUS_OPTIONS"
					/>
					<CustomThemedSelect
						id="ta-state"
						v-model="draft.state"
						:label="t('State')"
						:options="STATE_OPTIONS"
					/>
					<OpField
						:label="t('Device')"
						for-id="ta-device"
					>
						<OpCombobox
							id="ta-device"
							v-model="draft.clientId"
							:label="t('Device')"
							:options="deviceOptions"
							:placeholder="t('Any device')"
							:strict="devices.length > 0 && devices.length < 500"
						/>
					</OpField>
					<CustomThemedSelect
						id="ta-server"
						v-model="draft.nodeId"
						:label="t('Server')"
						mono
						:options="serverOptions"
					/>
					<OpField
						:label="t('Source IP')"
						for-id="ta-source"
					>
						<OpCombobox
							id="ta-source"
							v-model="draft.sourceIp"
							:label="t('Source IP')"
							:options="sourceOptions"
							mono
							:placeholder="t('e.g. 203.0.113.7')"
						/>
					</OpField>
					<OpField
						:label="t('Person')"
						for-id="ta-person"
					>
						<OpCombobox
							id="ta-person"
							v-model="draft.username"
							:label="t('Person')"
							:options="personOptions"
							:strict="!!values && !values.truncated"
							:placeholder="t('Anyone')"
						/>
					</OpField>
					<CustomThemedSelect
						id="ta-range"
						v-model="draft.range"
						:label="tc('period', 'Time')"
						:options="ACTIVITY_RANGES.map(r => ({ value: r.value, label: r.label }))"
					/>
					<div class="flex items-end gap-2 lg:col-span-2 xl:col-span-1">
						<AppButton
							variant="secondary"
							class="flex-1"
							@click="clear"
						>
							{{ t('Clear') }}
						</AppButton>
						<AppButton
							type="submit"
							class="flex-1"
						>
							{{ t('Apply') }}
						</AppButton>
					</div>
				</form>

				<!-- Connections -->
				<section
					:aria-label="t('Tunnel connections')"
					class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
				>
					<div class="flex flex-wrap items-center justify-between gap-3 border-b border-app-border px-4 py-3.5">
						<h2 class="text-[15px] font-semibold text-app-text">
							<SectionToggle id="connections">
								{{ t('Connections') }} <span
									v-if="page"
									class="font-medium text-app-text-3"
								>· {{ formatCount(page.count) }}</span>
							</SectionToggle>
						</h2>
						<div
							v-if="filters.tunnelId"
							class="inline-flex items-center gap-1 rounded-md bg-app-chip py-0.5 pl-2 pr-0.5 text-xs font-medium text-app-text-2"
						>
							<AppRich :text="filters.clientId ? t('Tunnel {tunnel} on {device}') : t('Tunnel {tunnel}')">
								<template #tunnel>
									<span
										v-if="doorNames[filters.tunnelId]"
										class="[overflow-wrap:anywhere]"
									>{{ doorNames[filters.tunnelId] }}</span>
									<span
										v-else
										class="font-mono"
									>{{ filters.tunnelId }}</span>
								</template>
								<template #device>
									<span class="font-mono">{{ deviceName(filters.clientId) }}</span>
								</template>
							</AppRich>
							<button
								type="button"
								class="inline-flex h-6 w-6 items-center justify-center rounded text-app-text-3 hover:bg-app-hover hover:text-app-text"
								:aria-label="t('Show every tunnel')"
								@click="go({ ...filters, tunnelId: '', page: 0 })"
							>
								<X
									class="h-3.5 w-3.5"
									aria-hidden="true"
								/>
							</button>
						</div>
					</div>
					<div
						v-if="listError"
						role="alert"
						class="m-4 rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
					>
						{{ listError }}
					</div>
					<OpEmpty
						v-if="!page && !listError"
						loading
						:title="t('Loading tunnel activity…')"
					/>
					<OpEmpty
						v-else-if="page && !page.rows.length"
						:icon="ArrowLeftRight"
						:title="hasActivityFilters(filters) ? t('No matching connections') : t('No tunnel connections yet')"
						:description="hasActivityFilters(filters) ? t('Try different filters, or clear them.') : t('Connections to your tunnels show here, allowed or turned away by the IP allow-list.')"
					>
						<AppButton
							v-if="hasActivityFilters(filters)"
							variant="secondary"
							@click="clear"
						>
							{{ t('Clear filters') }}
						</AppButton>
					</OpEmpty>
					<template v-else-if="page">
						<ConnectionsTable
							:rows="page.rows"
							:page="filters.page"
							:now="now"
							:door-names="doorNames"
							:class="loading ? 'opacity-60' : ''"
							:caption="t('Tunnel connections, newest first')"
						/>
						<OpPagination
							:page="filters.page"
							:per-page="PER_PAGE"
							:count="page.count"
							:shown="page.rows.length"
							@previous="go({ ...filters, page: Math.max(0, filters.page - 1) })"
							@next="go({ ...filters, page: filters.page + 1 })"
						/>
					</template>
				</section>
			</template>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import type { Component } from 'vue';
import { useIntervalFn, useNow } from '@vueuse/core';
import { Activity, ArrowLeftRight, Ban, CircleAlert, Lock, RefreshCw, UserX, Waypoints, X } from 'lucide-vue-next';
import { NuxtLink } from '#components';
import OpCombobox from '~/components/operate/OpCombobox.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpField from '~/components/operate/OpField.vue';
import OpPagination from '~/components/operate/OpPagination.vue';
import ConnectionsTable from '~/components/tunnels/ConnectionsTable.vue';
import UsageTile from '~/components/usage/UsageTile.vue';
import {
	ACTIVITY_RANGES, activityQuery, emptyFilters, hasActivityFilters, nodeLabel, parseActivityQuery, parseStatusList,
	type ActivityFilters, type ActivityRange, type ActivitySummary, type ConnectionPage, type ConnectionState,
} from '~/utils/tunnelActivity';
import { formatCount } from '~/utils/usage';
import type { ConnectionValues } from '~/utils/filterValues';
import { t, tc, tn } from '~/utils/i18n';
import { deviceSuggestions, toSuggestions } from '~/utils/suggest';

useHead({ title: () => t('Tunnel activity') });

const PER_PAGE = 50;
/** Select values can't be empty: "any" stands for no filter. */
const ANY = 'any';

const STATUS_OPTIONS = computed(() => [
	{ value: ANY, label: t('Any status') },
	{ value: 'allowed', label: tc('connection', 'Allowed') },
	{ value: 'denied', label: t('Denied') },
	{ value: 'failed', label: t('Failed') },
	{ value: 'denied,failed', label: t('Denied or failed') },
]);
const STATE_OPTIONS = computed(() => [
	{ value: ANY, label: tc('connection', 'Any state') },
	{ value: 'active', label: tc('connection', 'Active') },
	{ value: 'closed', label: tc('connection', 'Closed') },
	{ value: 'lost', label: tc('connection', 'Lost') },
]);

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const { tunnelActivity, filterValues } = useCapabilities();

// VueUse 15 dropped useNow's interval option; without a scheduler it ticks every animation frame.
const now = useNow({ scheduler: cb => useIntervalFn(cb, 30_000) });

const filters = computed(() => parseActivityQuery(route.query));

// ---- the filter form (applied to the URL on submit) ----

interface Draft { status: string; state: string; clientId: string; nodeId: string; sourceIp: string; username: string; range: ActivityRange }
const toDraft = (f: ActivityFilters): Draft => ({
	status: f.status.length ? f.status.join(',') : ANY,
	state: f.state || ANY,
	clientId: f.clientId,
	nodeId: f.nodeId || ANY,
	sourceIp: f.sourceIp,
	username: f.username,
	range: f.range,
});
const draft = reactive<Draft>(toDraft(filters.value));
watch(filters, f => Object.assign(draft, toDraft(f)));

const go = (f: ActivityFilters) => router.push({ query: activityQuery(f) });

const apply = () => go({
	status: draft.status === ANY ? [] : parseStatusList(draft.status),
	state: draft.state === ANY ? '' : draft.state as ConnectionState,
	clientId: draft.clientId,
	// A tunnel belongs to one device: keep it only while that device stays selected.
	tunnelId: draft.clientId === filters.value.clientId ? filters.value.tunnelId : '',
	nodeId: draft.nodeId === ANY ? '' : draft.nodeId,
	sourceIp: draft.sourceIp.trim(),
	username: draft.username.trim(),
	range: draft.range,
	page: 0,
});
const clear = () => go(emptyFilters());

// ---- devices, servers, people and addresses to choose from ----

const devices = ref<{ id: string; name: string }[]>([]);
onMounted(async () => {
	if (!tunnelActivity.value) return;
	try {
		const res = await $api.clients.listForTargeting(500);
		devices.value = (res?.data ?? []).map(c => ({ id: c.id, name: c.name || c.id }));
	}
	catch {
		// The list still filters by the device in the URL.
	}
});
const deviceName = (id: string) => devices.value.find(d => d.id === id)?.name
	|| page.value?.rows.find(r => r.clientId === id)?.clientName || id;
const deviceOptions = computed(() => {
	const current = filters.value.clientId;
	return deviceSuggestions(current ? [...devices.value, { id: current, name: deviceName(current) }] : devices.value);
});
/** What the connections have; null from an older server, or until it is there. */
const values = ref<ConnectionValues | null>(null);
watch(() => tunnelActivity.value && filterValues.value, async (on) => {
	if (!on) return;
	try {
		values.value = await $api.tunnelActivity.values();
	}
	catch {
		// The connections on the page still give some choices, and anything can be typed.
	}
}, { immediate: true });
const personOptions = computed(() => toSuggestions(values.value?.usernames ?? (page.value?.rows ?? []).map(r => r.username)));
const sourceOptions = computed(() => toSuggestions(values.value?.sourceIps ?? (page.value?.rows ?? []).map(r => r.sourceIp)));
const serverOptions = computed(() => {
	const ids = new Set([...(summary.value?.byNode ?? []).map(n => n.nodeId), ...(values.value?.nodeIds ?? [])].filter(Boolean));
	if (filters.value.nodeId) ids.add(filters.value.nodeId);
	return [{ value: ANY, label: t('Any server') }, ...[...ids].sort().map(id => ({ value: id, label: id }))];
});

// ---- loading ----

const summary = ref<ActivitySummary | null>(null);
const summaryError = ref<string | null>(null);
const page = ref<ConnectionPage | null>(null);
const listError = ref<string | null>(null);
const loading = ref(false);
const forbidden = ref(false);

/** Notes a refusal; the message of the error. */
const failure = (e: unknown) => {
	if (httpStatusOf(e) === 403) forbidden.value = true;
	return apiErrorMessage(e);
};

const loadSummary = async () => {
	summaryError.value = null;
	try {
		summary.value = await $api.tunnelActivity.summary(24);
	}
	catch (e) {
		summaryError.value = t('Couldn\'t load the summary: {error}', { error: failure(e) });
	}
};

let seq = 0;
const loadList = async () => {
	const mine = ++seq;
	loading.value = true;
	listError.value = null;
	try {
		const res = await $api.tunnelActivity.list(filters.value, PER_PAGE);
		if (mine === seq) page.value = res;
	}
	catch (e) {
		if (mine !== seq) return;
		page.value = null;
		listError.value = t('Couldn\'t load tunnel activity: {error}', { error: failure(e) });
	}
	finally {
		if (mine === seq) loading.value = false;
	}
};

const reload = () => {
	loadSummary();
	loadList();
};
watch(() => route.fullPath, () => {
	if (tunnelActivity.value) loadList();
});
watch(tunnelActivity, (on) => {
	if (on) reload();
}, { immediate: true });

// ---- names of tunnels between devices ----

const doorNames = ref<Record<string, string>>({});
const { available: doorsAvailable, load: askForDoors } = useDoors();
let doorsAsked = false;
// Only once one shows up or is filtered for, and the page doesn't wait for it: without its name, it shows where it leads.
watch(page, async (p) => {
	const id = filters.value.tunnelId;
	// The server numbers tunnels; a door has a longer ID.
	const unknown = p?.rows.some(r => r.protocol === 'door' && !doorNames.value[r.tunnelId]) || (!!p && !!id && !/^\d+$/.test(id));
	if (!unknown || doorsAsked) return;
	doorsAsked = true;
	try {
		await askForDoors();
		if (doorsAvailable.value) doorNames.value = Object.fromEntries((await $api.doors.list()).map(d => [d.id, d.name]));
	}
	catch {
		// The rows are complete without it.
	}
});

// ---- tiles ----

const linkTo = (over: Partial<ActivityFilters>) => ({ query: activityQuery({ ...emptyFilters(), range: '24h', ...over }) });

const tiles = computed(() => {
	const s = summary.value;
	const list: { id: string; label: string; icon: Component; value: string; detail?: string; to?: ReturnType<typeof linkTo>; alert?: boolean }[] = [
		{
			id: 'connections',
			label: t('Connections'),
			icon: Waypoints,
			value: formatCount(s?.allowed),
			detail: s ? tn('From {n} address', 'From {n} addresses', s.distinctSources, { n: formatCount(s.distinctSources) }) : undefined,
			to: linkTo({ status: ['allowed'] }),
		},
		{
			id: 'denied',
			label: t('Denied attempts'),
			icon: Ban,
			value: formatCount(s?.deniedAttempts),
			detail: t('Turned away by the IP allow-list'),
			to: linkTo({ status: ['denied'] }),
			alert: !!s?.deniedAttempts,
		},
		{
			id: 'failed',
			label: t('Failed'),
			icon: CircleAlert,
			value: formatCount(s?.failed),
			detail: t('Allowed, but the device didn’t answer'),
			to: linkTo({ status: ['failed'] }),
		},
		{
			id: 'active',
			label: t('Active now'),
			icon: Activity,
			value: formatCount(s?.active),
			detail: t('Connections still open'),
			to: { query: activityQuery({ ...emptyFilters(), state: 'active' }) },
		},
	];
	if (s?.unfamiliarSources !== null) {
		list.push({
			id: 'unfamiliar',
			label: t('Unfamiliar sources'),
			icon: UserX,
			value: formatCount(s?.unfamiliarSources),
			detail: t('Addresses with no API session here in 30 days'),
			alert: !!s?.unfamiliarSources,
		});
	}
	return list;
});

const nodeMax = computed(() => Math.max(1, ...(summary.value?.byNode ?? []).map(n => n.allowed + n.denied + n.failed)));
const share = (n: number) => `${(n / nodeMax.value) * 100}%`;
</script>

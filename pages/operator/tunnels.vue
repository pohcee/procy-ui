<template>
	<new-page-wrapper>
		<AppPage
			title="Tunnel security"
			description="Tunnel connections across organizations and servers, with two isolation checks: addresses that cross organizations, and tunnels open to any address."
		>
			<template #actions>
				<OpSegmented
					:model-value="days"
					:options="OPERATOR_PERIODS"
					label="Period"
					size="sm"
					@update:model-value="setDays"
				/>
				<AppButton
					variant="secondary"
					:disabled="loading"
					aria-label="Reload tunnel security"
					@click="refresh"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">Reload</span>
				</AppButton>
			</template>

			<div
				v-if="error"
				role="alert"
				class="rounded-xl bg-app-danger-bg p-4 text-sm text-app-danger"
			>
				{{ error }}
			</div>

			<!-- Totals -->
			<div :class="['grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6', loading && summary ? 'opacity-60' : '']">
				<UsageTile
					class="h-full"
					label="Connections"
					:icon="Waypoints"
					:value="formatCount(summary?.totals.allowed)"
					:detail="summary ? `From ${formatCount(summary.totals.distinctSources)} addresses` : undefined"
					:loading="!summary"
				/>
				<UsageTile
					class="h-full"
					label="Denied attempts"
					:icon="Ban"
					:value="formatCount(summary?.totals.deniedAttempts)"
					detail="Turned away by IP allow-lists"
					:loading="!summary"
				/>
				<UsageTile
					class="h-full"
					label="Failed"
					:icon="CircleAlert"
					:value="formatCount(summary?.totals.failed)"
					detail="Allowed, device didn’t answer"
					:loading="!summary"
				/>
				<UsageTile
					class="h-full"
					label="Active now"
					:icon="Activity"
					:value="formatCount(summary?.totals.active)"
					detail="Connections still open"
					:loading="!summary"
				/>
				<a
					href="#cross-org"
					:class="['block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent', summary?.crossOrgSignals ? 'ring-1 ring-inset ring-app-warn/40' : '']"
				>
					<UsageTile
						class="h-full"
						label="Cross-org sources"
						:icon="ShieldAlert"
						:value="formatCount(summary?.crossOrgSignals)"
						detail="Addresses seen in other organizations"
						:loading="!summary"
					/>
				</a>
				<a
					href="#open-tunnels"
					:class="['block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent', summary?.openTunnels ? 'ring-1 ring-inset ring-app-warn/40' : '']"
				>
					<UsageTile
						class="h-full"
						label="Open tunnels"
						:icon="LockOpen"
						:value="formatCount(summary?.openTunnels)"
						detail="No IP allow-list, right now"
						:loading="!summary"
					/>
				</a>
			</div>

			<!-- Cross-organization sources -->
			<AppCard
				id="cross-org"
				flush
				title="Cross-organization sources"
				:description="`Allowed connections to an organization’s tunnels from an address that, in the last ${periodLabel}, had API sessions only in other organizations.`"
				class="scroll-mt-6"
			>
				<div class="flex items-start gap-2.5 border-b border-app-border bg-app-surface-2 px-4 py-3 text-[13px] text-app-text-2">
					<Info
						class="mt-px h-4 w-4 shrink-0 text-app-text-3"
						aria-hidden="true"
					/>
					<p>
						A hit can mean that someone from one organization reached another organization’s tunnel, so check each one.
						Many are benign: several organizations behind one shared NAT, VPN or office address, and operators or users who
						belong to several organizations (sessions in <span class="font-medium text-app-text">Operators</span> count as another organization).
					</p>
				</div>
				<OpEmpty
					v-if="!crossOrg"
					:loading="!crossOrgError"
					:title="crossOrgError ? 'Couldn’t load cross-organization sources' : 'Loading…'"
					:description="crossOrgError ?? undefined"
				/>
				<div
					v-else-if="!crossOrg.length"
					class="flex items-center gap-3 px-4 py-5"
				>
					<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-app-ok-bg text-app-ok">
						<ShieldCheck
							class="h-[18px] w-[18px]"
							aria-hidden="true"
						/>
					</span>
					<div>
						<p class="text-sm font-medium text-app-text">
							No cross-organization sources
						</p>
						<p class="text-[13px] text-app-text-3">
							Every address that used a tunnel in the last {{ periodLabel }} signed in to that tunnel’s organization, or to none.
						</p>
					</div>
				</div>
				<template v-else>
					<div
						v-list-scroll
						class="relative hidden overflow-x-auto md:block"
					>
						<table class="w-full min-w-[860px] border-collapse text-left">
							<caption class="sr-only">
								Cross-organization tunnel sources
							</caption>
							<thead>
								<tr class="bg-app-surface-2">
									<th
										v-for="h in ['Tunnels of', 'Source address', 'Signed in to', 'Connections', 'Seen', '']"
										:key="h"
										scope="col"
										:class="['whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4', h === 'Connections' ? 'text-right' : '']"
									>
										<span :class="h ? '' : 'sr-only'">{{ h || 'Connections list' }}</span>
									</th>
								</tr>
							</thead>
							<tbody>
								<tr
									v-for="x in crossOrg"
									:key="`${x.org}/${x.sourceIp}`"
									class="bg-app-warn-row hover:bg-app-hover [&:last-child>td]:border-b-0"
								>
									<td class="border-b border-app-border-subtle py-3 pl-4 pr-3 align-top text-[13px]">
										<NuxtLink
											:to="orgConsoleLink(x.org, 'tunnels')"
											class="block max-w-[200px] truncate rounded font-medium text-app-text hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
										>{{ x.orgName }}</NuxtLink>
										<span class="block text-xs text-app-text-3">
											{{ x.clientIds.length }} {{ x.clientIds.length === 1 ? 'device' : 'devices' }} · {{ x.tunnelIds.length }} {{ x.tunnelIds.length === 1 ? 'tunnel' : 'tunnels' }}
										</span>
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 align-top font-mono text-[13px] font-medium text-app-text">
										{{ x.sourceIp }}
									</td>
									<td class="border-b border-app-border-subtle px-3 py-3 align-top">
										<div class="flex max-w-[320px] flex-wrap gap-1">
											<component
												:is="o.org === SYSTEM_TENANT ? 'span' : NuxtLink"
												v-for="o in x.otherOrgs"
												:key="o.org"
												:to="o.org === SYSTEM_TENANT ? undefined : orgConsoleLink(o.org)"
												:class="['rounded-md px-2 py-[3px] text-xs font-medium', o.org === SYSTEM_TENANT ? 'bg-app-purple-bg text-app-purple' : 'bg-app-chip text-app-text-2 hover:text-app-link']"
											>
												{{ o.orgName }}
											</component>
										</div>
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right align-top text-[13px] font-semibold tabular-nums text-app-text">
										{{ formatCount(x.connections) }}
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 align-top text-[13px] text-app-text-2">
										<span :title="dateTime(x.lastAt)">{{ timeAgo(x.lastAt) }}</span>
										<span
											v-if="x.firstAt && x.firstAt !== x.lastAt"
											class="block text-xs text-app-text-3"
											:title="dateTime(x.firstAt)"
										>first {{ timeAgo(x.firstAt) }}</span>
									</td>
									<td class="whitespace-nowrap border-b border-app-border-subtle py-3 pl-3 pr-4 text-right align-top">
										<NuxtLink
											:to="operatorActivityLink({ org: x.org, sourceIp: x.sourceIp })"
											class="inline-flex items-center gap-1 rounded text-[13px] font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
										>
											Connections
											<ChevronRight
												class="h-4 w-4"
												aria-hidden="true"
											/>
										</NuxtLink>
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
							v-for="x in crossOrg"
							:key="`${x.org}/${x.sourceIp}`"
							class="flex flex-col gap-1.5 bg-app-warn-row px-4 py-3"
						>
							<div class="flex items-center justify-between gap-3">
								<span class="font-mono text-sm font-medium text-app-text">{{ x.sourceIp }}</span>
								<span class="text-xs text-app-text-3">{{ formatCount(x.connections) }} connections</span>
							</div>
							<p class="text-xs text-app-text-3">
								To <NuxtLink
									:to="orgConsoleLink(x.org, 'tunnels')"
									class="font-medium text-app-text-2 hover:text-app-link"
								>{{ x.orgName }}</NuxtLink>; signed in to {{ x.otherOrgs.map(o => o.orgName).join(', ') || '—' }}
							</p>
							<NuxtLink
								:to="operatorActivityLink({ org: x.org, sourceIp: x.sourceIp })"
								class="text-xs font-medium text-app-link"
							>
								Connections · last {{ timeAgo(x.lastAt) }}
							</NuxtLink>
						</li>
					</ul>
				</template>
			</AppCard>

			<!-- Open tunnels -->
			<AppCard
				id="open-tunnels"
				flush
				title="Open tunnels"
				description="Tunnels with no IP allow-list on connected devices: any address on the internet can use them."
				class="scroll-mt-6"
			>
				<OpEmpty
					v-if="!openTunnels"
					:loading="!openError"
					:title="openError ? 'Couldn’t load open tunnels' : 'Loading…'"
					:description="openError ?? undefined"
				/>
				<OpEmpty
					v-else-if="!openTunnels.length"
					:icon="ShieldCheck"
					title="No open tunnels"
					description="Every tunnel on a connected device has an IP allow-list."
				/>
				<OpenTunnelsTable
					v-else
					:rows="openTunnels"
				/>
			</AppCard>

			<div :class="['grid grid-cols-1 gap-4 xl:grid-cols-5', loading && summary ? 'opacity-60' : '']">
				<!-- Per organization -->
				<AppCard
					flush
					class="xl:col-span-3"
					title="By organization"
					:description="`Organizations with tunnel activity or open tunnels, last ${periodLabel}.`"
				>
					<OpEmpty
						v-if="!summary"
						:loading="!error"
						title="Loading…"
					/>
					<OpEmpty
						v-else-if="!summary.organizations.length"
						:icon="Building2"
						title="No tunnel activity"
						:description="`No organization used a tunnel in the last ${periodLabel}.`"
					/>
					<div
						v-else
						v-list-scroll
						class="relative overflow-x-auto"
					>
						<table class="w-full min-w-[620px] border-collapse text-left">
							<caption class="sr-only">
								Tunnel activity by organization
							</caption>
							<thead>
								<tr class="bg-app-surface-2">
									<th
										v-for="h in ['Organization', 'Allowed', 'Denied', 'Failed', 'Sources', 'Open', 'Last']"
										:key="h"
										scope="col"
										class="whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4 [&:not(:first-child)]:text-right"
									>
										{{ h }}
									</th>
								</tr>
							</thead>
							<tbody>
								<tr
									v-for="o in summary.organizations"
									:key="o.org"
									class="hover:bg-app-hover [&:last-child>td]:border-b-0"
								>
									<td class="border-b border-app-border-subtle py-2.5 pl-4 pr-3 text-[13px]">
										<NuxtLink
											:to="orgConsoleLink(o.org, 'tunnels')"
											class="block max-w-[220px] truncate rounded font-medium text-app-text hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
										>{{ o.orgName }}</NuxtLink>
									</td>
									<td :class="numCell">
										{{ formatCount(o.allowed) }}
									</td>
									<td :class="[numCell, o.deniedAttempts ? 'font-semibold text-app-danger' : 'text-app-text-3']">
										{{ formatCount(o.deniedAttempts) }}
									</td>
									<td :class="[numCell, o.failed ? 'font-semibold text-app-warn' : 'text-app-text-3']">
										{{ formatCount(o.failed) }}
									</td>
									<td :class="numCell">
										{{ formatCount(o.distinctSources) }}
									</td>
									<td :class="[numCell, o.openTunnels ? 'font-semibold text-app-warn' : 'text-app-text-3']">
										{{ formatCount(o.openTunnels) }}
									</td>
									<td
										class="whitespace-nowrap border-b border-app-border-subtle py-2.5 pl-3 pr-4 text-right text-[13px] text-app-text-2"
										:title="dateTime(o.lastAt)"
									>
										{{ o.lastAt ? timeAgo(o.lastAt) : '—' }}
									</td>
								</tr>
							</tbody>
						</table>
					</div>
				</AppCard>

				<!-- Per server -->
				<AppCard
					flush
					class="xl:col-span-2"
					title="By server"
					:description="`Connections each server carried, last ${periodLabel}.`"
				>
					<OpEmpty
						v-if="!summary"
						:loading="!error"
						title="Loading…"
					/>
					<OpEmpty
						v-else-if="!summary.nodes.length"
						:icon="Server"
						title="No tunnel activity"
						description="No server carried a tunnel connection in this period."
					/>
					<div
						v-else
						v-list-scroll
					>
						<table
							class="w-full border-collapse text-left"
						>
							<caption class="sr-only">
								Tunnel connections by server
							</caption>
							<thead>
								<tr class="bg-app-surface-2">
									<th
										v-for="h in ['Server', 'Allowed', 'Denied', 'Failed']"
										:key="h"
										scope="col"
										class="whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4 [&:not(:first-child)]:text-right"
									>
										{{ h }}
									</th>
								</tr>
							</thead>
							<tbody>
								<tr
									v-for="n in summary.nodes"
									:key="n.nodeId"
									class="hover:bg-app-hover [&:last-child>td]:border-b-0"
								>
									<td class="border-b border-app-border-subtle py-2.5 pl-4 pr-3 text-[13px]">
										<NuxtLink
											v-if="n.nodeId"
											:to="serverLink(n.nodeId)"
											class="block max-w-[200px] truncate rounded font-mono text-app-text hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
										>{{ n.nodeId }}</NuxtLink>
										<span
											v-else
											class="text-app-text-3"
										>Unknown server</span>
									</td>
									<td :class="numCell">
										{{ formatCount(n.allowed) }}
									</td>
									<td :class="[numCell, n.deniedAttempts ? 'font-semibold text-app-danger' : 'text-app-text-3']">
										{{ formatCount(n.deniedAttempts) }}
									</td>
									<td :class="[numCell, 'pr-4', n.failed ? 'font-semibold text-app-warn' : 'text-app-text-3']">
										{{ formatCount(n.failed) }}
									</td>
								</tr>
							</tbody>
						</table>
					</div>
				</AppCard>
			</div>

			<!-- Public-port use -->
			<PortUseCard
				id="port-use"
				ref="portUse"
				class="scroll-mt-6"
			/>

			<!-- Recent connections -->
			<TunnelConnectionsCard
				id="connections"
				class="scroll-mt-6"
				title="Recent connections"
				description="Every organization’s tunnel connections, newest first. Kept for 30 days."
				filters
				sync-query
				:per-page="50"
				:org-options="orgOptions"
				:node-options="nodeOptions"
			/>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import {
	Activity, Ban, Building2, ChevronRight, CircleAlert, Info, LockOpen, RefreshCw, Server, ShieldAlert, ShieldCheck, Waypoints,
} from 'lucide-vue-next';
import { NuxtLink } from '#components';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import OpenTunnelsTable from '~/components/operator/console/OpenTunnelsTable.vue';
import PortUseCard from '~/components/operator/console/PortUseCard.vue';
import TunnelConnectionsCard from '~/components/operator/console/TunnelConnectionsCard.vue';
import UsageTile from '~/components/usage/UsageTile.vue';
import { dateTime, orgConsoleLink, timeAgo } from '~/utils/operatorConsole';
import { serverLink } from '~/utils/servers';
import {
	DEFAULT_OPERATOR_DAYS, OPERATOR_PERIODS, SYSTEM_TENANT, operatorActivityLink, operatorPeriod,
	type CrossOrgSource, type OpenTunnel, type OperatorTunnelSummary,
} from '~/utils/tunnelActivity';
import { formatCount } from '~/utils/usage';

definePageMeta({ layout: 'operator' });
useHead({ title: 'Tunnel security' });

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();

const numCell = 'whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-right text-[13px] tabular-nums text-app-text';

const days = ref(operatorPeriod(route.query.days));
const periodLabel = computed(() => (days.value === 1 ? '24 hours' : `${days.value} days`));

const summary = ref<OperatorTunnelSummary | null>(null);
const crossOrg = ref<CrossOrgSource[] | null>(null);
const openTunnels = ref<OpenTunnel[] | null>(null);
const error = ref<string | null>(null);
const crossOrgError = ref<string | null>(null);
const openError = ref<string | null>(null);
const loading = ref(false);

let seq = 0;
const load = async () => {
	const mine = ++seq;
	loading.value = true;
	error.value = null;
	crossOrgError.value = null;
	const d = days.value;
	await Promise.all([
		$api.operator.tunnelSummary(d).then((s) => {
			if (mine === seq) summary.value = s;
		}).catch((e) => {
			if (mine === seq) error.value = `Couldn't load tunnel activity: ${apiErrorMessage(e)}`;
		}),
		$api.operator.tunnelCrossOrg(d).then((x) => {
			if (mine === seq) crossOrg.value = x;
		}).catch((e) => {
			if (mine !== seq) return;
			crossOrg.value = null;
			crossOrgError.value = apiErrorMessage(e);
		}),
	]);
	if (mine === seq) loading.value = false;
};

const loadOpen = async () => {
	openError.value = null;
	try {
		openTunnels.value = await $api.operator.openTunnels();
	}
	catch (e) {
		openTunnels.value = null;
		openError.value = apiErrorMessage(e);
	}
};

const reload = () => {
	load();
	loadOpen();
};
onMounted(reload);

// The port-use card loads itself when it appears; the refresh button reloads it with the rest.
const portUse = ref<InstanceType<typeof PortUseCard> | null>(null);
const refresh = () => {
	reload();
	portUse.value?.reload();
};

const setDays = (v: string | number) => {
	days.value = operatorPeriod(v);
	router.replace({ query: { ...route.query, days: days.value === DEFAULT_OPERATOR_DAYS ? undefined : String(days.value) }, hash: route.hash });
	load();
};

const orgOptions = computed(() => (summary.value?.organizations ?? []).map(o => ({ value: o.org, label: o.orgName })));
const nodeOptions = computed(() => (summary.value?.nodes ?? []).map(n => n.nodeId));
</script>

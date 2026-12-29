<template>
	<!-- One organization's tunnels: its counts from the tunnel security summary, its open tunnels and its connections. -->
	<div class="flex flex-col gap-5">
		<AppCard
			v-if="!tunnelActivity"
			flush
		>
			<OpEmpty
				:icon="Waypoints"
				title="Tunnel activity isn’t recorded on this server"
				description="Tunnel connections are recorded on clusters from the release that added tunnel activity."
			/>
		</AppCard>
		<template v-else>
			<div class="flex flex-wrap items-center justify-between gap-3">
				<h2 class="text-lg font-semibold text-app-text">
					Tunnel activity
				</h2>
				<div class="flex flex-wrap items-center gap-2">
					<NuxtLink
						to="/operator/tunnels"
						class="inline-flex h-8 items-center gap-1 rounded px-1 text-[13px] font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					>
						Tunnel security
						<ChevronRight
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</NuxtLink>
					<OpSegmented
						:model-value="days"
						:options="OPERATOR_PERIODS"
						label="Period"
						size="sm"
						@update:model-value="setDays"
					/>
				</div>
			</div>

			<div
				v-if="error"
				role="alert"
				class="rounded-xl bg-app-danger-bg p-4 text-sm text-app-danger"
			>
				{{ error }}
			</div>

			<div :class="['grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-5', loading && summary ? 'opacity-60' : '']">
				<UsageTile
					label="Connections"
					:icon="Waypoints"
					:value="formatCount(counts?.allowed)"
					:detail="summary ? `From ${formatCount(counts?.distinctSources)} addresses` : undefined"
					:loading="!summary && !error"
				/>
				<UsageTile
					label="Denied attempts"
					:icon="Ban"
					:value="formatCount(counts?.deniedAttempts)"
					detail="Turned away by IP allow-lists"
					:loading="!summary && !error"
				/>
				<UsageTile
					label="Failed"
					:icon="CircleAlert"
					:value="formatCount(counts?.failed)"
					detail="Allowed, device didn’t answer"
					:loading="!summary && !error"
				/>
				<UsageTile
					label="Open tunnels"
					:icon="LockOpen"
					:value="formatCount(counts?.openTunnels ?? openTunnels?.length)"
					detail="No IP allow-list, right now"
					:loading="!summary && !error"
				/>
				<UsageTile
					label="Last connection"
					:icon="Clock"
					:value="counts?.lastAt ? timeAgo(counts.lastAt) : '—'"
					:detail="counts?.lastAt ? dateTime(counts.lastAt) : `None in the last ${days === 1 ? '24 hours' : `${days} days`}`"
					:loading="!summary && !error"
				/>
			</div>

			<AppCard
				v-if="crossOrg.length"
				flush
				title="Cross-organization sources"
				description="Addresses that used this organization’s tunnels but had API sessions only in other organizations. Shared NAT or VPN addresses and people in several organizations cause benign hits."
			>
				<ul
					v-list-scroll
					class="divide-y divide-app-border-subtle"
				>
					<li
						v-for="x in crossOrg"
						:key="x.sourceIp"
						class="flex flex-wrap items-center gap-x-3 gap-y-1 bg-app-warn-row px-4 py-2.5 text-[13px]"
					>
						<ShieldAlert
							class="h-4 w-4 shrink-0 text-app-warn"
							aria-hidden="true"
						/>
						<span class="font-mono font-medium text-app-text">{{ x.sourceIp }}</span>
						<span class="text-app-text-3">signed in to {{ x.otherOrgs.map(o => o.orgName).join(', ') || '—' }}</span>
						<span class="text-app-text-3">· {{ formatCount(x.connections) }} connections · last {{ timeAgo(x.lastAt) }}</span>
						<NuxtLink
							:to="operatorActivityLink({ org: id, sourceIp: x.sourceIp })"
							class="ml-auto font-medium text-app-link hover:underline"
						>
							Connections
						</NuxtLink>
					</li>
				</ul>
			</AppCard>

			<AppCard
				flush
				title="Open tunnels"
				description="This organization’s tunnels with no IP allow-list: any address on the internet can use them."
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
					description="Every tunnel on this organization’s connected devices has an IP allow-list."
				/>
				<OpenTunnelsTable
					v-else
					:rows="openTunnels"
					hide-org
				/>
			</AppCard>

			<TunnelConnectionsCard
				:org="id"
				title="Connections"
				description="This organization’s tunnel connections, newest first."
				filters
				:node-options="nodeOptions"
				:full-list-link="operatorActivityLink({ org: id })"
			/>
		</template>
	</div>
</template>

<script setup lang="ts">
import { Ban, ChevronRight, CircleAlert, Clock, LockOpen, ShieldAlert, ShieldCheck, Waypoints } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import OpenTunnelsTable from '~/components/operator/console/OpenTunnelsTable.vue';
import TunnelConnectionsCard from '~/components/operator/console/TunnelConnectionsCard.vue';
import UsageTile from '~/components/usage/UsageTile.vue';
import { dateTime, timeAgo } from '~/utils/operatorConsole';
import {
	DEFAULT_OPERATOR_DAYS, OPERATOR_PERIODS, operatorActivityLink,
	type CrossOrgSource, type OpenTunnel, type OperatorTunnelSummary,
} from '~/utils/tunnelActivity';
import { formatCount } from '~/utils/usage';

const props = defineProps<{ id: string }>();

const { $api } = useNuxtApp();
const { tunnelActivity } = useCapabilities();

const days = ref(DEFAULT_OPERATOR_DAYS);
const summary = ref<OperatorTunnelSummary | null>(null);
const crossOrg = ref<CrossOrgSource[]>([]);
const openTunnels = ref<OpenTunnel[] | null>(null);
const error = ref<string | null>(null);
const openError = ref<string | null>(null);
const loading = ref(false);

/** This organization's entry; absent when it had no activity and no open tunnels. */
const counts = computed(() => {
	if (!summary.value) return null;
	return summary.value.organizations.find(o => o.org === props.id)
		?? { org: props.id, orgName: props.id, allowed: 0, denied: 0, deniedAttempts: 0, failed: 0, distinctSources: 0, openTunnels: 0, lastAt: null };
});
const nodeOptions = computed(() => (summary.value?.nodes ?? []).map(n => n.nodeId));

let seq = 0;
const load = async () => {
	const mine = ++seq;
	loading.value = true;
	error.value = null;
	try {
		const [s, x] = await Promise.all([
			$api.operator.tunnelSummary(days.value),
			$api.operator.tunnelCrossOrg(days.value).catch(() => [] as CrossOrgSource[]),
		]);
		if (mine !== seq) return;
		summary.value = s;
		crossOrg.value = x.filter(r => r.org === props.id);
	}
	catch (e) {
		if (mine === seq) error.value = `Couldn't load tunnel activity: ${apiErrorMessage(e)}`;
	}
	finally {
		if (mine === seq) loading.value = false;
	}
};

const loadOpen = async () => {
	openError.value = null;
	try {
		openTunnels.value = (await $api.operator.openTunnels()).filter(t => t.org === props.id);
	}
	catch (e) {
		openTunnels.value = null;
		openError.value = apiErrorMessage(e);
	}
};

const setDays = (v: string | number) => {
	days.value = Number(v);
	load();
};

watch([() => props.id, tunnelActivity], () => {
	if (!tunnelActivity.value) return;
	summary.value = null;
	openTunnels.value = null;
	load();
	loadOpen();
}, { immediate: true });
</script>

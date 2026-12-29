<template>
	<!--
		Public ports organizations open and use (GET /operator/port-use), last used first. Loads itself; a server
		without the route (404) shows nothing at all.
	-->
	<AppCard
		v-if="!missing"
		flush
		title="Public-port use"
		description="Ports opened on the servers for tunnels, per organization, and how often they were used. Operators only."
	>
		<OpEmpty
			v-if="!rows"
			:loading="!error"
			:title="error ? 'Couldn’t load public-port use' : 'Loading…'"
			:description="error ?? undefined"
		/>
		<OpEmpty
			v-else-if="!rows.length"
			:icon="Unplug"
			title="No public ports used"
			description="No organization has opened a tunnel on a public port since this was recorded."
		/>
		<div
			v-else
			v-list-scroll
			class="relative overflow-x-auto"
		>
			<table class="w-full min-w-[620px] border-collapse text-left">
				<caption class="sr-only">
					Public-port use by organization, last used first
				</caption>
				<thead>
					<tr class="bg-app-surface-2">
						<th
							v-for="h in HEADERS"
							:key="h"
							scope="col"
							:class="['whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4', NUMERIC.includes(h) ? 'text-right' : '']"
						>
							{{ h }}
						</th>
					</tr>
				</thead>
				<tbody>
					<tr
						v-for="r in rows"
						:key="`${r.org}/${r.protocol}/${r.port}`"
						class="hover:bg-app-hover [&:last-child>td]:border-b-0"
					>
						<td class="border-b border-app-border-subtle py-2.5 pl-4 pr-3 text-[13px]">
							<NuxtLink
								:to="orgConsoleLink(r.org, 'tunnels')"
								class="block max-w-[200px] truncate rounded font-medium text-app-text hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
							>{{ r.orgName }}</NuxtLink>
						</td>
						<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 font-mono text-[13px] text-app-text">
							{{ r.port }}<span class="text-app-text-3">/{{ r.protocol || 'tcp' }}</span>
							<span
								v-if="r.lastScheme"
								class="block font-sans text-xs text-app-text-3"
							>{{ r.lastScheme.toUpperCase() }}</span>
						</td>
						<td :class="numCell">
							{{ formatCount(r.tunnelsOpened) }}
						</td>
						<td :class="numCell">
							{{ formatCount(r.connections) }}
						</td>
						<td class="whitespace-nowrap border-b border-app-border-subtle py-2.5 pl-3 pr-4 text-[13px] text-app-text-2">
							<span :title="dateTime(r.lastUsedAt)">{{ timeAgo(r.lastUsedAt) }}</span>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
	</AppCard>
</template>

<script setup lang="ts">
import { Unplug } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import { httpStatusOf } from '~/utils/apiStatus';
import { dateTime, orgConsoleLink, timeAgo } from '~/utils/operatorConsole';
import type { PortUse } from '~/utils/tunnelActivity';
import { formatCount } from '~/utils/usage';

const HEADERS = ['Organization', 'Port', 'Tunnels opened', 'Connections', 'Last used'];
const NUMERIC = ['Tunnels opened', 'Connections'];
const numCell = 'whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-right text-[13px] tabular-nums text-app-text';

const { $api } = useNuxtApp();
const rows = ref<PortUse[] | null>(null);
const error = ref<string | null>(null);
/** The server doesn't record port use yet. */
const missing = ref(false);

const load = async () => {
	error.value = null;
	try {
		rows.value = await $api.operator.portUse();
	}
	catch (e) {
		rows.value = null;
		if (httpStatusOf(e) === 404) missing.value = true;
		else error.value = apiErrorMessage(e);
	}
};
onMounted(load);

defineExpose({ reload: load });
</script>

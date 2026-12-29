<template>
	<!-- Tunnels with no IP allow-list on connected devices (GET /operator/tunnel-activity/open-tunnels). -->
	<div>
		<div
			v-list-scroll
			class="relative hidden overflow-x-auto md:block"
		>
			<table class="w-full min-w-[720px] border-collapse text-left">
				<caption class="sr-only">
					Tunnels open to any address
				</caption>
				<thead>
					<tr class="bg-app-surface-2">
						<th
							v-for="h in columns"
							:key="h"
							scope="col"
							class="whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4"
						>
							{{ h }}
						</th>
					</tr>
				</thead>
				<tbody>
					<tr
						v-for="t in rows"
						:key="`${t.org}/${t.clientId}/${t.tunnelId}`"
						class="hover:bg-app-hover [&:last-child>td]:border-b-0"
					>
						<td
							v-if="!hideOrg"
							class="border-b border-app-border-subtle py-2.5 pl-4 pr-3 text-[13px]"
						>
							<NuxtLink
								v-if="t.org"
								:to="orgConsoleLink(t.org, 'tunnels')"
								class="block max-w-[200px] truncate rounded font-medium text-app-text hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
							>{{ t.orgName }}</NuxtLink>
						</td>
						<td class="border-b border-app-border-subtle px-3 py-2.5 text-[13px] first:pl-4">
							<span class="block max-w-[220px] truncate font-medium text-app-text">{{ t.clientName || t.clientId }}</span>
							<span
								v-if="t.clientName"
								class="block max-w-[220px] truncate font-mono text-xs text-app-text-3"
							>{{ t.clientId }}</span>
						</td>
						<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px]">
							<span class="font-mono text-app-text">{{ tunnelLabel(t) }}</span>
							<span class="block text-xs text-app-text-3">{{ protocolLabel(t.protocol, t.scheme) }}<template v-if="t.tunnelId"> · tunnel {{ t.tunnelId }}</template></span>
						</td>
						<td class="border-b border-app-border-subtle px-3 py-2.5 text-[13px]">
							<NuxtLink
								v-if="t.nodeId"
								:to="serverLink(t.nodeId)"
								class="font-mono text-xs text-app-text-2 hover:text-app-link hover:underline"
							>{{ t.nodeId }}</NuxtLink>
							<span
								v-else
								class="text-app-text-3"
							>—</span>
						</td>
						<td class="whitespace-nowrap border-b border-app-border-subtle py-2.5 pl-3 pr-4 text-[13px]">
							<OpenToAnyBadge />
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
				v-for="t in rows"
				:key="`${t.org}/${t.clientId}/${t.tunnelId}`"
				class="flex flex-col gap-1 px-4 py-3"
			>
				<span class="truncate text-sm font-medium text-app-text">{{ t.clientName || t.clientId }}</span>
				<span class="font-mono text-xs text-app-text-2">{{ tunnelLabel(t) }} · {{ protocolLabel(t.protocol, t.scheme) }}</span>
				<span class="text-xs text-app-text-3">
					<template v-if="!hideOrg && t.org">
						<NuxtLink
							:to="orgConsoleLink(t.org, 'tunnels')"
							class="hover:text-app-link hover:underline"
						>{{ t.orgName }}</NuxtLink> ·
					</template>
					<span class="font-mono">{{ t.nodeId || '—' }}</span>
				</span>
			</li>
		</ul>
	</div>
</template>

<script setup lang="ts">
import OpenToAnyBadge from '~/components/tunnels/OpenToAnyBadge.vue';
import { orgConsoleLink } from '~/utils/operatorConsole';
import { serverLink } from '~/utils/servers';
import { protocolLabel, tunnelLabel, type OpenTunnel } from '~/utils/tunnelActivity';

const props = withDefaults(defineProps<{ rows: OpenTunnel[]; hideOrg?: boolean }>(), { hideOrg: false });

const columns = computed(() => [...(props.hideOrg ? [] : ['Organization']), 'Device', 'Tunnel', 'Server', 'Allowed from']);
</script>

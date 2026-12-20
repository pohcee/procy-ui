<template>
	<!-- Doors: a table from lg up, cards below. With `deviceId`, each row says what that device does for the door. -->
	<div>
		<div class="hidden overflow-x-auto lg:block">
			<table class="w-full min-w-[760px] border-collapse text-left">
				<caption class="sr-only">
					Local doors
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
						v-for="door in doors"
						:key="door.id"
						class="hover:bg-app-hover [&:last-child>td]:border-b-0"
					>
						<td :class="[tdClass, 'pl-4']">
							<NuxtLink
								:to="doorLink(door.id)"
								class="block max-w-[200px] rounded font-medium text-app-text [overflow-wrap:anywhere] hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
							>
								{{ door.name }}
							</NuxtLink>
						</td>
						<td
							v-if="deviceId"
							:class="[tdClass, 'whitespace-nowrap text-app-text-2']"
						>
							{{ roleOf(door) }}
						</td>
						<td :class="tdClass">
							<span class="block break-all font-mono text-app-text">{{ door.listen }}</span>
							<span class="block text-xs text-app-text-3 [overflow-wrap:anywhere]">on {{ door.entryName }}</span>
						</td>
						<td :class="tdClass">
							<span class="block break-all font-mono text-app-text">{{ door.target }}</span>
							<span class="block text-xs text-app-text-3 [overflow-wrap:anywhere]">from {{ door.exitName }}</span>
						</td>
						<td :class="[tdClass, 'max-w-[360px] pr-4']">
							<DoorStatusPill :door="door" />
							<span
								v-if="doorStatus(door).detail"
								class="mt-1 block text-xs text-app-text-3 [overflow-wrap:anywhere]"
							>{{ doorStatus(door).detail }}</span>
						</td>
					</tr>
				</tbody>
			</table>
		</div>

		<ul class="divide-y divide-app-border-subtle lg:hidden">
			<li
				v-for="door in doors"
				:key="door.id"
				class="flex flex-col gap-2.5 px-4 py-3.5"
			>
				<NuxtLink
					:to="doorLink(door.id)"
					class="flex min-h-[32px] items-center justify-between gap-3 rounded text-sm font-medium text-app-text hover:text-app-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				>
					<span class="min-w-0 [overflow-wrap:anywhere]">{{ door.name }}</span>
					<ChevronRight
						class="h-4 w-4 shrink-0 text-app-text-3"
						aria-hidden="true"
					/>
				</NuxtLink>
				<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
					<template v-if="deviceId">
						<dt class="text-app-text-3">
							This device
						</dt>
						<dd class="text-app-text">
							{{ roleOf(door) }}
						</dd>
					</template>
					<dt class="text-app-text-3">
						Address
					</dt>
					<dd class="min-w-0">
						<span class="break-all font-mono text-app-text">{{ door.listen }}</span>
						<span class="block text-xs text-app-text-3 [overflow-wrap:anywhere]">on {{ door.entryName }}</span>
					</dd>
					<dt class="text-app-text-3">
						Leads to
					</dt>
					<dd class="min-w-0">
						<span class="break-all font-mono text-app-text">{{ door.target }}</span>
						<span class="block text-xs text-app-text-3 [overflow-wrap:anywhere]">from {{ door.exitName }}</span>
					</dd>
				</dl>
				<div>
					<DoorStatusPill :door="door" />
					<p
						v-if="doorStatus(door).detail"
						class="mt-1 text-xs text-app-text-3 [overflow-wrap:anywhere]"
					>
						{{ doorStatus(door).detail }}
					</p>
				</div>
			</li>
		</ul>
	</div>
</template>

<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import { doorStatus, type Door } from '~/utils/doors';

const props = defineProps<{ doors: Door[]; deviceId?: string }>();

const tdClass = 'border-b border-app-border-subtle px-3 py-3 align-top text-[13px]';
const columns = computed(() => ['Name', ...(props.deviceId ? ['This device'] : []), 'Address on the network', 'Leads to', 'Status']);
const roleOf = (door: Door) => (door.entryId === props.deviceId ? 'Entry device' : 'Exit device');
const doorLink = (id: string) => ({ path: '/local-doors', query: { door: id } });
</script>

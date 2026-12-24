<template>
	<!-- Procy in the middle, the devices around it by place, and a line for each connection. Stacked on narrow screens. -->
	<section
		:aria-label="t('Connection map')"
		class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
	>
		<div
			ref="area"
			class="map-area"
		>
			<OpEmpty
				v-if="!devices.length"
				:loading="loading"
				:icon="Monitor"
				:title="loading ? t('Loading devices…') : error || t('No devices yet')"
				:description="loading || error ? undefined : t('Devices show up here once they connect.')"
			/>
			<div
				v-else
				:class="wide ? 'relative' : 'grid grid-cols-1 gap-3 p-3 sm:grid-cols-2'"
				:style="wide ? { height: `${map.height}px` } : undefined"
			>
				<svg
					v-if="wide"
					aria-hidden="true"
					class="absolute inset-0 h-full w-full"
				>
					<g
						v-for="line in map.lines"
						:key="line.key"
						:class="['transition-opacity', line.kind ? KINDS[line.kind].line : 'text-app-border-strong']"
					>
						<path
							:d="line.d"
							:class="line.kind ? 'map-flow' : ''"
							fill="none"
							stroke="currentColor"
							:stroke-width="line.kind ? 2.5 : 1.25"
							stroke-linecap="round"
						/>
						<circle
							:cx="line.x"
							:cy="line.y"
							:r="line.kind ? 4 : 2.5"
							fill="currentColor"
						/>
					</g>
				</svg>

				<!-- The hub comes first for screen readers and on narrow screens: it sums up the rest. -->
				<div
					:class="wide
						? 'absolute z-10 flex w-[200px] -translate-x-1/2 flex-col items-center'
						: 'flex items-center gap-3 px-1 sm:col-span-2'"
					:style="wide ? { left: `${map.hub.x}px`, top: `${map.hub.y - HUB_SIZE / 2}px` } : undefined"
				>
					<div
						:class="['flex shrink-0 flex-col items-center justify-center gap-1.5 bg-[#10161F] text-white', wide ? 'map-hub rounded-[34px]' : 'h-12 w-12 rounded-2xl']"
						:style="wide ? { width: `${HUB_SIZE}px`, height: `${HUB_SIZE}px` } : undefined"
					>
						<img
							src="/favicon.svg"
							alt=""
							:width="wide ? 44 : 32"
							:height="wide ? 44 : 32"
						>
						<span
							v-if="wide"
							class="max-w-[112px] truncate text-[13px] font-semibold"
						>{{ host }}</span>
					</div>
					<p :class="['text-[13px] leading-normal text-app-text-3', wide ? 'mt-5 rounded-lg bg-app-surface-2 px-2 text-center' : '']">
						<strong class="block font-semibold text-app-text">{{ tn('{n} device online', '{n} devices online', online) }}</strong>
						{{ hubText(tunnels.length, drives?.length ?? null) }}
					</p>
				</div>

				<section
					v-for="card in map.cards"
					:key="card.group.key"
					:aria-label="card.group.title"
					:class="['rounded-[14px] border border-app-border bg-app-surface px-1.5', wide ? 'absolute' : 'pb-1.5']"
					:style="wide ? { left: `${card.x}px`, top: `${card.y}px`, width: `${CARD_WIDTH}px`, height: `${card.height}px` } : undefined"
				>
					<div class="flex h-[42px] items-center gap-1.5 px-2.5 text-xs font-medium text-app-text-3">
						<MapPin
							v-if="card.group.located"
							class="h-3.5 w-3.5 shrink-0"
							aria-hidden="true"
						/>
						<h3 class="truncate font-semibold text-app-text-2">
							{{ card.group.title }}
						</h3>
						<span
							v-if="!card.group.continued"
							class="ml-auto shrink-0"
						>{{ t('{online} of {total} online', { online: card.group.online, total: card.group.total }) }}</span>
					</div>
					<ul>
						<li
							v-for="device in card.group.devices"
							:key="device.id"
							class="h-12"
						>
							<button
								type="button"
								:aria-pressed="device.id === modelValue"
								:class="[
									'flex h-11 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent',
									device.id === modelValue ? 'bg-app-chip' : 'hover:bg-app-hover',
								]"
								@click="$emit('update:modelValue', device.id)"
							>
								<span :class="['relative shrink-0', isOnline(device) ? '' : 'opacity-60']">
									<ClientIcon
										:os-full-name="device.os_full_name"
										:os-kernel="device.os_kernel"
										:os-family="device.os_family"
										:os="device.os"
										:tile="30"
										class="block"
									/>
									<span
										aria-hidden="true"
										:class="['absolute -bottom-[3px] -right-[3px] h-[9px] w-[9px] rounded-full ring-2 ring-app-surface', isOnline(device) ? 'bg-[#22C55E]' : 'border-2 border-app-text-4 bg-app-surface']"
									/>
								</span>
								<span :class="['min-w-0 flex-1 truncate font-mono text-[13px] font-medium', isOnline(device) ? 'text-app-text' : 'text-app-text-3']">{{ device.name || device.id }}</span>
								<span
									v-for="link in links.get(device.id)"
									:key="link.kind"
									:class="['shrink-0 rounded-md px-[7px] py-[3px] text-[11px] font-semibold', KINDS[link.kind].badge]"
								>{{ link.label }}{{ link.count > 1 ? ` ×${link.count}` : '' }}</span>
								<span
									v-if="!isOnline(device)"
									class="shrink-0 text-xs text-app-text-3"
								>{{ t('offline') }}</span>
							</button>
						</li>
					</ul>
					<button
						v-if="card.group.expandable"
						type="button"
						:aria-expanded="opened.has(card.group.openKey)"
						class="flex h-11 w-full items-center rounded-[10px] px-2.5 text-[13px] font-medium text-app-link hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent"
						@click="toggle(card.group.openKey)"
					>
						{{ opened.has(card.group.openKey) ? t('Show fewer') : tn('{n} more', '{n} more', card.group.hidden) }}
					</button>
				</section>
			</div>
		</div>
		<ul
			v-if="devices.length"
			:aria-label="t('Colours')"
			class="flex flex-wrap gap-x-[22px] gap-y-2 border-t border-app-border px-[18px] py-3 text-xs text-app-text-3"
		>
			<li
				v-for="entry in legend"
				:key="entry.label"
				class="inline-flex items-center gap-1.5"
			>
				<span
					aria-hidden="true"
					:class="['h-[3px] w-5 rounded-sm bg-current', entry.line]"
				/>
				{{ entry.label }}
			</li>
		</ul>
	</section>
</template>

<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import { MapPin, Monitor } from 'lucide-vue-next';
import ClientIcon from '~/components/device/ClientIcon.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import type { Client, Drive, Tunnel } from '~/types';
import { CARD_WIDTH, HUB_SIZE, MIN_MAP_WIDTH, groupDevices, hubText, layoutMap, linksOf, type LinkKind } from '~/utils/connectionMap';
import { isOnline } from '~/utils/deviceList';
import { t, tn } from '~/utils/i18n';

const props = defineProps<{
	devices: Client[];
	tunnels: Tunnel[];
	/** Null or missing where drives aren't offered. */
	drives?: Drive[] | null;
	/** What the hub is called: the server's host name. */
	host: string;
	loading?: boolean;
	error?: string;
}>();
/** The ID of the selected device. */
defineModel<string | null>({ required: true });

const KINDS: Record<LinkKind, { line: string; badge: string }> = {
	ssh: { line: 'text-app-blue', badge: 'bg-app-blue-bg text-app-blue' },
	rdp: { line: 'text-app-purple', badge: 'bg-app-purple-bg text-app-purple' },
	web: { line: 'text-app-ok', badge: 'bg-app-ok-bg text-app-ok' },
	vnc: { line: 'text-app-warn', badge: 'bg-app-warn-bg text-app-warn' },
	other: { line: 'text-app-text-3', badge: 'bg-app-chip text-app-text-2' },
	drive: { line: 'text-app-teal', badge: 'bg-app-teal-bg text-app-teal' },
};
const kindName = (kind: LinkKind): string =>
	({ ssh: 'SSH', rdp: t('Remote desktop'), web: t('Web'), vnc: 'VNC', other: t('Other port'), drive: t('Drive') })[kind];

const area = ref<HTMLElement | null>(null);
const { width } = useElementSize(area);
const wide = computed(() => width.value >= MIN_MAP_WIDTH);

const opened = ref(new Set<string>());
const toggle = (key: string) => {
	const next = new Set(opened.value);
	if (!next.delete(key)) next.add(key);
	opened.value = next;
};

const links = computed(() => linksOf(props.tunnels, props.drives ?? []));
const groups = computed(() => groupDevices(props.devices, links.value, opened.value));
const map = computed(() => layoutMap(groups.value, width.value, links.value));
const online = computed(() => props.devices.filter(isOnline).length);

// SSH, remote desktop, web and drives always, so that the colours can be learned; the others when there is one.
const legend = computed(() => {
	const used = new Set([...links.value.values()].flat().map(l => l.kind));
	const always: LinkKind[] = ['ssh', 'rdp', 'web', ...(props.drives ? ['drive' as const] : [])];
	return [
		...(Object.keys(KINDS) as LinkKind[])
			.filter(kind => always.includes(kind) || used.has(kind))
			.map(kind => ({ label: kindName(kind), line: KINDS[kind].line })),
		{ label: t('Connected, nothing open'), line: 'text-app-border-strong' },
	];
});
</script>

<style scoped>
.map-area {
	background-color: rgb(var(--app-surface-2));
	background-image: radial-gradient(rgb(var(--app-border)) 1px, transparent 1px);
	background-size: 20px 20px;
}
.map-hub { box-shadow: 0 0 0 8px rgb(var(--app-surface)), 0 0 0 9px rgb(var(--app-border-strong)); }
.map-flow { stroke-dasharray: 6 6; animation: map-flow 1.2s linear infinite; }
@keyframes map-flow { to { stroke-dashoffset: -24; } }
@media (prefers-reduced-motion: reduce) {
	.map-flow { animation: none; }
}
</style>

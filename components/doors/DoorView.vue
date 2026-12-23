<template>
	<!-- One tunnel between devices: its status, the path and what is encrypted on it, its numbers, and what both devices need. -->
	<div class="flex flex-col gap-5">
		<p
			v-if="exitGated"
			class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-4 text-sm text-app-warn"
			role="status"
		>
			{{ DOOR_INTO_GATED }} Review it.
		</p>
		<AppCard>
			<div class="flex flex-col gap-4">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<h2 class="min-w-0 text-lg font-semibold text-app-text [overflow-wrap:anywhere]">
						{{ door.name }}
					</h2>
					<div
						v-if="canChange"
						class="flex flex-wrap items-center gap-2"
					>
						<AppButton
							size="sm"
							:variant="door.enabled ? 'secondary' : 'primary'"
							:disabled="busy"
							@click="$emit('toggle')"
						>
							{{ door.enabled ? 'Turn off' : 'Turn on' }}
						</AppButton>
						<AppButton
							size="sm"
							variant="secondary"
							:disabled="busy"
							@click="$emit('edit')"
						>
							Edit
						</AppButton>
						<AppButton
							size="sm"
							variant="danger"
							:disabled="busy"
							@click="$emit('delete')"
						>
							Delete
						</AppButton>
					</div>
				</div>

				<div
					role="status"
					class="flex flex-col items-start gap-1.5 text-[13px] text-app-text-2"
				>
					<DoorStatusPill :door="door" />
					<p
						v-if="status.detail"
						class="[overflow-wrap:anywhere]"
					>
						{{ status.detail }}
					</p>
					<p
						v-if="status.todo"
						class="[overflow-wrap:anywhere]"
					>
						{{ status.todo }}
					</p>
				</div>

				<DoorPath :door="door" />

				<p class="text-[13px] text-app-text-2">
					{{ DOORS_CLAIM }}
					<a
						:href="`${DOORS_DOCS_URL}#what-this-doesnt-cover`"
						target="_blank"
						rel="noopener"
						class="font-medium text-app-link underline underline-offset-2"
					>What this covers, and what it doesn’t<span class="sr-only"> (opens in a new tab)</span></a>
				</p>

				<dl class="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-app-border-subtle pt-4 text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]">
					<dt class="text-app-text-3">
						Allowed sources
					</dt>
					<dd class="min-w-0 text-app-text">
						<span class="break-words font-mono">{{ door.sources.map(sourceText).join(', ') || '—' }}</span>
						<span class="mt-0.5 block text-app-text-3">If {{ door.entryName }}’s own config has a list too, a machine must be in both.</span>
					</dd>
					<dt class="text-app-text-3">
						Open now
					</dt>
					<dd class="text-app-text">
						{{ formatCount(door.openConnections) }} {{ door.openConnections === 1 ? 'connection' : 'connections' }}
					</dd>
					<dt class="text-app-text-3">
						Today <span class="text-xs">(UTC)</span>
					</dt>
					<dd class="text-app-text">
						{{ formatCount(door.today.connections) }} {{ door.today.connections === 1 ? 'connection' : 'connections' }},
						{{ formatCount(door.today.denied) }} denied, {{ formatCount(door.today.failed) }} failed, {{ formatBytes(door.today.bytes) }}
						<NuxtLink
							v-if="tunnelActivity"
							:to="activityLink(door.entryId, door.id)"
							class="ml-1 inline-block font-medium text-app-link underline underline-offset-2"
						>
							Show activity
						</NuxtLink>
					</dd>
				</dl>
			</div>
		</AppCard>

		<AppCard>
			<h2>
				<button
					type="button"
					:aria-expanded="setupOpen"
					:aria-controls="`${uid}-setup`"
					class="flex w-full items-center justify-between gap-3 rounded text-left text-[15px] font-semibold text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-app-accent"
					@click="setupOpen = !setupOpen"
				>
					Set up both devices
					<ChevronDown
						:class="['h-4 w-4 shrink-0 text-app-text-3 transition-transform', setupOpen ? 'rotate-180' : '']"
						aria-hidden="true"
					/>
				</button>
			</h2>
			<div
				v-if="setupOpen"
				:id="`${uid}-setup`"
				class="mt-3 flex flex-col gap-4"
			>
				<p
					v-if="edited"
					role="status"
					class="rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
				>
					You changed this tunnel. Replace its old lines in the config of both devices with the lines below, and restart both Procy clients.
				</p>
				<p class="text-[13px] text-app-text-2">
					Procy can’t change these files. The tunnel works only when both devices have it in their own config, each with the key of the
					other device. If the file can’t be read after your change, the Procy client doesn’t start, so make sure you can reach the device without Procy. <template v-if="door.status !== 'listening'">
						The status above updates by itself.
					</template>
				</p>
				<div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
					<DoorDeviceSetup
						:key="`entry-${door.entryId}`"
						role="entry"
						:door="door"
						:os="osKind(entry)"
						:version="entry?.version ?? ''"
					/>
					<DoorDeviceSetup
						:key="`exit-${door.exitId}`"
						role="exit"
						:door="door"
						:os="osKind(exit)"
						:version="exit?.version ?? ''"
					/>
				</div>
			</div>
		</AppCard>
	</div>
</template>

<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next';
import DoorDeviceSetup from '~/components/doors/DoorDeviceSetup.vue';
import DoorPath from '~/components/doors/DoorPath.vue';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import { DOORS_CLAIM, DOORS_DOCS_URL, doorStatus, osKind, sourceText, type Door } from '~/utils/doors';
import { DOOR_INTO_GATED, leadsIntoGated } from '~/utils/accessRequests';
import type { Client } from '~/types';
import { activityLink } from '~/utils/tunnelActivity';
import { formatBytes, formatCount } from '~/utils/usage';

/**
 * `edited`: something that is also in the devices' configs was just changed here. `entry`, `exit`: the two devices, as far
 * as they are known.
 */
const props = defineProps<{ door: Door; canChange: boolean; busy: boolean; edited: boolean; entry?: Client; exit?: Client }>();
defineEmits<{ (e: 'toggle' | 'edit' | 'delete'): void }>();

const uid = useId();
const { tunnelActivity } = useCapabilities();
const status = computed(() => doorStatus(props.door));
// Access requests: the exit device needs approval, and the tunnel doesn't ask for it.
const access = useAccessRequests();
const exitGated = computed(() => access.enabled.value && leadsIntoGated(props.door.exitId, access.devices.value));

// Open while there is something to set up. It stays open when the tunnel starts to work, so that nothing jumps.
const setupOpen = ref(props.door.status === 'listening' ? !!props.door.statusDetail : props.door.status !== 'disabled');
watch(() => props.edited, (edited) => {
	if (edited) setupOpen.value = true;
}, { immediate: true });
</script>

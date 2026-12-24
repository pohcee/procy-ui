<!--
	After a device group started to need approved access requests: the public ports the server closed on its devices,
	and the tunnels between devices into them, which keep working.
-->
<template>
	<div
		class="flex gap-3 rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-4 text-sm text-app-warn"
		role="alert"
	>
		<div class="min-w-0 flex-1">
			<template v-if="list.length">
				<p class="font-medium">
					{{ t('Public ports closed on devices of {group}', { group: groupId }) }}
				</p>
				<p class="mt-1">
					{{ t('These ports let anyone in their ACL in without an approved request. They are closed now, and new public ports to these devices are refused. Use procy forward or the browser instead.') }}
				</p>
				<ul class="mt-2 list-disc pl-5">
					<li
						v-for="c in list"
						:key="`${c.client_id}-${c.tunnel_id}`"
					>
						<AppRich :text="t('{device}: port {port}', { device: c.client_name || c.client_id })">
							<template #port>
								<span class="font-mono">{{ c.port }}</span>
							</template>
						</AppRich>
					</li>
				</ul>
			</template>
			<template v-if="doors.length">
				<p
					class="font-medium"
					:class="{ 'mt-3': list.length }"
				>
					{{ t('Tunnels between devices still open') }}
				</p>
				<p class="mt-1">
					{{ doorWarning(doors) }}
				</p>
				<ul class="mt-2 list-disc pl-5">
					<li
						v-for="d in doors"
						:key="d.id"
					>
						<NuxtLink
							:to="`/tunnels/${encodeURIComponent(d.id)}`"
							class="underline"
						>
							{{ d.name || d.id }}
						</NuxtLink>
					</li>
				</ul>
			</template>
		</div>
		<button
			type="button"
			:aria-label="t('Dismiss')"
			class="-m-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-app-hover"
			@click="emit('dismiss')"
		>
			<X
				class="h-4 w-4"
				aria-hidden="true"
			/>
		</button>
	</div>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import { t } from '~/utils/i18n';
import { doorWarning, type ClosedPublicTunnel, type DoorInto } from '~/utils/accessRequests';

defineProps<{ groupId: string; list: ClosedPublicTunnel[]; doors: DoorInto[] }>();
const emit = defineEmits<{ (e: 'dismiss'): void }>();
</script>

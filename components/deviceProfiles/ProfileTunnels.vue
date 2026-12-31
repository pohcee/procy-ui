<template>
	<!-- The tunnels between devices of a profile: a list to add to, change and remove from. Saved with the profile. -->
	<div class="flex flex-col gap-3">
		<ul
			v-if="tunnels.length"
			v-list-scroll
			class="flex flex-col divide-y divide-app-border-subtle rounded-xl border border-app-border"
		>
			<li
				v-for="(x, i) in tunnels"
				:key="x.id ?? `new-${i}`"
				class="flex items-start justify-between gap-3 p-3"
			>
				<div class="min-w-0">
					<p class="text-sm font-semibold text-app-text [overflow-wrap:anywhere]">
						{{ x.name }}
						<span
							v-if="!x.enabled"
							class="ml-1 rounded-md bg-app-chip px-1.5 py-0.5 text-xs font-medium text-app-text-2"
						>{{ t('Turned off') }}</span>
					</p>
					<p class="mt-0.5 text-[13px] text-app-text-2 [overflow-wrap:anywhere]">
						{{ tunnelText(x, x.client_ids.map(nameOf)) }}<template v-if="x.path && x.path !== 'relay'">
							· {{ pathLabel(x.path) }}
						</template>
					</p>
				</div>
				<div class="flex flex-none gap-1">
					<button
						type="button"
						class="icon"
						:disabled="disabled"
						:aria-label="t('Edit {name}', { name: x.name })"
						@click="open(i)"
					>
						<Pencil
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
					<button
						type="button"
						class="icon"
						:disabled="disabled"
						:aria-label="t('Remove {name}', { name: x.name })"
						@click="tunnels = tunnels.filter((_, j) => j !== i)"
					>
						<Trash2
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
				</div>
			</li>
		</ul>
		<div v-if="tunnels.length < MAX_PROFILE_TUNNELS">
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="disabled"
				@click="open(-1)"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add tunnel') }}
			</AppButton>
		</div>
		<p
			v-if="removed"
			role="status"
			class="rounded-[10px] bg-app-warn-bg p-3 text-[13px] text-app-warn"
		>
			{{ t('Saving deletes the removed tunnels on every device of this profile and ends their connections.') }}
		</p>
		<ProfileTunnelForm
			v-model="formOpen"
			:tunnel="tunnels[editing] ?? null"
			:devices="devices"
			:devices-loading="devicesLoading"
			@done="take"
		/>
	</div>
</template>

<script setup lang="ts">
import { Pencil, Plus, Trash2 } from 'lucide-vue-next';
import ProfileTunnelForm from '~/components/deviceProfiles/ProfileTunnelForm.vue';
import type { Client } from '~/types';
import { pathLabel } from '~/utils/direct';
import { t } from '~/utils/i18n';
import { MAX_PROFILE_TUNNELS, tunnelText, type ProfileTunnel } from '~/utils/profileTunnels';

/** `saved`: the ids of the tunnels the profile has on the server. */
const props = defineProps<{ devices: Client[]; devicesLoading: boolean; saved: string[]; disabled?: boolean }>();
const tunnels = defineModel<ProfileTunnel[]>({ required: true });

const nameOf = (id: string) => props.devices.find(d => d.id === id)?.name || id;
const removed = computed(() => props.saved.some(id => !tunnels.value.some(x => x.id === id)));

const formOpen = ref(false);
const editing = ref(-1);
const open = (i: number) => {
	editing.value = i;
	formOpen.value = true;
};
const take = (x: ProfileTunnel) => {
	tunnels.value = editing.value < 0 ? [...tunnels.value, x] : tunnels.value.map((old, i) => (i === editing.value ? x : old));
};
</script>

<style scoped>
@reference "~/assets/css/tailwind.css";

.icon {
	@apply inline-flex h-9 w-9 items-center justify-center rounded-md text-app-text-3 hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent disabled:opacity-40;
}
</style>

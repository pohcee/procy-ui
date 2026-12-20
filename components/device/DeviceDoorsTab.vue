<template>
	<!-- The local doors that start or end at this device. -->
	<AppCard flush>
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-app-border px-4 py-3.5">
			<div class="min-w-0">
				<h2 class="flex items-center gap-2 text-[15px] font-semibold text-app-text">
					Local doors <BetaChip />
				</h2>
				<p class="mt-1 text-[13px] text-app-text-3">
					Doors where this device is the entry device or the exit device.
				</p>
			</div>
			<AppButton
				size="sm"
				variant="secondary"
				to="/local-doors"
			>
				All doors
			</AppButton>
		</div>
		<div
			v-if="error"
			role="alert"
			class="m-4 rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
			<button
				type="button"
				class="font-semibold underline"
				@click="load"
			>
				Try again
			</button>
		</div>
		<OpEmpty
			v-else-if="!doors"
			loading
			title="Loading doors…"
		/>
		<OpEmpty
			v-else-if="!doors.length"
			:icon="DoorOpen"
			:title="`No doors on ${deviceName}`"
			description="A door gives a machine on one network an address that leads to one service on another. It needs two devices: the entry device near the machine, and the exit device near the service."
		>
			<AppButton
				v-if="isAdmin"
				:to="`/local-doors?new=${encodeURIComponent(id)}`"
			>
				New door
			</AppButton>
		</OpEmpty>
		<DoorsTable
			v-else
			:doors="doors"
			:device-id="id"
		/>
	</AppCard>
</template>

<script setup lang="ts">
import { DoorOpen } from 'lucide-vue-next';
import BetaChip from '~/components/doors/BetaChip.vue';
import DoorsTable from '~/components/doors/DoorsTable.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import type { Door } from '~/utils/doors';

const props = defineProps<{ id: string; deviceName: string }>();

const { $api } = useNuxtApp();
const { isAdmin } = useIsAdmin();
const doors = ref<Door[] | null>(null);
const error = ref('');

const load = async () => {
	error.value = '';
	try {
		doors.value = await $api.doors.list(props.id);
	}
	catch (e) {
		error.value = `Couldn’t load the doors of this device: ${apiErrorMessage(e)}.`;
	}
};
void load();
</script>

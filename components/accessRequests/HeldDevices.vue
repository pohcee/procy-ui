<!--
	Devices that no longer match a client group that needs approval, by what they report about themselves, and still
	need approval under it until an administrator releases them. In the client group editor (by device) and on the
	device page (by group); administrators only.
-->
<template>
	<div
		v-if="items.length"
		class="flex flex-col gap-2 rounded-lg border border-app-warn/40 bg-app-warn-bg/40 p-3"
	>
		<p class="flex items-center gap-2 text-[13px] font-medium text-app-text">
			<ShieldAlert
				class="h-4 w-4 shrink-0 text-app-warn"
				aria-hidden="true"
			/>
			{{ by === 'device' ? 'Devices that no longer match this group, still need approval' : 'No longer matches the group, still needs approval' }}
		</p>
		<ul class="flex flex-col gap-2">
			<li
				v-for="h in items"
				:key="`${h.group_id}/${h.client_id}`"
				class="flex flex-wrap items-start justify-between gap-3"
			>
				<p class="min-w-0 text-[13px] text-app-text-3">
					<template v-if="by === 'device'">
						<span class="font-medium text-app-text-2">{{ h.client_name || h.client_id }}</span>
						<span v-if="!h.client_name"> (no longer exists)</span>
						· since {{ formatDate(h.left_at) }}.
					</template>
					<template v-else>
						{{ heldNote(h.group_id, h.via_auth) }}
					</template>
				</p>
				<AppButton
					variant="secondary"
					size="sm"
					:disabled="busy !== ''"
					:aria-label="`Release ${h.client_name || h.client_id} from ${h.group_id}`"
					@click="release(h)"
				>
					{{ busy === `${h.group_id}/${h.client_id}` ? 'Releasing…' : 'Release' }}
				</AppButton>
			</li>
		</ul>
		<p
			v-if="error"
			role="alert"
			class="text-[13px] text-app-danger"
		>
			{{ error }}
		</p>
	</div>
</template>

<script setup lang="ts">
import { ShieldAlert } from 'lucide-vue-next';
import { heldNote, type HeldDevice } from '~/utils/accessRequests';

defineProps<{ items: HeldDevice[]; by: 'device' | 'group' }>();

const access = useAccessRequests();
const busy = ref('');
const error = ref('');

const formatDate = (s: string) => {
	const d = new Date(s);
	return Number.isNaN(d.getTime()) ? 'recently' : d.toLocaleString();
};

const release = async (h: HeldDevice) => {
	busy.value = `${h.group_id}/${h.client_id}`;
	error.value = '';
	try {
		await access.release(h.group_id, h.client_id);
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		busy.value = '';
	}
};
</script>

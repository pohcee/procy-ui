<!--
	Devices that no longer match a client group that needs approval, by what they report about themselves, or that are
	held through the credential of a device in it, and still need approval under it until an administrator releases
	them (those of one credential together, in the group editor). In the client group editor (by device) and on the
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
			{{ by === 'device' ? 'Devices that no longer match this group and still need approval' : 'No longer matches the group and still needs approval' }}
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
		<div
			v-for="c in credentials"
			:key="`${c.group_id}/${c.client_auth_id}`"
			class="flex flex-wrap items-center justify-between gap-3"
		>
			<p class="min-w-0 text-[13px] text-app-text-3">
				{{ c.items.length }} devices held through the credential
				<span class="font-medium text-app-text-2">{{ c.client_auth_id }}</span>.
			</p>
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="busy !== ''"
				:aria-label="`Release the ${c.items.length} devices held through ${c.client_auth_id} from ${c.group_id}`"
				@click="releaseAll(c)"
			>
				{{ busy === `credential:${c.group_id}/${c.client_auth_id}` ? 'Releasing…' : 'Release all' }}
			</AppButton>
		</div>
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
import { heldByCredential, heldNote, type HeldCredential, type HeldDevice } from '~/utils/accessRequests';

const props = defineProps<{ items: HeldDevice[]; by: 'device' | 'group' }>();

// in the group editor, the devices held through one credential, to release together
const credentials = computed(() => (props.by === 'device' ? heldByCredential(props.items) : []));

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

const releaseAll = async (c: HeldCredential) => {
	busy.value = `credential:${c.group_id}/${c.client_auth_id}`;
	error.value = '';
	try {
		for (const h of c.items) {
			await access.release(h.group_id, h.client_id);
		}
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		busy.value = '';
	}
};
</script>

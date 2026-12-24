<template>
	<!--
		Confirms and runs deleting one or more devices. The server only deletes offline
		devices; a deleted device comes back when its client connects again, unless its
		client credentials are revoked as well (optional, when the server allows it).
	-->
	<OpDialog
		:model-value="modelValue"
		:title="title"
		size="md"
		@update:model-value="close"
	>
		<div class="flex flex-col gap-3.5 text-sm text-app-text-2">
			<p v-if="deletable.length">
				{{ tn('This removes the device and its details from this server.', 'This removes {n} devices and their details from this server.', deletable.length) }}
			</p>
			<ul
				v-if="deletable.length"
				class="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto"
				:aria-label="t('Devices to delete')"
			>
				<li
					v-for="d in deletable"
					:key="d.id"
					class="rounded-md bg-app-chip px-2 py-[3px] font-mono text-xs text-app-text"
				>
					{{ d.name || d.id }}
				</li>
			</ul>
			<template v-if="effects.deleted.length">
				<p>
					{{ tn('Also deletes this tunnel between devices, which has no other entry or exit device:', 'Also deletes these {n} tunnels between devices, which have no other entry or exit device:', effects.deleted.length) }}
				</p>
				<ul
					class="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto"
					:aria-label="t('Tunnels between devices to delete')"
				>
					<li
						v-for="d in effects.deleted"
						:key="d.id"
						class="rounded-md bg-app-chip px-2 py-[3px] text-xs text-app-text"
					>
						{{ d.name }}
					</li>
				</ul>
			</template>
			<template v-if="effects.reduced.length">
				<p>
					{{ tn('This tunnel between devices keeps working through its other devices:', 'These {n} tunnels between devices keep working through their other devices:', effects.reduced.length) }}
				</p>
				<ul
					class="flex max-h-32 flex-col gap-1 overflow-y-auto"
					:aria-label="t('Tunnels between devices that keep working')"
				>
					<li
						v-for="r in effects.reduced"
						:key="r.door.id"
						class="text-[13px]"
					>
						<span class="text-app-text">{{ r.door.name }}</span>
						<span
							v-if="reducedText(r)"
							class="text-app-text-3"
						> · {{ reducedText(r) }}</span>
					</li>
				</ul>
			</template>
			<p
				v-if="doors"
				class="text-[13px] text-app-text-3"
			>
				{{ DELETION_UNSEEN_NOTE }}
			</p>
			<p
				v-if="online.length"
				class="rounded-lg bg-app-warn-bg px-3 py-2 text-[13px] text-app-warn"
			>
				<template v-if="deletable.length">
					{{ tn('{n} selected device is online and will be kept.', '{n} selected devices are online and will be kept.', online.length) }}
				</template>
				<template v-else>
					{{ tn('This device is online. Only offline devices can be deleted: stop or uninstall the client first.', 'These devices are online. Only offline devices can be deleted: stop or uninstall the client first.', online.length) }}
				</template>
			</p>
			<template v-if="deletable.length">
				<OpCheckbox
					v-if="canRevoke"
					v-model="revoke"
				>
					<AppRich :text="revokeText">
						<template #ids>
							<span class="font-mono text-xs">({{ credentialIds.join(', ') }})</span>
						</template>
					</AppRich>
				</OpCheckbox>
				<p
					v-if="canRevoke && revoke"
					class="text-[13px] text-app-text-3"
				>
					{{ t('Credentials still used by other devices are kept.') }}
				</p>
				<p
					v-if="!canRevoke || !revoke"
					class="text-[13px] text-app-text-3"
				>
					{{ deletable.length === 1 ? t('If the client connects again, the device reappears in the list.') : t('If a client connects again, the device reappears in the list.') }}
				</p>
			</template>
		</div>
		<template #footer>
			<div class="ml-auto flex gap-2.5">
				<AppButton
					variant="secondary"
					size="sm"
					:disabled="busy"
					@click="close"
				>
					{{ deletable.length ? t('Cancel') : t('Close') }}
				</AppButton>
				<AppButton
					v-if="deletable.length"
					variant="danger"
					size="sm"
					:disabled="busy"
					@click="run"
				>
					<Trash2
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ busy ? t('Deleting…') : deletable.length === 1 ? t('Delete device') : t('Delete {n} devices', { n: deletable.length }) }}
				</AppButton>
			</div>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import { t, tn } from '~/utils/i18n';
import { Trash2 } from 'lucide-vue-next';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import OpDialog from '~/components/operate/OpDialog.vue';
import { apiErrorMessage } from '~/utils/apiError';
import { credentialIdsOf, deletionSummary, splitForDeletion, type DeletionResult } from '~/utils/deviceDelete';
import { DELETION_UNSEEN_NOTE, deviceDeletionEffects, listNames, type Door, type DoorReduced } from '~/utils/doors';
import type { Client } from '~/types';

const props = defineProps<{
	modelValue: boolean;
	devices: Client[];
}>();
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	/** IDs of the devices that were deleted. */
	(e: 'deleted', ids: string[]): void;
}>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const statusStore = useStatusStore();

const busy = ref(false);
const revoke = ref(false);

const split = computed(() => splitForDeletion(props.devices));
const deletable = computed(() => split.value.deletable);
const online = computed(() => split.value.online);
const credentialIds = computed(() => credentialIdsOf(deletable.value));
/** Revoking needs writable client credentials on the server (and admin rights, checked by the server). */
const canRevoke = computed(() => credentialIds.value.length > 0
	&& statusStore.status?.clients_auth_mode === 'Read Write');

/** The tunnels between devices; null until loaded, or when the server has none or they can't be read (deleting goes on). */
const doors = ref<Door[] | null>(null);
let doorsLoad = 0;
const effects = computed(() => deviceDeletionEffects(doors.value ?? [], deletable.value.map(d => d.id)));

/** Which devices a tunnel loses when several are deleted, and which device becomes first. */
function reducedText(r: DoorReduced): string {
	const parts: string[] = [];
	if (deletable.value.length > 1) parts.push(t('without {devices}', { devices: listNames(r.removed) }));
	for (const m of r.movedUp) {
		parts.push(m.role === 'entry'
			? t('{device} becomes the first entry device', { device: m.name })
			: t('{device} becomes the first exit device', { device: m.name }));
	}
	return parts.join('; ');
}

async function loadDoors() {
	const token = ++doorsLoad;
	doors.value = null;
	if (!deletable.value.length) return;
	try {
		const list = await $api.doors.list();
		if (token === doorsLoad) doors.value = list;
	}
	catch {
		// No tunnels between devices on this server (404), or they can't be read: the dialog says nothing about them.
	}
}

const title = computed(() => {
	const n = props.devices.length;
	const name = String(props.devices[0]?.name || props.devices[0]?.id);
	if (!deletable.value.length) return n === 1 ? t('Can\'t delete {device}', { device: name }) : t('Can\'t delete these devices');
	if (n === 1) return t('Delete {device}?', { device: name });
	return t('Delete {n} devices?', { n });
});

/** The revoke choice; {ids} is a slot. Several credentials go with several devices. */
const revokeText = computed(() => {
	if (credentialIds.value.length === 1) {
		return deletable.value.length === 1
			? t('Also revoke its client credentials {ids} so it can\'t connect again')
			: t('Also revoke its client credentials {ids} so they can\'t connect again');
	}
	return deletable.value.length === 1
		? t('Also revoke their client credentials {ids} so it can\'t connect again')
		: t('Also revoke their client credentials {ids} so they can\'t connect again');
});

watch(() => props.modelValue, (open) => {
	if (!open) return;
	revoke.value = false;
	loadDoors();
	if (!statusStore.status) statusStore.loadStatus().catch(() => {});
});

function close() {
	if (busy.value) return;
	emit('update:modelValue', false);
}

async function run() {
	busy.value = true;
	const result: DeletionResult = { deleted: [], failed: [], revoked: [], credentialsKept: [] };
	const errors: string[] = [];
	for (const device of deletable.value) {
		try {
			await $api.clients.delete(device.id);
			result.deleted.push(device.id);
		}
		catch (e) {
			result.failed.push(device.id);
			errors.push(`${device.name || device.id}: ${apiErrorMessage(e)}`);
		}
	}
	if (revoke.value && canRevoke.value) {
		const deletedSet = new Set(result.deleted);
		const ids = credentialIdsOf(deletable.value.filter(d => deletedSet.has(d.id)));
		for (const id of ids) {
			try {
				// Without force the server refuses credentials other devices still use.
				await $api.clientAuth.delete(id, false);
				result.revoked.push(id);
			}
			catch {
				result.credentialsKept.push(id);
			}
		}
	}
	busy.value = false;
	if (errors.length) console.error('Device deletion errors:', errors);
	const summary = deletionSummary(result);
	snackbar.add({ type: summary.type, text: errors.length === 1 && !result.deleted.length ? `${summary.text}: ${errors[0]}` : summary.text });
	if (result.deleted.length) emit('deleted', result.deleted);
	emit('update:modelValue', false);
}
</script>

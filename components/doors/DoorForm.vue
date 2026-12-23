<template>
	<!-- A new tunnel between devices, or a change to one (`door`). -->
	<OpDialog
		:model-value="modelValue"
		:title="door ? 'Edit tunnel between devices' : 'New tunnel between devices'"
		description="A machine on the entry device’s network connects to the entry device. The exit device connects to the target."
		as-form
		novalidate
		@update:model-value="close"
		@submit="save"
	>
		<div
			ref="fields"
			class="flex flex-col gap-5"
		>
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
			<div
				v-if="fixed && !door"
				class="flex flex-col gap-1.5"
			>
				<p class="text-[13px] font-medium text-app-text-2 [overflow-wrap:anywhere]">
					<span class="font-mono">{{ fixed.name || fixed.id }}</span> is the
				</p>
				<OpSegmented
					v-model="role"
					block
					:label="`What ${fixed.name || fixed.id} is in this tunnel`"
					:options="ROLES"
				/>
				<p class="text-xs text-app-text-3">
					{{ role === 'exit' ? 'It connects to the service.' : role === 'entry' ? 'Machines on its network connect to it.' : 'This device isn’t part of the tunnel now.' }}
				</p>
			</div>
			<OpField
				label="Name"
				:for-id="`${uid}-name`"
				:error="errors.name"
			>
				<OpInput
					:id="`${uid}-name`"
					v-model="form.name"
					placeholder="e.g. Warehouse to ERP"
					:invalid="!!errors.name"
					v-bind="described('name')"
				/>
			</OpField>

			<fieldset class="flex min-w-0 flex-col gap-4 rounded-xl border border-app-border p-4">
				<legend class="px-1 text-sm font-semibold text-app-text">
					Entry: where machines connect
				</legend>
				<DoorDevicesField
					role="entry"
					:ids="entryIds"
					:devices="devices"
					:loading="devicesLoading"
					:other="exitIds"
					:first-id="`${uid}-entryId`"
					:can-add="doorMembers"
					:help="entryIds.length > 1 ? 'Devices on the same network as the machines. Each one listens on the address below.' : 'A device on the same network as the machines.'"
					:first-error="errors.entryId"
					:list-error="errors.moreEntryIds"
					@update:ids="setDevicesInForm(form, 'entry', $event)"
				/>
				<p
					v-if="entryIds.length > 1"
					class="rounded-[10px] bg-app-surface-2 p-3 text-[13px] text-app-text-2"
				>
					{{ DOORS_SHARED_ADDRESS_NOTE }}
					<a
						:href="DOORS_FAILOVER_DOCS_URL"
						target="_blank"
						rel="noopener"
						class="font-medium text-app-link underline underline-offset-2"
					>How failover works<span class="sr-only"> (opens in a new tab)</span></a>
				</p>
				<div class="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-3">
					<OpField
						label="Address"
						:for-id="`${uid}-listenHost`"
						:error="errors.listenHost"
						:help="listenHelp"
					>
						<OpInput
							:id="`${uid}-listenHost`"
							v-model="form.listenHost"
							mono
							placeholder="192.0.2.20"
							autocapitalize="none"
							spellcheck="false"
							:invalid="!!errors.listenHost"
							v-bind="described('listenHost', true)"
							@change="split('listenHost', 'listenPort')"
						/>
					</OpField>
					<OpField
						label="Port"
						:for-id="`${uid}-listenPort`"
						:error="errors.listenPort"
					>
						<OpInput
							:id="`${uid}-listenPort`"
							v-model="form.listenPort"
							mono
							inputmode="numeric"
							placeholder="11112"
							:invalid="!!errors.listenPort"
							v-bind="described('listenPort')"
						/>
					</OpField>
				</div>
				<div
					v-if="suggestions.length"
					class="-mt-2 flex flex-wrap items-center gap-2 text-xs text-app-text-3"
				>
					<span>This device has:</span>
					<button
						v-for="ip in suggestions"
						:key="ip"
						type="button"
						class="inline-flex min-h-[32px] items-center rounded-md border border-app-border-strong px-2 font-mono text-app-text hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
						:aria-label="`Use the address ${ip}`"
						@click="form.listenHost = ip"
					>
						{{ ip }}
					</button>
				</div>
				<OpField
					label="Allowed sources"
					:for-id="`${uid}-sources`"
					help="The machines that may connect. One address or range per line."
					:error="errors.sources"
				>
					<textarea
						:id="`${uid}-sources`"
						v-model="form.sources"
						rows="3"
						placeholder="192.0.2.31"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						:aria-invalid="!!errors.sources || undefined"
						v-bind="described('sources', true)"
						:class="[
							'w-full min-w-0 rounded-[10px] border bg-app-surface-2 px-3 py-2.5 font-mono text-[13px] text-app-text placeholder:text-app-text-4',
							'focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25',
							errors.sources ? 'border-app-danger' : 'border-app-border-strong',
						]"
					/>
				</OpField>
				<div class="-mt-2 flex flex-col items-start gap-1.5">
					<AppButton
						size="sm"
						variant="secondary"
						:disabled="!network"
						@click="allowNetwork"
					>
						{{ isLoopback(form.listenHost) ? 'Any program on this device' : 'Anyone on this network' }}
					</AppButton>
					<p
						role="status"
						class="text-xs text-app-text-3"
					>
						{{ networkNote }}
					</p>
				</div>
			</fieldset>

			<fieldset class="flex min-w-0 flex-col gap-4 rounded-xl border border-app-border p-4">
				<legend class="px-1 text-sm font-semibold text-app-text">
					Exit: where the tunnel leads
				</legend>
				<DoorDevicesField
					role="exit"
					:ids="exitIds"
					:devices="devices"
					:loading="devicesLoading"
					:other="entryIds"
					:first-id="`${uid}-exitId`"
					:can-add="doorMembers"
					:help="exitIds.length > 1 ? 'Devices that can reach the service. New connections go to the first one that works.' : 'A device that can reach the service. Best is the machine that runs the service.'"
					:first-error="errors.exitId"
					:list-error="errors.moreExitIds"
					@update:ids="setDevicesInForm(form, 'exit', $event)"
				/>
				<p
					v-if="exitGated"
					class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-3 text-sm text-app-warn"
					role="status"
				>
					{{ DOOR_INTO_GATED }}
				</p>
				<div class="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-3">
					<OpField
						label="Target"
						:for-id="`${uid}-targetHost`"
						help="As the exit device reaches it. 127.0.0.1 is the exit device itself."
						:error="errors.targetHost"
					>
						<OpInput
							:id="`${uid}-targetHost`"
							v-model="form.targetHost"
							mono
							placeholder="127.0.0.1"
							autocapitalize="none"
							spellcheck="false"
							:invalid="!!errors.targetHost"
							v-bind="described('targetHost', true)"
							@change="split('targetHost', 'targetPort')"
						/>
					</OpField>
					<OpField
						label="Port"
						:for-id="`${uid}-targetPort`"
						:error="errors.targetPort"
					>
						<OpInput
							:id="`${uid}-targetPort`"
							v-model="form.targetPort"
							mono
							inputmode="numeric"
							placeholder="11112"
							:invalid="!!errors.targetPort"
							v-bind="described('targetPort')"
						/>
					</OpField>
				</div>
			</fieldset>

			<p
				v-if="group"
				class="text-[13px] text-app-text-2"
			>
				{{ DOORS_FAILOVER_NOTE }}
			</p>
			<p class="text-[13px] text-app-text-3">
				<template v-if="door">
					Saving ends the connections that the tunnel no longer allows. The address, sources, target and devices are also in the config of {{ group ? 'every device' : 'both devices' }}: change them there too.
				</template>
				<template v-else>
					After this, you add a few lines to the config of {{ group ? 'every device' : 'both devices' }}. The next page shows them.
				</template>
			</p>
			<p
				v-if="devicesError"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ devicesError }}
				<button
					type="button"
					class="font-semibold underline"
					@click="$emit('reload-devices')"
				>
					Try again
				</button>
			</p>
		</div>
		<template #footer>
			<AppButton
				variant="secondary"
				@click="close"
			>
				Cancel
			</AppButton>
			<AppButton
				v-if="canGoBack"
				variant="ghost"
				:disabled="saving"
				@click="$emit('back')"
			>
				Back
			</AppButton>
			<div class="flex-1" />
			<AppButton
				type="submit"
				:disabled="saving"
			>
				{{ saving ? 'Saving…' : door ? 'Save' : 'Create tunnel' }}
			</AppButton>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import DoorDevicesField from '~/components/doors/DoorDevicesField.vue';
import { DOOR_INTO_GATED, leadsIntoGated } from '~/utils/accessRequests';
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import OpInput from '~/components/operate/OpInput.vue';
import type { Client } from '~/types';
import {
	checkDoorForm, devicesInForm, doorErrorOf, DOORS_FAILOVER_DOCS_URL, DOORS_FAILOVER_NOTE, DOORS_SHARED_ADDRESS_NOTE, emptyDoorForm, formOfDoor,
	inputOfForm, isGroup, isLoopback, networkOf, osKind, setDevicesInForm, splitAddress, suggestedAddresses, type Door, type DoorForm, type DoorFormErrors,
} from '~/utils/doors';

/** `entryId`: the entry device that a new tunnel starts with, or ''. `fixed`: the device whose page this is; it can be either end. */
const props = defineProps<{ modelValue: boolean; door: Door | null; entryId: string; fixed?: Pick<Client, 'id' | 'name'> | null; canGoBack?: boolean; devices: Client[]; devicesLoading: boolean; devicesError: string }>();
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'saved', door: Door): void;
	(e: 'reload-devices' | 'back'): void;
}>();

const { $api } = useNuxtApp();
const uid = useId();
const fields = ref<HTMLElement | null>(null);
const form = reactive<DoorForm>(emptyDoorForm());
const refused = ref<DoorFormErrors>({});
const tried = ref(false);
const error = ref('');
const saving = ref(false);
const networkNote = ref('');

// Problems show after the first try to save, and go away as they are fixed. The server's go away with any change.
// a server without several devices per tunnel (door_members) gets one of each, and is offered no more
const { doorMembers } = useCapabilities();
const errors = computed<DoorFormErrors>(() => (tried.value ? { ...refused.value, ...checkDoorForm(form, doorMembers.value) } : {}));
const described = (field: keyof DoorForm, help = false) => {
	if (errors.value[field]) return { 'aria-describedby': `${uid}-${field}-error` };
	return help ? { 'aria-describedby': `${uid}-${field}-help` } : {};
};

let opener: HTMLElement | null = null;
watch(() => props.modelValue, async (open) => {
	if (!open) {
		await nextTick();
		opener?.focus();
		return;
	}
	opener = document.activeElement as HTMLElement | null;
	Object.assign(form, props.door ? formOfDoor(props.door) : { ...emptyDoorForm(), entryId: props.fixed?.id ?? props.entryId });
	refused.value = {};
	tried.value = false;
	error.value = '';
	networkNote.value = '';
	// OpDialog focuses itself on the next tick; the first field after it.
	await nextTick();
	await nextTick();
	document.getElementById(`${uid}-name`)?.focus();
}, { immediate: true });
watch(form, () => {
	refused.value = {};
	error.value = '';
});

const entryIds = computed(() => devicesInForm(form, 'entry'));
const exitIds = computed(() => devicesInForm(form, 'exit'));
const group = computed(() => isGroup({ entryIds: entryIds.value, exitIds: exitIds.value }));

// Access requests: an exit device, the first or a further one, needs approval, and the tunnel wouldn't ask for it.
const access = useAccessRequests();
const exitGated = computed(() => access.enabled.value && leadsIntoGated(exitIds.value, access.devices.value));

const ROLES = [{ value: 'entry' as const, label: 'Entry device' }, { value: 'exit' as const, label: 'Exit device' }];
/** Which end the device of this page is; '' once another device was chosen for all. */
const role = computed<'entry' | 'exit' | ''>({
	get: () => (props.fixed && entryIds.value.includes(props.fixed.id) ? 'entry' : props.fixed && exitIds.value.includes(props.fixed.id) ? 'exit' : ''),
	set: (value) => {
		if (!value || !props.fixed || value === role.value) return;
		// The device becomes the first of its new role; the first of that role takes its place in the other.
		const id = props.fixed.id;
		const from = value === 'entry' ? 'exit' : 'entry';
		const to = devicesInForm(form, value);
		const back = devicesInForm(form, from).map(x => (x === id ? to[0] ?? '' : x));
		setDevicesInForm(form, from, back.length ? back : ['']);
		setDevicesInForm(form, value, [id, ...to.slice(1)]);
	},
});

const entryDevice = computed(() => props.devices.find(d => d.id === form.entryId));
const suggestions = computed(() => suggestedAddresses(entryDevice.value?.ipv4).filter(ip => ip !== form.listenHost.trim()).slice(0, 6));
const listenHelp = computed(() => {
	const host = form.listenHost.trim();
	if (host === '0.0.0.0' || host === '::') return 'Listens on every address of the device, also public ones.';
	if (isLoopback(host)) return 'Only programs on the entry device can connect here.';
	if (entryIds.value.length > 1) return 'The shared address that your site moves to a working entry device.';
	const port = Number(form.listenPort);
	if (port > 0 && port < 1024 && osKind(entryDevice.value) === 'linux') return 'On Linux, a port below 1024 needs an extra setting. The docs show it.';
	return 'An address of the entry device.';
});

const network = computed(() => networkOf(form.listenHost, entryDevice.value?.ipv4));
const allowNetwork = () => {
	form.sources = network.value;
	networkNote.value = isLoopback(form.listenHost)
		? `Filled in ${network.value}.`
		: `Filled in ${network.value}. Check that this is the size of your network, and change it if not.`;
};

/** "192.0.2.20:11112" pasted into the address goes into both fields. */
const split = (host: 'listenHost' | 'targetHost', port: 'listenPort' | 'targetPort') => {
	const parts = splitAddress(form[host]);
	if (!parts) return;
	form[host] = parts.host;
	form[port] = parts.port;
};

const close = () => {
	if (!saving.value) emit('update:modelValue', false);
};

const focusFirstError = async () => {
	await nextTick();
	const order: (keyof DoorForm)[] = ['name', 'entryId', 'moreEntryIds', 'listenHost', 'listenPort', 'sources', 'exitId', 'moreExitIds', 'targetHost', 'targetPort'];
	const first = order.find(f => errors.value[f]);
	// a problem of a list: its first row without a device, else its second row
	const row = (list: string[]) => `-${Math.max(list.findIndex((x, i) => i > 0 && !x), 1) + 1}`;
	if (first === 'moreEntryIds') document.getElementById(`${uid}-entryId${row(entryIds.value)}`)?.focus();
	else if (first === 'moreExitIds') document.getElementById(`${uid}-exitId${row(exitIds.value)}`)?.focus();
	else if (first) document.getElementById(`${uid}-${first}`)?.focus();
	else fields.value?.scrollIntoView({ block: 'start' });
};

const save = async () => {
	if (saving.value) return;
	split('listenHost', 'listenPort');
	split('targetHost', 'targetPort');
	tried.value = true;
	await nextTick();
	if (Object.keys(checkDoorForm(form, doorMembers.value)).length) {
		await focusFirstError();
		return;
	}
	saving.value = true;
	error.value = '';
	try {
		const input = inputOfForm(form, doorMembers.value);
		const saved = props.door ? await $api.doors.update(props.door.id, input) : await $api.doors.create(input);
		emit('update:modelValue', false);
		emit('saved', saved);
	}
	catch (e) {
		const problem = doorErrorOf(e);
		if (problem.field) refused.value = { [problem.field]: problem.text };
		else error.value = problem.text;
		await focusFirstError();
	}
	finally {
		saving.value = false;
	}
};
</script>

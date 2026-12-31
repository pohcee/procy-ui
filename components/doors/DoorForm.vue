<template>
	<!-- A new tunnel between devices, or a change to one (`door`). -->
	<OpDialog
		:model-value="modelValue"
		:title="door ? t('Edit tunnel between devices') : t('New tunnel between devices')"
		:description="t('A machine on the entry device’s network connects to the entry device. The exit device connects to the target.')"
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
					<AppRich :text="t('{device} is the')">
						<template #device>
							<span class="font-mono">{{ fixed.name || fixed.id }}</span>
						</template>
					</AppRich>
				</p>
				<OpSegmented
					v-model="role"
					block
					:label="t('What {device} is in this tunnel', { device: fixed.name || fixed.id })"
					:options="roles"
				/>
				<p class="text-xs text-app-text-3">
					{{ role === 'exit' ? t('It connects to the service.') : role === 'entry' ? t('Machines on its network connect to it.') : t('This device isn’t part of the tunnel now.') }}
				</p>
			</div>
			<OpField
				:label="t('Name')"
				:for-id="`${uid}-name`"
				:error="errors.name"
			>
				<OpInput
					:id="`${uid}-name`"
					v-model="form.name"
					:placeholder="t('e.g. Warehouse to ERP')"
					:invalid="!!errors.name"
					v-bind="described('name')"
				/>
			</OpField>

			<fieldset class="flex min-w-0 flex-col gap-4 rounded-xl border border-app-border p-4">
				<legend class="px-1 text-sm font-semibold text-app-text">
					{{ t('Entry: where machines connect') }}
				</legend>
				<DoorDevicesField
					role="entry"
					:ids="entryIds"
					:devices="devices"
					:loading="devicesLoading"
					:other="exitIds"
					:first-id="`${uid}-entryId`"
					:can-add="doorMembers"
					:help="entryIds.length > 1 ? t('Devices on the same network as the machines. Each one listens on the address below.') : t('A device on the same network as the machines.')"
					:first-error="errors.entryId"
					:list-error="errors.moreEntryIds"
					@update:ids="setDevicesInForm(form, 'entry', $event)"
				/>
				<p
					v-if="entryIds.length > 1"
					class="rounded-[10px] bg-app-surface-2 p-3 text-[13px] text-app-text-2"
				>
					{{ doorsSharedAddressNote() }}
					<a
						:href="DOORS_FAILOVER_DOCS_URL"
						target="_blank"
						rel="noopener"
						class="font-medium text-app-link underline underline-offset-2"
					>{{ t('How failover works') }}<span class="sr-only"> {{ t('(opens in a new tab)') }}</span></a>
				</p>
				<div class="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-3">
					<OpField
						:label="t('Address')"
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
						:label="t('Port')"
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
					<span>{{ t('This device has:') }}</span>
					<button
						v-for="ip in suggestions"
						:key="ip"
						type="button"
						class="inline-flex min-h-[32px] items-center rounded-md border border-app-border-strong px-2 font-mono text-app-text hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
						:aria-label="t('Use the address {ip}', { ip })"
						@click="form.listenHost = ip"
					>
						{{ ip }}
					</button>
				</div>
				<OpField
					:label="t('Allowed sources')"
					:for-id="`${uid}-sources`"
					:help="t('The machines that may connect. One address or range per line.')"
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
						{{ isLoopback(form.listenHost) ? t('Any program on this device') : t('Anyone on this network') }}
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
					{{ t('Exit: where the tunnel leads') }}
				</legend>
				<DoorDevicesField
					role="exit"
					:ids="exitIds"
					:devices="devices"
					:loading="devicesLoading"
					:other="entryIds"
					:first-id="`${uid}-exitId`"
					:can-add="doorMembers"
					:help="exitIds.length > 1 ? t('Devices that can reach the service. New connections go to the first one that works.') : t('A device that can reach the service. Best is the machine that runs the service.')"
					:first-error="errors.exitId"
					:list-error="errors.moreExitIds"
					@update:ids="setDevicesInForm(form, 'exit', $event)"
				/>
				<p
					v-if="exitGated"
					class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-3 text-sm text-app-warn"
					role="status"
				>
					{{ doorIntoGated() }}
				</p>
				<div class="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-3">
					<OpField
						:label="t('Target')"
						:for-id="`${uid}-targetHost`"
						:help="t('As the exit device reaches it. 127.0.0.1 is the exit device itself.')"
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
						:label="t('Port')"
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

			<fieldset
				v-if="directConnections"
				class="flex min-w-0 flex-col gap-3 rounded-xl border border-app-border p-4"
			>
				<legend class="px-1 text-sm font-semibold text-app-text">
					{{ t('How the data goes') }}
				</legend>
				<PathField
					v-model="form.path"
					:label="t('How the data goes')"
				/>
				<p
					v-if="form.path !== 'relay'"
					class="text-[13px] text-app-text-3"
				>
					{{ t('Encrypted from device to device either way. Both devices need Procy client {version} or newer.', { version: DIRECT_CLIENT }) }}
				</p>
			</fieldset>

			<p
				v-if="group"
				class="text-[13px] text-app-text-2"
			>
				{{ doorsFailoverNote() }}
			</p>
			<p class="text-[13px] text-app-text-3">
				<template v-if="doorsFromServer && !linesFor.length">
					{{ door ? t('Saving ends the connections that the tunnel no longer allows. Procy changes the tunnel on its devices.') : t('Procy sets the tunnel up on its devices. There is nothing to add to their config.') }}
				</template>
				<template v-else-if="doorsFromServer">
					{{ door
						? t('Saving ends the connections that the tunnel no longer allows. The address, sources, target and devices are also in the config of {devices}: change them there too.', { devices: listNames(linesFor) })
						: t('After this, you add a few lines to the config of {devices}, or update the Procy client there. The next page shows how.', { devices: listNames(linesFor) }) }}
				</template>
				<template v-else-if="door">
					{{ group
						? t('Saving ends the connections that the tunnel no longer allows. The address, sources, target and devices are also in the config of every device: change them there too.')
						: t('Saving ends the connections that the tunnel no longer allows. The address, sources, target and devices are also in the config of both devices: change them there too.') }}
				</template>
				<template v-else>
					{{ group
						? t('After this, you add a few lines to the config of every device. The next page shows them.')
						: t('After this, you add a few lines to the config of both devices. The next page shows them.') }}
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
					{{ t('Try again') }}
				</button>
			</p>
		</div>
		<template #footer>
			<AppButton
				variant="secondary"
				@click="close"
			>
				{{ t('Cancel') }}
			</AppButton>
			<AppButton
				v-if="canGoBack"
				variant="ghost"
				:disabled="saving"
				@click="$emit('back')"
			>
				{{ t('Back') }}
			</AppButton>
			<div class="flex-1" />
			<AppButton
				type="submit"
				:disabled="saving"
			>
				{{ saving ? t('Saving…') : door ? t('Save') : t('Create tunnel') }}
			</AppButton>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import AppRich from '~/components/app/AppRich.vue';
import PathField from '~/components/direct/PathField.vue';
import DoorDevicesField from '~/components/doors/DoorDevicesField.vue';
import { doorIntoGated, leadsIntoGated } from '~/utils/accessRequests';
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import OpInput from '~/components/operate/OpInput.vue';
import type { Client } from '~/types';
import {
	checkDoorForm, devicesInForm, devicesNeedingLines, doorErrorOf, DOORS_FAILOVER_DOCS_URL, doorsFailoverNote, doorsSharedAddressNote, emptyDoorForm, formOfDoor,
	inputOfForm, isGroup, isLoopback, listNames, networkOf, osKind, setDevicesInForm, splitAddress, suggestedAddresses, type Door, type DoorForm, type DoorFormErrors,
} from '~/utils/doors';
import { DIRECT_CLIENT } from '~/utils/direct';
import { t } from '~/utils/i18n';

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
/** What the button filled in, said below it; null before. */
const filled = ref<{ network: string; loopback: boolean } | null>(null);
const networkNote = computed(() => {
	if (!filled.value) return '';
	const { network } = filled.value;
	return filled.value.loopback
		? t('Filled in {network}.', { network })
		: t('Filled in {network}. Check that this is the size of your network, and change it if not.', { network });
});

// Problems show after the first try to save, and go away as they are fixed. The server's go away with any change.
// a server without several devices per tunnel (door_members) gets one of each, and is offered no more
const { doorMembers, doorsFromServer, directConnections } = useCapabilities();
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
	filled.value = null;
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

/** The chosen devices that need the tunnel in their own config too. */
const linesFor = computed(() => devicesNeedingLines([...entryIds.value, ...exitIds.value], props.devices, props.door));

// Access requests: an exit device, the first or a further one, needs approval, and the tunnel wouldn't ask for it.
const access = useAccessRequests();
const exitGated = computed(() => access.enabled.value && leadsIntoGated(exitIds.value, access.devices.value));

const roles = computed(() => [{ value: 'entry' as const, label: t('Entry device') }, { value: 'exit' as const, label: t('Exit device') }]);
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
	if (host === '0.0.0.0' || host === '::') return t('Listens on every address of the device, also public ones.');
	if (isLoopback(host)) return t('Only programs on the entry device can connect here.');
	if (entryIds.value.length > 1) return t('The shared address that your site moves to a working entry device.');
	const port = Number(form.listenPort);
	if (port > 0 && port < 1024 && osKind(entryDevice.value) === 'linux') return t('On Linux, a port below 1024 needs an extra setting. The docs show it.');
	return t('An address of the entry device.');
});

const network = computed(() => networkOf(form.listenHost, entryDevice.value?.ipv4));
const allowNetwork = () => {
	form.sources = network.value;
	filled.value = { network: network.value, loopback: isLoopback(form.listenHost) };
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
		const input = inputOfForm(form, doorMembers.value, directConnections.value);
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

<template>
	<!-- A tunnel of a device profile: new, or a change to one (`tunnel`). It is saved with the profile. -->
	<OpDialog
		:model-value="modelValue"
		:title="tunnel ? t('Edit tunnel') : t('Add tunnel')"
		:description="t('Each device of the profile gets a tunnel of its own, also those that join later.')"
		as-form
		novalidate
		@update:model-value="$emit('update:modelValue', false)"
		@submit="done"
	>
		<div class="flex flex-col gap-5">
			<div class="flex flex-col gap-1.5">
				<OpSegmented
					:model-value="form.direction"
					block
					:label="t('Direction')"
					:options="directions"
					@update:model-value="Object.assign(form, turned(form, $event))"
				/>
				<p class="text-[13px] text-app-text-3">
					{{ from
						? t('Machines on each device’s network connect to the device, and reach one service elsewhere.')
						: t('Machines at one place connect to a device there, and reach a service on or behind each device.') }}
				</p>
			</div>
			<OpField
				:label="t('Name')"
				:for-id="`${uid}-name`"
				:error="errors.name"
				:help="t('The name of the device follows it.')"
			>
				<OpInput
					:id="`${uid}-name`"
					v-model="form.name"
					:placeholder="from ? t('e.g. {example}', { example: t('Orders') }) : t('e.g. {example}', { example: t('Printer') })"
					:invalid="!!errors.name"
					v-bind="described('name', true)"
				/>
			</OpField>

			<fieldset class="flex min-w-0 flex-col gap-4 rounded-xl border border-app-border p-4">
				<legend class="px-1 text-sm font-semibold text-app-text">
					{{ t('Entry: where machines connect') }}
				</legend>
				<p
					v-if="from"
					class="text-sm text-app-text-2"
				>
					{{ t('Each device of this profile') }}
				</p>
				<DoorDevicesField
					v-else
					role="entry"
					:ids="form.others"
					:devices="devices"
					:loading="devicesLoading"
					:other="[]"
					:first-id="`${uid}-others`"
					can-add
					:help="t('A device on the same network as the machines.')"
					:first-error="errors.others"
					:list-error="errors.moreOthers"
					@update:ids="form.others = $event"
				/>
				<OpField
					:label="t('Address')"
					:for-id="`${uid}-listen`"
					:help="listenHelp"
				>
					<select
						:id="`${uid}-listen`"
						:value="form.listen"
						class="st-ctl"
						:aria-describedby="`${uid}-listen-help`"
						@change="chooseListen(($event.target as HTMLSelectElement).value as ListenChoice)"
					>
						<option
							v-for="c in listenChoices"
							:key="c.value"
							:value="c.value"
						>
							{{ c.label }}
						</option>
					</select>
				</OpField>
				<OpField
					v-if="form.listen === 'address'"
					:label="t('IP address')"
					:for-id="`${uid}-host`"
					:error="errors.host"
				>
					<OpInput
						:id="`${uid}-host`"
						v-model="form.host"
						mono
						placeholder="192.0.2.20"
						autocapitalize="none"
						spellcheck="false"
						:invalid="!!errors.host"
						v-bind="described('host')"
					/>
				</OpField>
				<div class="grid grid-cols-2 items-start gap-3">
					<OpField
						:label="from ? t('Port') : t('First port')"
						:for-id="`${uid}-port`"
						:error="errors.port"
					>
						<OpInput
							:id="`${uid}-port`"
							v-model="form.port"
							mono
							inputmode="numeric"
							:placeholder="from ? '8080' : '9100'"
							:invalid="!!errors.port"
							v-bind="described('port')"
						/>
					</OpField>
					<OpField
						v-if="!from"
						:label="t('Last port')"
						:for-id="`${uid}-portTo`"
						:error="errors.portTo"
						:help="t('Each device gets one port of the range and keeps it.')"
					>
						<OpInput
							:id="`${uid}-portTo`"
							v-model="form.portTo"
							mono
							inputmode="numeric"
							placeholder="9199"
							:invalid="!!errors.portTo"
							v-bind="described('portTo', true)"
						/>
					</OpField>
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
						placeholder="192.0.2.0/24"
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
			</fieldset>

			<fieldset class="flex min-w-0 flex-col gap-4 rounded-xl border border-app-border p-4">
				<legend class="px-1 text-sm font-semibold text-app-text">
					{{ t('Exit: where the tunnel leads') }}
				</legend>
				<DoorDevicesField
					v-if="from"
					role="exit"
					:ids="form.others"
					:devices="devices"
					:loading="devicesLoading"
					:other="[]"
					:first-id="`${uid}-others`"
					can-add
					:help="t('A device that can reach the service. Best is the machine that runs the service.')"
					:first-error="errors.others"
					:list-error="errors.moreOthers"
					@update:ids="form.others = $event"
				/>
				<p
					v-else
					class="text-sm text-app-text-2"
				>
					{{ t('Each device of this profile') }}
				</p>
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
							placeholder="8080"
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
			</fieldset>

			<label class="flex cursor-pointer items-center gap-3 text-sm text-app-text">
				<input
					v-model="form.enabled"
					type="checkbox"
					class="st-check"
				>
				{{ t('Turned on') }}
			</label>
			<p class="text-[13px] text-app-text-3">
				{{ doorsClaim() }}
			</p>
		</div>
		<template #footer>
			<AppButton
				variant="secondary"
				@click="$emit('update:modelValue', false)"
			>
				{{ t('Cancel') }}
			</AppButton>
			<div class="flex-1" />
			<AppButton type="submit">
				{{ tunnel ? t('Apply') : t('Add tunnel') }}
			</AppButton>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import PathField from '~/components/direct/PathField.vue';
import DoorDevicesField from '~/components/doors/DoorDevicesField.vue';
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import type { Client } from '~/types';
import { doorIntoGated, leadsIntoGated } from '~/utils/accessRequests';
import { doorsClaim } from '~/utils/doors';
import { t } from '~/utils/i18n';
import {
	checkTunnelForm, emptyTunnelForm, formOfTunnel, suggestedSources, tunnelOfForm, turned, type ListenChoice, type ProfileTunnel, type TunnelForm, type TunnelFormErrors,
} from '~/utils/profileTunnels';

const props = defineProps<{ modelValue: boolean; tunnel: ProfileTunnel | null; devices: Client[]; devicesLoading: boolean }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void; (e: 'done', tunnel: ProfileTunnel): void }>();

const uid = useId();
const { directConnections } = useCapabilities();
const form = reactive<TunnelForm>(emptyTunnelForm());
const from = computed(() => form.direction === 'from_device');
/** Problems show after the first try, and go away as they are fixed. */
const tried = ref(false);
const errors = computed<TunnelFormErrors>(() => (tried.value ? checkTunnelForm(form) : {}));
const described = (field: keyof TunnelFormErrors, help = false) => {
	if (errors.value[field]) return { 'aria-describedby': `${uid}-${field}-error` };
	return help ? { 'aria-describedby': `${uid}-${field}-help` } : {};
};

const directions = computed(() => [
	{ value: 'from_device' as const, label: t('From each device') },
	{ value: 'to_device' as const, label: t('To each device') },
]);
const listenChoices = computed(() => [
	...(from.value ? [{ value: 'lan', label: t('The device’s network address') }] : []),
	{ value: 'loopback', label: t('Only the device itself (127.0.0.1)') },
	{ value: 'any', label: t('Every address of the device (0.0.0.0)') },
	{ value: 'address', label: from.value ? t('An address that is the same on every device') : t('One address of the device') },
]);
const listenHelp = computed(() => {
	switch (form.listen) {
		case 'lan': return t('Its address on the network card with the default route. Procy follows it when it changes.');
		case 'loopback': return t('Only programs on the entry device can connect here.');
		case 'any': return t('Listens on every address of the device, also public ones.');
		default: return t('An address of the entry device.');
	}
});
const chooseListen = (choice: ListenChoice) => {
	// sources that were only suggested change with the address
	const untouched = !form.sources.trim() || form.sources === suggestedSources(form.listen).join('\n');
	form.listen = choice;
	if (untouched) form.sources = suggestedSources(choice).join('\n');
};

// Access requests: an exit device needs approval, and the tunnel wouldn't ask for it.
const access = useAccessRequests();
const exitGated = computed(() => from.value && access.enabled.value && leadsIntoGated(form.others, access.devices.value));

let opener: HTMLElement | null = null;
watch(() => props.modelValue, async (open) => {
	if (!open) {
		await nextTick();
		opener?.focus();
		return;
	}
	opener = document.activeElement as HTMLElement | null;
	Object.assign(form, props.tunnel ? formOfTunnel(props.tunnel) : emptyTunnelForm());
	tried.value = false;
	// OpDialog focuses itself on the next tick; the first field after it.
	await nextTick();
	await nextTick();
	document.getElementById(`${uid}-name`)?.focus();
}, { immediate: true });

const done = async () => {
	tried.value = true;
	await nextTick();
	const order: (keyof TunnelFormErrors)[] = from.value
		? ['name', 'host', 'port', 'sources', 'others', 'moreOthers', 'targetHost', 'targetPort']
		: ['name', 'others', 'moreOthers', 'host', 'port', 'portTo', 'sources', 'targetHost', 'targetPort'];
	const first = order.find(f => errors.value[f]);
	if (first) {
		document.getElementById(`${uid}-${first === 'moreOthers' ? 'others' : first}`)?.focus();
		return;
	}
	emit('done', tunnelOfForm(form, directConnections.value));
	emit('update:modelValue', false);
};
</script>

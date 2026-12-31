<template>
	<!--
		A new tunnel of any kind. Asks first where it starts, unless only one kind is possible here. A tunnel to a
		device is created in this dialog, one between devices or from
		web pages in its own form (DoorForm, WebTunnelForm), which leads to its page.
	-->
	<OpDialog
		:model-value="modelValue && (step === 'choose' || step === 'device')"
		:title="step === 'device' ? t('New tunnel to a device') : t('New tunnel')"
		:description="step === 'device' ? undefined : t('Where does it start?')"
		@update:model-value="close"
	>
		<div
			v-if="step === 'choose'"
			ref="body"
			tabindex="-1"
			class="flex flex-col gap-3 outline-hidden"
		>
			<button
				v-for="kind in KIND_TEXT.filter(k => kinds.includes(k.value))"
				:key="kind.value"
				type="button"
				class="flex w-full items-start gap-3.5 rounded-xl border border-app-border-strong p-4 text-left hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				@click="step = kind.value"
			>
				<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app-muted text-app-text-2">
					<component
						:is="kind.icon"
						class="h-5 w-5"
						aria-hidden="true"
					/>
				</span>
				<span class="min-w-0 flex-1">
					<span class="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-app-text">
						{{ kind.title }} <BetaChip v-if="kind.value !== 'device'" />
					</span>
					<span class="mt-0.5 block text-[13px] font-medium text-app-text-2">{{ kind.start }}</span>
					<span class="mt-1 block text-[13px] text-app-text-3">{{ kind.use }}</span>
				</span>
				<ChevronRight
					class="mt-2.5 h-4 w-4 shrink-0 text-app-text-3"
					aria-hidden="true"
				/>
			</button>
		</div>
		<div
			v-else-if="step === 'device'"
			ref="body"
			tabindex="-1"
			class="flex flex-col gap-4 outline-hidden"
		>
			<p
				v-if="device"
				class="text-[13px] text-app-text-3 [overflow-wrap:anywhere]"
			>
				<AppRich :text="t('From a port on the Procy server to {device}.')">
					<template #device>
						<span class="font-mono font-medium text-app-text">{{ device.name || device.id }}</span>
					</template>
				</AppRich>
			</p>
			<template v-else>
				<CustomThemedSelect
					:id="`${uid}-device`"
					v-model="pickedId"
					:label="t('Device')"
					mono
					:placeholder="devices.length ? t('Select a device…') : devicesLoading ? t('Loading devices…') : t('No devices')"
					:options="deviceOptions"
				/>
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
			</template>
			<TunnelForm
				v-if="target"
				:key="target.id"
				:device="target"
				@created="created"
			/>
			<p
				v-else
				class="text-[13px] text-app-text-3"
			>
				{{ t('Pick the device you want to reach.') }}
			</p>
		</div>
		<template
			v-if="step === 'device' && canGoBack"
			#footer
		>
			<AppButton
				variant="ghost"
				@click="step = 'choose'"
			>
				{{ t('Back') }}
			</AppButton>
		</template>
	</OpDialog>
	<DoorForm
		:model-value="modelValue && step === 'between'"
		:door="null"
		:entry-id="deviceId"
		:fixed="device"
		:can-go-back="canGoBack"
		:devices="devices"
		:devices-loading="devicesLoading"
		:devices-error="devicesError"
		@update:model-value="close"
		@back="step = 'choose'"
		@saved="saved"
		@reload-devices="$emit('reload-devices')"
	/>
	<WebTunnelForm
		:model-value="modelValue && step === 'web'"
		:device-id="device?.id ?? deviceId"
		:can-go-back="canGoBack"
		:devices="devices"
		:devices-loading="devicesLoading"
		:devices-error="devicesError"
		@update:model-value="close"
		@back="step = 'choose'"
		@saved="savedWeb"
		@reload-devices="$emit('reload-devices')"
	/>
</template>

<script setup lang="ts">
import { AppWindow, ArrowLeftRight, ChevronRight, Globe } from 'lucide-vue-next';
import WebTunnelForm from '~/components/direct/WebTunnelForm.vue';
import BetaChip from '~/components/doors/BetaChip.vue';
import DoorForm from '~/components/doors/DoorForm.vue';
import OpDialog from '~/components/operate/OpDialog.vue';
import TunnelForm from '~/components/tunnels/TunnelForm.vue';
import { usePublicPorts } from '~/composables/usePublicPorts';
import type { Client } from '~/types';
import type { DirectDevice } from '~/utils/direct';
import type { Door } from '~/utils/doors';
import { t } from '~/utils/i18n';
import { betweenLink, webLink, type TunnelStart } from '~/utils/tunnelList';

const props = withDefaults(defineProps<{
	modelValue: boolean;
	/** The device whose page this is. */
	device?: Client | null;
	/** A device that is filled in at first, and can be changed. */
	deviceId?: string;
	/** Skips the question where it starts. */
	start?: TunnelStart | null;
	devices: Client[];
	devicesLoading: boolean;
	devicesError: string;
}>(), { device: null, deviceId: '', start: null });
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'created' | 'reload-devices'): void;
}>();

const uid = useId();
const snackbar = useSnackbar();
const { kinds } = useNewTunnel();
const { portsOff, load: loadPorts } = usePublicPorts();
void loadPorts();

const step = ref<'choose' | TunnelStart>('choose');
const canGoBack = computed(() => kinds.value.length > 1);
const pickedId = ref<string | undefined>(undefined);
const target = computed(() => props.device ?? props.devices.find(d => d.id === pickedId.value) ?? null);
const deviceOptions = computed(() => props.devices.map(c => ({ value: c.id, label: c.disconnected_at ? t('{name} (offline)', { name: c.name || c.id }) : c.name || c.id })));

const KIND_TEXT = computed(() => [
	{
		value: 'device' as const, icon: Globe, title: t('To a device'), start: t('Starts at a port on the Procy server.'),
		use: portsOff.value
			? t('Public ports are off in this organization, so you connect with procy instead. The next step shows the command.')
			: t('Use it to connect from anywhere to a port on a device, such as SSH, remote desktop or a web page.'),
	},
	{
		value: 'between' as const, icon: ArrowLeftRight, title: t('Between devices'), start: t('Starts at an address on one of your devices.'),
		use: t('Use it when a machine that can’t run Procy has to reach a service near another device.'),
	},
	{
		value: 'web' as const, icon: AppWindow, title: t('From web pages'), start: t('Starts in the browser of somebody who uses your web application.'),
		use: t('Use it when pages of your own web application exchange files or other data with a program on a device, directly and not through a server.'),
	},
]);

let opener: HTMLElement | null = null;
watch(() => props.modelValue, async (open) => {
	if (!open) {
		await nextTick();
		opener?.focus();
		return;
	}
	opener = document.activeElement as HTMLElement | null;
	step.value = props.start ?? (kinds.value.length === 1 ? kinds.value[0]! : 'choose');
	pickedId.value = props.deviceId || undefined;
	emit('reload-devices');
}, { immediate: true });
watch([() => props.devices, step], () => {
	const [only] = props.devices;
	if (!pickedId.value && only && props.devices.length === 1) pickedId.value = only.id;
});

// The button that led to the next step is gone: without this, Escape and Tab would start from the page behind.
const body = ref<HTMLElement | null>(null);
watch(step, async () => {
	if (!props.modelValue) return;
	await nextTick();
	body.value?.focus();
});

const close = () => emit('update:modelValue', false);
const created = () => {
	snackbar.add({ type: 'success', text: t('Tunnel created') });
	close();
	emit('created');
};
const saved = async (door: Door) => {
	snackbar.add({ type: 'success', text: t('Tunnel created. Now set up both devices.') });
	close();
	await navigateTo(betweenLink(door.id));
};
const savedWeb = async (d: DirectDevice) => {
	snackbar.add({ type: 'success', text: t('Tunnel created') });
	close();
	await navigateTo(webLink(d.clientId));
};
</script>

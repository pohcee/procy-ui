<template>
	<!-- A tunnel from web pages: new (for `device`, or one that is chosen here), or a change to `web`. -->
	<OpDialog
		:model-value="modelValue"
		:title="web ? t('Edit tunnel') : t('New tunnel from web pages')"
		:description="t('Pages of your organization’s web application exchange data with one program on a device, directly from the browser.')"
		as-form
		novalidate
		@update:model-value="close"
		@submit="save"
	>
		<div class="flex flex-col gap-5">
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
			<OpField
				v-if="!web"
				:label="t('Device')"
				:for-id="`${uid}-clientId`"
				:error="errors.clientId"
				:help="taken ? undefined : t('The device that runs the program.')"
			>
				<DevicePicker
					:id="`${uid}-clientId`"
					v-model="form.clientId"
					:devices="devices"
					:loading="devicesLoading"
					:invalid="!!errors.clientId"
				/>
			</OpField>
			<p
				v-if="devicesError && !web"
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
			<p
				v-if="taken"
				role="status"
				class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-3 text-sm text-app-warn"
			>
				{{ t('This device has a tunnel from web pages already: {name}. A device can have one.', { name: taken.tunnel.name }) }}
				<NuxtLink
					:to="webLink(taken.clientId)"
					class="font-semibold underline"
				>{{ t('Open it') }}</NuxtLink>
			</p>
			<template v-else>
				<OpField
					:label="t('Name')"
					:for-id="`${uid}-name`"
					:error="errors.name"
				>
					<OpInput
						:id="`${uid}-name`"
						v-model="form.name"
						:placeholder="t('e.g. {example}', { example: t('File service') })"
						:invalid="!!errors.name"
					/>
				</OpField>
				<div class="flex flex-col gap-2">
					<OpField
						:label="t('Port on the device')"
						:for-id="`${uid}-port`"
						:error="errors.port"
						:help="t('The program must listen on the device itself (127.0.0.1). Web pages reach this one port and nothing else.')"
					>
						<OpInput
							:id="`${uid}-port`"
							v-model="form.port"
							mono
							placeholder="8090"
							autocapitalize="none"
							spellcheck="false"
							:invalid="!!errors.port"
						/>
					</OpField>
					<p
						role="status"
						class="rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-3 text-[13px] text-app-warn"
					>
						{{ risky
							? t('This is usually the port of {program}. Are you sure? Pages would reach it directly.', { program: risky })
							: t('Check the port: pages reach whatever program listens there. The program itself must check the first line that Procy sends it.') }}
					</p>
				</div>
				<OpField
					:label="t('Group of the program')"
					:hint="t('(optional)')"
					:for-id="`${uid}-programGroup`"
					:error="errors.programGroup"
					:help="t('The group on the device whose members may read the secret that proves a connection comes from Procy. Left empty: the group of the folder, if it has one of its own.')"
				>
					<OpInput
						:id="`${uid}-programGroup`"
						v-model="form.programGroup"
						mono
						autocapitalize="none"
						spellcheck="false"
						:invalid="!!errors.programGroup"
					/>
				</OpField>
				<div class="flex flex-col gap-2">
					<span class="text-[13px] font-medium text-app-text-2">{{ t('How the data goes') }}</span>
					<PathField
						v-model="form.path"
						:label="t('How the data goes')"
					/>
					<p class="text-[13px] text-app-text-3">
						{{ t('Encrypted from the browser to the device either way: Procy can’t read it. Your application can ask for less, such as only directly.') }}
					</p>
				</div>
				<label class="flex cursor-pointer items-center gap-3 text-sm text-app-text">
					<input
						v-model="form.enabled"
						type="checkbox"
						class="st-check"
					>
					{{ t('Turned on') }}
				</label>
				<p class="text-[13px] text-app-text-3">
					{{ t('A page also needs a token that your application signed. The keys and the pages are on the Organization page.') }}
				</p>
			</template>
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
				:disabled="saving || !!taken"
			>
				{{ saving ? t('Saving…') : web ? t('Save') : t('Create tunnel') }}
			</AppButton>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import PathField from '~/components/direct/PathField.vue';
import DevicePicker from '~/components/doors/DevicePicker.vue';
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import type { Client } from '~/types';
import {
	checkWebForm, emptyWebForm, formOfWeb, hasWebTunnel, inputOfWeb, riskyPort, type DirectDevice, type WebForm, type WebFormErrors, type WebTunnel,
} from '~/utils/direct';
import { t } from '~/utils/i18n';
import { webLink } from '~/utils/tunnelList';

const props = withDefaults(defineProps<{
	modelValue: boolean;
	/** The tunnel to change; null for a new one. */
	web?: WebTunnel | null;
	/** The device a new one starts with. */
	deviceId?: string;
	devices?: Client[];
	devicesLoading?: boolean;
	devicesError?: string;
	canGoBack?: boolean;
}>(), { web: null, deviceId: '', devices: () => [], devicesLoading: false, devicesError: '', canGoBack: false });
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	(e: 'saved', device: DirectDevice): void;
	(e: 'reload-devices' | 'back'): void;
}>();

const { $api } = useNuxtApp();
const uid = useId();
const form = reactive<WebForm>(emptyWebForm());
const tried = ref(false);
const saving = ref(false);
const error = ref('');
const errors = computed<WebFormErrors>(() => (tried.value ? checkWebForm(form) : {}));
const risky = computed(() => riskyPort(form.port));

/** The chosen device's own tunnel, if it has one already: a device has at most one, and saving would replace it. */
const taken = ref<WebTunnel | null>(null);
watch(() => [props.modelValue, form.clientId] as const, async ([open, id]) => {
	taken.value = null;
	if (!open || !id || props.web) return;
	try {
		const d = await $api.direct.get(id);
		if (form.clientId === id && hasWebTunnel(d)) taken.value = d;
	}
	catch {
		// Saving says what is wrong.
	}
});

let opener: HTMLElement | null = null;
watch(() => props.modelValue, async (open) => {
	if (!open) {
		await nextTick();
		opener?.focus();
		return;
	}
	opener = document.activeElement as HTMLElement | null;
	Object.assign(form, props.web ? formOfWeb(props.web) : { ...emptyWebForm(), clientId: props.deviceId });
	tried.value = false;
	error.value = '';
	// OpDialog focuses itself on the next tick; the first field after it.
	await nextTick();
	await nextTick();
	document.getElementById(`${uid}-${form.clientId ? 'name' : 'clientId'}`)?.focus();
}, { immediate: true });

const close = () => {
	if (!saving.value) emit('update:modelValue', false);
};
const save = async () => {
	if (saving.value || taken.value) return;
	tried.value = true;
	const first = (['clientId', 'name', 'port', 'programGroup'] as const).find(f => checkWebForm(form)[f]);
	if (first) {
		await nextTick();
		document.getElementById(`${uid}-${first}`)?.focus();
		return;
	}
	saving.value = true;
	error.value = '';
	try {
		const saved = await $api.direct.set(form.clientId, inputOfWeb(form));
		emit('update:modelValue', false);
		emit('saved', saved);
	}
	catch (e) {
		error.value = t('Couldn’t save the tunnel: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};
</script>

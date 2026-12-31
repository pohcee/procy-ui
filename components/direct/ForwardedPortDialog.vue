<template>
	<!-- The UDP port that a site's router forwards to a device, for all its direct connections. -->
	<OpDialog
		:model-value="modelValue"
		:title="t('Forwarded UDP port')"
		:description="t('For networks whose router allows no direct connections by itself. Whoever runs the router adds a rule there; enter the same here.')"
		as-form
		novalidate
		@update:model-value="close"
		@submit="save(inputOfPort(form))"
	>
		<div class="flex flex-col gap-5">
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>
			<div class="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
				<OpField
					:label="t('UDP port of the device')"
					:for-id="`${uid}-udpPort`"
					:error="errors.udpPort"
				>
					<OpInput
						:id="`${uid}-udpPort`"
						v-model="form.udpPort"
						mono
						inputmode="numeric"
						placeholder="7650"
						:invalid="!!errors.udpPort"
					/>
				</OpField>
				<OpField
					:label="t('Port outside')"
					:hint="t('(if it is another one)')"
					:for-id="`${uid}-outsidePort`"
					:error="errors.outsidePort"
				>
					<OpInput
						:id="`${uid}-outsidePort`"
						v-model="form.outsidePort"
						mono
						inputmode="numeric"
						:placeholder="form.udpPort || '7650'"
						:invalid="!!errors.outsidePort"
					/>
				</OpField>
			</div>
			<OpField
				:label="t('Public addresses of the site')"
				:hint="t('(optional)')"
				:for-id="`${uid}-addresses`"
				:help="t('One per line. Usually Procy finds the address itself; a site with several internet lines may need this.')"
				:error="errors.addresses"
			>
				<textarea
					:id="`${uid}-addresses`"
					v-model="form.addresses"
					rows="2"
					placeholder="203.0.113.10"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					:aria-invalid="!!errors.addresses || undefined"
					:class="[
						'w-full min-w-0 rounded-[10px] border bg-app-surface-2 px-3 py-2.5 font-mono text-[13px] text-app-text placeholder:text-app-text-4',
						'focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25',
						errors.addresses ? 'border-app-danger' : 'border-app-border-strong',
					]"
				/>
			</OpField>
			<p class="text-[13px] text-app-text-3">
				{{ t('Give the device a fixed address in its network, or the rule leads elsewhere one day. Saving ends the device’s open direct connections.') }}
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
				v-if="device.forwarded"
				variant="ghost"
				:disabled="saving"
				@click="save({ forwarded: null })"
			>
				{{ t('Remove') }}
			</AppButton>
			<div class="flex-1" />
			<AppButton
				type="submit"
				:disabled="saving"
			>
				{{ saving ? t('Saving…') : t('Save') }}
			</AppButton>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import OpDialog from '~/components/operate/OpDialog.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import { checkPortForm, formOfPort, inputOfPort, type DirectDevice, type DirectDeviceInput, type PortForm, type PortFormErrors } from '~/utils/direct';
import { t } from '~/utils/i18n';

const props = defineProps<{ modelValue: boolean; device: DirectDevice }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void; (e: 'saved', device: DirectDevice): void }>();

const { $api } = useNuxtApp();
const uid = useId();
const form = reactive<PortForm>(formOfPort(null));
const tried = ref(false);
const saving = ref(false);
const error = ref('');
const errors = computed<PortFormErrors>(() => (tried.value ? checkPortForm(form) : {}));

let opener: HTMLElement | null = null;
watch(() => props.modelValue, async (open) => {
	if (!open) {
		await nextTick();
		opener?.focus();
		return;
	}
	opener = document.activeElement as HTMLElement | null;
	Object.assign(form, formOfPort(props.device.forwarded));
	tried.value = false;
	error.value = '';
	await nextTick();
	await nextTick();
	document.getElementById(`${uid}-udpPort`)?.focus();
}, { immediate: true });

const close = () => {
	if (!saving.value) emit('update:modelValue', false);
};
const save = async (input: DirectDeviceInput) => {
	if (saving.value) return;
	if (input.forwarded) {
		tried.value = true;
		const first = (['udpPort', 'outsidePort', 'addresses'] as const).find(f => checkPortForm(form)[f]);
		if (first) {
			await nextTick();
			document.getElementById(`${uid}-${first}`)?.focus();
			return;
		}
	}
	saving.value = true;
	error.value = '';
	try {
		const saved = await $api.direct.set(props.device.clientId, input);
		emit('update:modelValue', false);
		emit('saved', saved);
	}
	catch (e) {
		error.value = t('Couldn’t save the port: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};
</script>

<template>
	<Modal
		v-model="isOpen"
		:title="t('Add device credential')"
		:ok-text="t('Add credential')"
		:cancel-text="t('Cancel')"
		:show-cancel="true"
		@close="close"
		@ok="save"
	>
		<div class="flex flex-col gap-5">
			<div class="flex flex-col gap-1.5">
				<label
					for="add-client-id"
					class="text-[13px] font-medium text-app-text-2"
				>ID</label>
				<input
					id="add-client-id"
					v-model="client.id"
					:class="['h-11 w-full rounded-[10px] border bg-app-surface px-3 font-mono text-[13px] text-app-text focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/30', errors.id ? 'border-app-danger' : 'border-app-border-strong']"
					type="text"
					autocomplete="off"
					:aria-invalid="!!errors.id"
					:aria-describedby="errors.id ? 'add-client-id-error' : 'add-client-id-hint'"
				>
				<p
					v-if="errors.id"
					id="add-client-id-error"
					class="text-[13px] text-app-danger"
				>
					{{ errors.id }}
				</p>
				<p
					id="add-client-id-hint"
					class="text-xs text-app-text-3"
				>
					<AppRich :text="t('Use meaningful names as ID to organize your clients better or {generate} instead.')">
						<template #generate>
							<button
								type="button"
								class="font-medium text-app-link underline hover:no-underline"
								@click="generateRandomID"
							>
								{{ t('generate a random ID') }}
							</button>
						</template>
					</AppRich>
				</p>
			</div>
			<div class="flex flex-col gap-1.5">
				<div class="flex items-baseline justify-between">
					<label
						for="add-client-password"
						class="text-[13px] font-medium text-app-text-2"
					>{{ t('Password') }}</label>
					<span
						class="text-xs text-app-text-3"
						aria-live="polite"
					>{{ tn('{n} characters', '{n} characters', client.password.length) }}</span>
				</div>
				<input
					id="add-client-password"
					v-model="client.password"
					:class="['h-11 w-full rounded-[10px] border bg-app-surface px-3 font-mono text-[13px] text-app-text focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/30', errors.password ? 'border-app-danger' : 'border-app-border-strong']"
					type="text"
					autocomplete="off"
					:aria-invalid="!!errors.password"
					:aria-describedby="errors.password ? 'add-client-password-error' : undefined"
				>
				<p
					v-if="errors.password"
					id="add-client-password-error"
					class="text-[13px] text-app-danger"
				>
					{{ errors.password }}
				</p>
			</div>
			<div
				class="flex flex-col gap-2 rounded-lg bg-app-blue-bg px-4 py-3 text-[13px] text-app-blue"
				role="note"
			>
				<p class="flex items-start gap-3">
					<Info
						class="mt-0.5 h-4 w-4 flex-none"
						aria-hidden="true"
					/>
					{{ t('The password must be at least 12 characters long. Only alphanumeric and the following special characters _ + - . : are allowed.') }}
				</p>
				<p class="flex items-start gap-3">
					<Info
						class="mt-0.5 h-4 w-4 flex-none"
						aria-hidden="true"
					/>
					{{ t('The ID and the password are case-sensitive.') }}
				</p>
			</div>
		</div>
	</Modal>
</template>

<script setup lang="ts">
import { Info } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import AppRich from '~/components/app/AppRich.vue';
import { t, tn } from '~/utils/i18n';
import { randomID, randomSanitizedPassword } from '~/lib/utils';

const { $api } = useNuxtApp();
const isOpen = ref(false);

const client = ref({
	id: '',
	password: randomSanitizedPassword(15),
});

const errors = reactive({
	id: '',
	password: '',
});

const emit = defineEmits(['close', 'save']);
const generateRandomID = () => {
	client.value.id = randomID(10);
	validateId();
};
const open = () => {
	// fresh credentials each time: the last ones may belong to a device already
	client.value = { id: '', password: randomSanitizedPassword(15) };
	errors.id = '';
	errors.password = '';
	isOpen.value = true;
};

const save = async () => {
	validateId();
	validatePassword();

	if (!errors.id && !errors.password) {
		if (await showClientAccess(client.value)) {
			emit('save', client.value);
		}
	}
};

const showClientAccess = async (data: { id: string }) => {
	try {
		const response = await $api.clientAuth.show(data.id);
		if (response?.id) {
			errors.id = t('ID already exist.');
			return false;
		}
		return true;
	}
	catch {
		return true;
	}
};
const close = () => {
	emit('close');
	isOpen.value = false;
};

const validateId = () => {
	if (!client.value.id.trim()) {
		errors.id = t('The ID is required');
	}
	else {
		errors.id = '';
	}
};
const validatePassword = () => {
	if (!client.value.password) {
		errors.password = t('Password is invalid');
	}
	else if (client.value.password.length < 12) {
		errors.password = t('Password must be at least 12 characters long');
	}
	else if (!/^[a-zA-Z0-9_+\-.:]+$/.test(client.value.password)) {
		errors.password = t('Password can only contain alphanumeric characters and the special characters: _ + - . :');
	}
	else {
		errors.password = '';
	}
};
defineExpose({ open, close });
</script>

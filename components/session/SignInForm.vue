<template>
	<SessionCard
		:title="`Sign in to ${deviceName}`"
		:text="authReasonText(reason, deviceName, desktop)"
	>
		<form
			class="mt-4 flex flex-col gap-3.5"
			@submit.prevent="submit"
		>
			<div
				v-if="said"
				class="max-h-40 overflow-y-auto rounded-[10px] border border-app-border bg-app-surface-2 px-3 py-2.5 text-sm leading-relaxed text-app-text-2"
			>
				<p class="text-[13px] font-medium text-app-text-3">
					Message from {{ deviceName }}
				</p>
				<p class="whitespace-pre-line break-words text-app-text">
					{{ said }}
				</p>
			</div>
			<SessionField
				ref="userField"
				v-model="name"
				label="Username"
				:placeholder="desktop ? 'name or DOMAIN\\name' : undefined"
			/>
			<SessionField
				ref="passwordField"
				v-model="password"
				label="Password"
				secret
			/>
			<label
				v-if="canSave"
				class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-app-text"
			>
				<input
					v-model="save"
					type="checkbox"
					class="h-[18px] w-[18px] rounded accent-app-accent"
				>
				Save to this device
			</label>
			<div class="flex gap-2.5">
				<AppButton
					variant="secondary"
					@click="emit('cancel')"
				>
					Cancel
				</AppButton>
				<AppButton
					type="submit"
					class="flex-1"
					:disabled="!name.trim() || (desktop && !password)"
				>
					Sign in
				</AppButton>
			</div>
		</form>
	</SessionCard>
</template>

<script setup lang="ts">
import SessionCard from '~/components/session/SessionCard.vue';
import SessionField from '~/components/session/SessionField.vue';
import type { AuthReason } from '~/utils/remoteSessionProtocol';
import { authReasonText } from '~/utils/sessionMessages';

const props = defineProps<{ deviceName: string; username: string; canSave: boolean; reason: AuthReason; said: string; desktop?: boolean }>();
const emit = defineEmits<{
	(e: 'submit', username: string, password: string, save: boolean): void;
	(e: 'cancel'): void;
}>();

const name = ref(props.username);
const password = ref('');
const save = ref(false);
const userField = ref<InstanceType<typeof SessionField> | null>(null);
const passwordField = ref<InstanceType<typeof SessionField> | null>(null);

onMounted(() => (name.value ? passwordField : userField).value?.focus());

function submit() {
	if (!name.value.trim() || (props.desktop && !password.value)) return;
	emit('submit', name.value.trim(), password.value, props.canSave && save.value);
	password.value = '';
}
</script>

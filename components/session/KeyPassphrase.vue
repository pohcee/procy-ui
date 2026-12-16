<!-- The passphrase of one of the user's SSH keys. The server doesn't have it, and uses it for this sign-in only. -->
<template>
	<SessionCard
		title="Unlock your SSH key"
		text="Its passphrase is used for this sign-in and not stored."
	>
		<form
			class="mt-4 flex flex-col gap-3.5"
			@submit.prevent="submit"
		>
			<p
				v-if="wrong"
				role="alert"
				class="text-sm font-medium text-app-text"
			>
				That passphrase is wrong. Try again.
			</p>
			<SessionField
				ref="field"
				v-model="passphrase"
				:label="promptParts(label).label"
				secret
			/>
			<label class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-app-text">
				<input
					v-model="remember"
					type="checkbox"
					class="h-[18px] w-[18px] shrink-0 rounded accent-app-accent"
				>
				Remember in this tab until it is closed or reloaded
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
					:disabled="!passphrase"
				>
					Unlock
				</AppButton>
			</div>
			<AppButton
				v-if="canSkip"
				variant="ghost"
				@click="emit('skip')"
			>
				Sign in without my key
			</AppButton>
		</form>
	</SessionCard>
</template>

<script setup lang="ts">
import SessionCard from '~/components/session/SessionCard.vue';
import SessionField from '~/components/session/SessionField.vue';
import { promptParts } from '~/utils/sessionMessages';

defineProps<{ label: string; wrong: boolean; canSkip: boolean }>();
const emit = defineEmits<{
	(e: 'submit', passphrase: string, remember: boolean): void;
	(e: 'skip' | 'cancel'): void;
}>();

const passphrase = ref('');
const remember = ref(false);
const field = ref<InstanceType<typeof SessionField> | null>(null);
onMounted(() => field.value?.focus());

function submit() {
	if (!passphrase.value) return;
	emit('submit', passphrase.value, remember.value);
	passphrase.value = '';
}
</script>

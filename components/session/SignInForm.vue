<template>
	<SessionCard
		:title="t('Sign in to {name}', { name: deviceName })"
		:text="text"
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
					{{ t('Message from {name}', { name: deviceName }) }}
				</p>
				<p class="whitespace-pre-line break-words text-app-text">
					{{ said }}
				</p>
			</div>
			<ThemedSelect
				v-if="methods.length > 1"
				id="sign-in-with"
				v-model="method"
				:label="t('Sign in with')"
				:options="methods"
			/>
			<SessionField
				ref="userField"
				v-model="name"
				:label="t('Username')"
				:placeholder="desktop ? t('name or {example}', { example: 'DOMAIN\\name' }) : undefined"
			/>
			<SessionField
				v-if="!method"
				ref="passwordField"
				v-model="password"
				:label="t('Password')"
				secret
			/>
			<label
				v-if="canSave && !method"
				class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-app-text"
			>
				<input
					v-model="save"
					type="checkbox"
					class="h-[18px] w-[18px] rounded accent-app-accent"
				>
				{{ t('Save to this device') }}
			</label>
			<div class="flex gap-2.5">
				<AppButton
					variant="secondary"
					@click="emit('cancel')"
				>
					{{ t('Cancel') }}
				</AppButton>
				<AppButton
					type="submit"
					class="flex-1"
					:disabled="!name.trim() || (desktop && !password)"
				>
					{{ t('Sign in') }}
				</AppButton>
			</div>
		</form>
	</SessionCard>
</template>

<script setup lang="ts">
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import SessionCard from '~/components/session/SessionCard.vue';
import SessionField from '~/components/session/SessionField.vue';
import type { SshKey } from '~/types';
import { t } from '~/utils/i18n';

/**
 * `text`: why it is asked. `desktop`: for a remote desktop, which takes a password only. For a terminal, `keys` are the
 * user's own SSH keys, and `keyId` is one of them that only lacks a username.
 */
const props = withDefaults(defineProps<{
	deviceName: string; username: string; canSave: boolean; text: string; said: string; keys?: SshKey[]; keyId?: number | null; desktop?: boolean;
}>(), { keys: () => [], keyId: null });
const emit = defineEmits<{
	(e: 'submit', username: string, password: string, save: boolean): void;
	(e: 'key', keyId: number, username: string): void;
	(e: 'cancel'): void;
}>();

const name = ref(props.username);
const password = ref('');
const save = ref(false);
/** The id of an SSH key, or 0 for a password. */
const method = ref(props.keyId ?? 0);
const methods = computed(() => {
	const own = props.keys.map(k => ({ value: k.id, label: t('My key “{name}”', { name: k.name }) }));
	// the list may be missing: it is still loading, or that failed
	if (props.keyId && !props.keys.some(k => k.id === props.keyId)) own.unshift({ value: props.keyId, label: t('My key') });
	return [{ value: 0, label: t('Password') }, ...own];
});
watch(method, (id) => {
	const login = props.keys.find(k => k.id === id)?.username;
	if (login) name.value = login;
});
const userField = ref<InstanceType<typeof SessionField> | null>(null);
const passwordField = ref<InstanceType<typeof SessionField> | null>(null);

onMounted(() => (name.value && !method.value ? passwordField : userField).value?.focus());

function submit() {
	if (!name.value.trim()) return;
	if (method.value) {
		emit('key', method.value, name.value.trim());
		return;
	}
	if (props.desktop && !password.value) return;
	emit('submit', name.value.trim(), password.value, props.canSave && save.value);
	password.value = '';
}
</script>

<!-- "Other connection…": another address, port or sign-in for this device. The password goes nowhere but the socket. -->
<template>
	<SessionCard
		:title="`Connect to ${deviceName}`"
		text="Leave the address empty for the device itself. You can also reach another machine on its network, if its client allows it."
	>
		<form
			class="mt-4 flex flex-col gap-3.5"
			@submit.prevent="submit"
		>
			<ThemedSelect
				v-if="saved.length || keys.length"
				id="connect-sign-in"
				v-model="signIn"
				label="Sign in with"
				:options="choices"
			/>
			<div
				v-if="typedAddress"
				class="grid grid-cols-[1fr_6rem] gap-3"
			>
				<SessionField
					v-model="host"
					label="Address"
					placeholder="This device"
				/>
				<SessionField
					v-model="port"
					label="Port"
					numeric
					placeholder="22"
				/>
			</div>
			<template v-if="typedAddress">
				<SessionField
					v-model="username"
					label="Username"
					:placeholder="key ? key.username || 'Chosen for this device' : 'Use the saved sign-in'"
				/>
				<SessionField
					v-if="!key && username.trim()"
					v-model="password"
					label="Password"
					secret
				/>
			</template>
			<p
				v-if="problem"
				class="text-sm text-app-danger"
				role="alert"
			>
				{{ problem }}
			</p>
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
				>
					Connect
				</AppButton>
			</div>
		</form>
	</SessionCard>
</template>

<script setup lang="ts">
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import SessionCard from '~/components/session/SessionCard.vue';
import SessionField from '~/components/session/SessionField.vue';
import type { Credential, SshKey } from '~/types';
import { parsePort, type SessionTarget } from '~/utils/connectSession';

const props = defineProps<{ deviceId: string; deviceName: string; target: SessionTarget }>();
const emit = defineEmits<{
	(e: 'connect', target: SessionTarget, username: string, password: string): void;
	(e: 'cancel'): void;
}>();

const TYPED = 'typed';
const KEY = 'key-';
const signIn = ref(props.target.keyId ? KEY + props.target.keyId : props.target.credentialId ? String(props.target.credentialId) : TYPED);
const host = ref(props.target.host ?? '');
const port = ref(props.target.port ? String(props.target.port) : '');
const username = ref('');
const password = ref('');
const problem = ref('');

const { $api } = useNuxtApp();
const saved = ref<Credential[]>([]);
/** The user's own SSH keys. */
const keys = ref<SshKey[]>([]);
const key = computed(() => keys.value.find(k => KEY + k.id === signIn.value));
/** A saved credential has an address of its own. */
const typedAddress = computed(() => signIn.value === TYPED || signIn.value.startsWith(KEY));
const choices = computed(() => [
	{ value: TYPED, label: 'Another address or sign-in' },
	...keys.value.map(k => ({ value: KEY + k.id, label: `My key “${k.name}”` })),
	...saved.value.map((c) => {
		const where = [c.settings?.host, c.settings?.port].filter(Boolean).join(':');
		return { value: String(c.id), label: [c.username, c.label, where].filter(Boolean).join(' · ') };
	}),
]);

const { sshKeys } = useCapabilities();
onMounted(async () => {
	await useStatusStore().ensureStatus();
	// A server without credentials or keys: type the sign-in.
	[saved.value, keys.value] = await Promise.all([
		$api.credentials.list(props.deviceId).then(list => list.filter(c => c.type === 'ssh'), () => []),
		sshKeys.value ? $api.sshKeys.list().catch(() => []) : [],
	]);
	if (!choices.value.some(c => c.value === signIn.value)) signIn.value = TYPED;
});

function submit() {
	problem.value = '';
	if (!typedAddress.value) {
		emit('connect', { credentialId: Number(signIn.value) }, '', '');
		return;
	}
	if (port.value.trim() && !parsePort(port.value.trim())) {
		problem.value = 'The port is a number from 1 to 65535.';
		return;
	}
	if (!key.value && username.value.trim() && !password.value) {
		problem.value = 'Enter the password as well.';
		return;
	}
	const target = { keyId: key.value?.id, host: host.value.trim() || undefined, port: parsePort(port.value.trim()) };
	emit('connect', target, username.value.trim(), key.value ? '' : password.value);
	password.value = '';
}
</script>

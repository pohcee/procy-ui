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
				v-if="saved.length"
				id="connect-sign-in"
				v-model="signIn"
				label="Sign in with"
				:options="choices"
			/>
			<div
				v-if="signIn === TYPED"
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
			<template v-if="signIn === TYPED">
				<SessionField
					v-model="username"
					label="Username"
					placeholder="Use the saved sign-in"
				/>
				<SessionField
					v-if="username.trim()"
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
import { apiBaseUrl } from '~/utils/apiBase';
import { readAuthToken } from '~/utils/authToken';
import { parsePort, type SessionTarget } from '~/utils/connectSession';

const props = defineProps<{ deviceId: string; deviceName: string; target: SessionTarget }>();
const emit = defineEmits<{
	(e: 'connect', target: SessionTarget, username: string, password: string): void;
	(e: 'cancel'): void;
}>();

const TYPED = 'typed';
const signIn = ref(props.target.credentialId ? String(props.target.credentialId) : TYPED);
const host = ref(props.target.host ?? '');
const port = ref(props.target.port ? String(props.target.port) : '');
const username = ref('');
const password = ref('');
const problem = ref('');

interface SavedCredential { id: number; type: string; username: string; label?: string; settings?: { host?: string; port?: number } }
const saved = ref<SavedCredential[]>([]);
const choices = computed(() => [
	{ value: TYPED, label: 'Another address or sign-in' },
	...saved.value.map((c) => {
		const where = [c.settings?.host, c.settings?.port].filter(Boolean).join(':');
		return { value: String(c.id), label: [c.username, c.label, where].filter(Boolean).join(' · ') };
	}),
]);

onMounted(async () => {
	try {
		const url = new URL(`/api/v1/clients/${encodeURIComponent(props.deviceId)}/credentials`, apiBaseUrl(useRuntimeConfig().public.apiUrl));
		const res = await $fetch<{ data?: SavedCredential[] }>(url.toString(), { headers: { Authorization: `Bearer ${readAuthToken() ?? ''}` } });
		saved.value = (res?.data ?? []).filter(c => c.type === 'ssh');
	}
	catch {
		// A server without credentials: type the sign-in.
	}
	if (signIn.value !== TYPED && !saved.value.some(c => String(c.id) === signIn.value)) signIn.value = TYPED;
});

function submit() {
	problem.value = '';
	if (signIn.value !== TYPED) {
		emit('connect', { credentialId: Number(signIn.value) }, '', '');
		return;
	}
	if (port.value.trim() && !parsePort(port.value.trim())) {
		problem.value = 'The port is a number from 1 to 65535.';
		return;
	}
	if (username.value.trim() && !password.value) {
		problem.value = 'Enter the password as well.';
		return;
	}
	emit('connect', { host: host.value.trim() || undefined, port: parsePort(port.value.trim()) }, username.value.trim(), password.value);
	password.value = '';
}
</script>

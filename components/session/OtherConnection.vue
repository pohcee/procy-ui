<!-- "Other connection…": another address, port or sign-in for this device. The password goes nowhere but the socket. -->
<template>
	<SessionCard
		:title="t('Connect to {name}', { name: deviceName })"
		:text="t('Leave the address empty for the device itself. You can also reach another machine on its network, if its client allows it.')"
	>
		<form
			class="mt-4 flex flex-col gap-3.5"
			@submit.prevent="submit"
		>
			<ThemedSelect
				v-if="browserTerminal && remoteDesktop && (!desktop || offersSession(main, 'ssh', savedSsh))"
				id="connect-type"
				:model-value="desktop ? 'rdp' : 'ssh'"
				:label="t('Type')"
				:options="TYPES"
				@update:model-value="switchType"
			/>
			<ThemedSelect
				v-if="saved.length || keys.length"
				id="connect-sign-in"
				v-model="signIn"
				:label="t('Sign in with')"
				:options="choices"
			/>
			<div
				v-if="typedAddress"
				class="grid grid-cols-[1fr_6rem] gap-3"
			>
				<SessionField
					v-model="host"
					:label="t('Address')"
					:placeholder="t('This device')"
				/>
				<SessionField
					v-model="port"
					:label="t('Port')"
					numeric
					:placeholder="desktop ? '3389' : '22'"
				/>
			</div>
			<template v-if="typedAddress">
				<SessionField
					v-model="username"
					:label="t('Username')"
					:placeholder="key ? key.username || t('Chosen for this device') : t('Use the saved sign-in')"
				/>
				<SessionField
					v-if="!key && username.trim()"
					v-model="password"
					:label="t('Password')"
					secret
				/>
				<label
					v-if="desktop"
					class="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm text-app-text"
				>
					<input
						v-model="withoutNla"
						type="checkbox"
						class="mt-px h-[18px] w-[18px] flex-none rounded accent-app-accent"
					>
					<span>
						{{ t('Allow a machine without NLA') }}
						<span class="block text-[13px] text-app-text-3">{{ t('Linux (xrdp) has none. Windows without network level authentication should turn it on instead.') }}</span>
					</span>
				</label>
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
					{{ t('Cancel') }}
				</AppButton>
				<AppButton
					type="submit"
					class="flex-1"
				>
					{{ t('Connect') }}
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
import { t } from '~/utils/i18n';
import { connectPath, offersSession, parsePort, type SessionTarget } from '~/utils/connectSession';

/** `main`: what the device's main button opens. On Windows, SSH is no choice without a credential for it. */
const props = defineProps<{ deviceId: string; deviceName: string; target: SessionTarget; main: 'ssh' | 'rdp' | null; desktop?: boolean; withoutNla?: boolean }>();
const emit = defineEmits<{
	(e: 'connect', target: SessionTarget, username: string, password: string, withoutNla: boolean): void;
	(e: 'cancel'): void;
}>();

const { browserTerminal, remoteDesktop } = useCapabilities();
const TYPES = computed((): { value: 'ssh' | 'rdp'; label: string }[] => [{ value: 'ssh', label: t('Terminal (SSH)') }, { value: 'rdp', label: t('Remote desktop (RDP)') }]);
const switchType = (type: 'ssh' | 'rdp') => navigateTo(connectPath(props.deviceId, { other: true }, type), { replace: true });

const TYPED = 'typed';
const KEY = 'key-';
const signIn = ref(props.target.keyId ? KEY + props.target.keyId : props.target.credentialId ? String(props.target.credentialId) : TYPED);
const host = ref(props.target.host ?? '');
const port = ref(props.target.port ? String(props.target.port) : '');
const username = ref('');
const password = ref('');
const withoutNla = ref(props.withoutNla === true);
const problem = ref('');

const { $api } = useNuxtApp();
const saved = ref<Credential[]>([]);
const savedSsh = ref(false);
/** The user's own SSH keys. */
const keys = ref<SshKey[]>([]);
const key = computed(() => keys.value.find(k => KEY + k.id === signIn.value));
/** A saved credential has an address of its own. */
const typedAddress = computed(() => signIn.value === TYPED || signIn.value.startsWith(KEY));
const choices = computed(() => [
	{ value: TYPED, label: t('Another address or sign-in') },
	...keys.value.map(k => ({ value: KEY + k.id, label: t('My key “{name}”', { name: k.name }) })),
	...saved.value.map((c) => {
		const where = [c.settings?.host, c.settings?.port].filter(Boolean).join(':');
		return { value: String(c.id), label: [c.username, c.label, where].filter(Boolean).join(' · ') };
	}),
]);

const { sshKeys } = useCapabilities();
onMounted(async () => {
	await useStatusStore().ensureStatus();
	// A server without credentials or keys: type the sign-in. Keys are for SSH only.
	const [list, own] = await Promise.all([
		$api.credentials.list(props.deviceId).catch(() => []),
		sshKeys.value && !props.desktop ? $api.sshKeys.list().catch(() => []) : [],
	]);
	savedSsh.value = list.some(c => c.type === 'ssh');
	saved.value = list.filter(c => c.type === (props.desktop ? 'rdp' : 'ssh'));
	keys.value = own;
	if (!choices.value.some(c => c.value === signIn.value)) signIn.value = TYPED;
});

function submit() {
	problem.value = '';
	if (!typedAddress.value) {
		emit('connect', { credentialId: Number(signIn.value) }, '', '', false);
		return;
	}
	if (port.value.trim() && !parsePort(port.value.trim())) {
		problem.value = t('The port is a number from 1 to 65535.');
		return;
	}
	if (!key.value && username.value.trim() && !password.value) {
		problem.value = t('Enter the password as well.');
		return;
	}
	const target = { keyId: key.value?.id, host: host.value.trim() || undefined, port: parsePort(port.value.trim()) };
	emit('connect', target, username.value.trim(), key.value ? '' : password.value, withoutNla.value);
	password.value = '';
}
</script>

<template>
	<!--
		One "Connect" / "Open" action for an active tunnel, used on the Tunnels page and the
		device Tunnels tab. Follows Settings → Profile → Preferences (Secure Shell extension,
		screen size). SSH asks for the username first. A remote desktop app opens with a file or a
		link: the menu has both, and the button does what was chosen last.
	-->
	<AppButton
		v-if="kind !== 'other'"
		:variant="variant"
		size="sm"
		:aria-label="buttonLabel"
		@click="onClick"
	>
		<component
			:is="icon"
			class="h-3.5 w-3.5"
			aria-hidden="true"
		/>
		{{ label }}
	</AppButton>
	<DropdownMenu v-if="kind === 'rdp'">
		<DropdownMenuTrigger as-child>
			<AppButton
				:variant="variant"
				size="sm"
				class="!px-1.5"
				:aria-label="t('Other ways to connect to {device}', { device: deviceName || clientId })"
			>
				<ChevronDown
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
			</AppButton>
		</DropdownMenuTrigger>
		<DropdownMenuContent
			align="end"
			:side-offset="6"
			class="z-40 w-max rounded-xl border border-app-border bg-app-surface p-1.5 text-app-text shadow-lg"
		>
			<DropdownMenuItem
				v-for="way in RDP_WAYS"
				:key="way.value"
				class="flex h-11 items-center gap-2.5 rounded-lg px-2.5 text-sm text-app-text focus:bg-app-hover focus:text-app-text sm:h-9"
				@select="connectRdp(way.value)"
			>
				{{ way.label }}
			</DropdownMenuItem>
		</DropdownMenuContent>
	</DropdownMenu>

	<Modal
		v-model="sshOpen"
		:title="t('SSH to {device}', { device: deviceName || clientId })"
		:ok-text="t('Connect')"
		:cancel-text="t('Cancel')"
		:show-cancel="true"
		@ok="connectSsh"
	>
		<form
			class="flex flex-col gap-4"
			@submit.prevent="connectSsh"
		>
			<div class="flex flex-col gap-1.5">
				<label
					:for="`${uid}-user`"
					class="text-[13px] font-medium text-app-text-2"
				>{{ t('Username on the device') }}</label>
				<input
					:id="`${uid}-user`"
					ref="userInput"
					v-model="sshUser"
					type="text"
					autocomplete="username"
					spellcheck="false"
					:placeholder="t('e.g. {example}', { example: 'root' })"
					class="h-11 rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 font-mono text-sm text-app-text focus:border-app-accent focus:outline-hidden"
				>
			</div>
			<p class="text-[13px] text-app-text-3">
				{{ prefs.useSecureShellExtension.value
					? t('Opens the Secure Shell extension for Chrome (Settings → Profile).')
					: t('Opens your system’s SSH client via an ssh:// link. If nothing opens, run this command:') }}
			</p>
			<div class="flex items-center gap-2 rounded-[10px] bg-[#0F151D] py-1.5 pl-3 pr-1.5">
				<code class="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-[13px] text-[#E6EBF2]">{{ command }}</code>
				<button
					type="button"
					class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#222B37] px-3 text-[13px] font-medium text-[#E6EBF2] hover:bg-[#2A3442]"
					@click="copyCommand"
				>
					<Copy
						class="h-3.5 w-3.5"
						aria-hidden="true"
					/>
					{{ t('Copy') }}
				</button>
			</div>
		</form>
	</Modal>
</template>

<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { ChevronDown, Copy, ExternalLink, Monitor, SquareTerminal } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '~/components/ui/dropdown-menu';
import { connectLabel, sshCommand, tunnelHostOf, tunnelKind, useTunnelConnect, useTunnelHost } from '~/composables/useTunnelConnect';
import type { Tunnel } from '~/types';
import { t } from '~/utils/i18n';

const props = withDefaults(defineProps<{
	tunnel: Tunnel;
	deviceName?: string;
	/** The device's client id, when the tunnel object doesn't carry it. */
	clientId?: string;
	variant?: 'primary' | 'secondary';
}>(), { deviceName: '', clientId: '', variant: 'secondary' });

const emit = defineEmits<{ (e: 'connected'): void }>();

const uid = useId();
const snackbar = useSnackbar();
const { copy } = useClipboard({ legacy: true });
const { connect, prefs } = useTunnelConnect();
const host = useTunnelHost();
const statusStore = useStatusStore();

onMounted(() => {
	// The connect host can come from the server's tunnel_host setting.
	if (!statusStore.status?.version) statusStore.loadStatus();
});

const kind = computed(() => tunnelKind(props.tunnel));
const label = computed(() => connectLabel(kind.value));
const kindName = computed(() => ({ ssh: 'SSH', rdp: t('Remote Desktop'), http: 'HTTP', https: 'HTTPS', vnc: 'VNC', other: '' })[kind.value]);
const icon = computed(() => (kind.value === 'http' || kind.value === 'https' ? ExternalLink : kind.value === 'ssh' ? SquareTerminal : Monitor));
const clientId = computed(() => props.clientId || props.tunnel.client_id);
const buttonLabel = computed(() => {
	const params = { device: props.deviceName || clientId.value, kind: kindName.value, port: String(props.tunnel.lport) };
	return kind.value === 'http' || kind.value === 'https' ? t('Open {device} ({kind}, port {port})', params) : t('Connect {device} ({kind}, port {port})', params);
});
const target = computed(() => ({ tunnel: props.tunnel, host: tunnelHostOf(props.tunnel, host.value), deviceName: props.deviceName, clientId: clientId.value }));

const sshOpen = ref(false);
const sshUser = ref('');
const userInput = ref<HTMLInputElement | null>(null);
const command = computed(() => sshCommand(target.value, sshUser.value.trim()));

const run = (opts: { sshUser?: string } = {}) => {
	const message = connect(target.value, opts);
	if (message) snackbar.add({ type: 'success', text: message });
	emit('connected');
};

const onClick = async () => {
	if (kind.value === 'ssh') {
		sshUser.value = prefs.sshUsernames.value[clientId.value] ?? '';
		sshOpen.value = true;
		await nextTick();
		userInput.value?.focus();
		return;
	}
	run();
};

const RDP_WAYS = computed(() => [
	{ value: 'microsoft_remote_desktop', label: t('Download an .rdp file') },
	{ value: 'schema_link', label: t('Open an rdp:// link') },
]);
const connectRdp = (way: string) => {
	prefs.rdpConnectionMethod.value = way;
	run();
};

const connectSsh = () => {
	sshOpen.value = false;
	run({ sshUser: sshUser.value });
};

const copyCommand = async () => {
	await copy(command.value);
	snackbar.add({ type: 'success', text: t('SSH command copied') });
};
</script>

<template>
	<!--
		The fields of a new tunnel to a device (state + submit live in useTunnelForm), inside the dialog for a new tunnel.
	-->
	<div>
		<!-- Public ports off: no tunnel can open, so the way in with procy instead. -->
		<div
			v-if="portsOff"
			class="flex flex-col gap-3 text-sm text-app-text-2"
		>
			<p
				role="status"
				class="font-medium text-app-text"
			>
				{{ t('Public ports are off in this organization.') }}
			</p>
			<template v-if="wayIn">
				<p>{{ t('Connect from your computer with procy instead:') }}</p>
				<CommandLine
					:command="wayIn"
					:label="t('the procy command for {device}', { device: deviceName })"
				/>
			</template>
			<p>
				<AppRich :text="t('For any other port: {command}')">
					<template #command>
						<code class="font-mono text-[13px] text-app-text">{{ forwardHint }}</code>
					</template>
				</AppRich>
			</p>
			<ul class="flex list-disc flex-col gap-1 pl-5 text-[13px] text-app-text-3">
				<li
					v-for="note in portsOffNotes()"
					:key="note"
				>
					{{ note }}
				</li>
			</ul>
			<a
				:href="PROCY_DOCS_URL"
				target="_blank"
				rel="noopener"
				class="-my-1 inline-flex min-h-11 items-center self-start text-[13px] text-app-link underline-offset-2 hover:underline"
			>{{ t('Install procy') }}</a>
		</div>
		<form
			v-else
			class="flex flex-col gap-4"
			@submit="onSubmit"
		>
			<!-- 1. Service -->
			<fieldset class="flex min-w-0 flex-col gap-1.5">
				<legend class="mb-1.5 text-[13px] font-medium text-app-text-2">
					{{ t('Service') }}
				</legend>
				<div class="grid grid-cols-2 gap-2">
					<label
						v-for="option in serviceCards"
						:key="option.id"
						:class="[
							'flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border px-2.5 text-sm text-app-text transition-colors',
							formState.service === option.id
								? 'border-app-accent bg-app-accent/5 shadow-[inset_0_0_0_1px_rgb(var(--app-accent))]'
								: 'border-app-border-strong hover:bg-app-hover',
						]"
					>
						<input
							v-model="formState.service"
							type="radio"
							:name="`${uid}-service`"
							:value="option.id"
							class="h-4 w-4 shrink-0 accent-app-accent"
						>
						<span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
						<span
							v-if="option.ports"
							class="shrink-0 font-mono text-xs text-app-text-3"
						>{{ option.ports }}</span>
					</label>
				</div>
			</fieldset>

			<div
				v-if="formState.service === 'forwarding'"
				class="flex flex-col gap-4"
			>
				<CustomThemedSelect
					:id="`${uid}-fwd-service`"
					v-model="formState.forwardingService"
					:label="t('Forwarded service')"
					:placeholder="t('Select…')"
					:options="forwardingServiceOptions"
				/>
				<OpField
					:label="t('Destination IP / hostname')"
					:for-id="`${uid}-fwd-dest`"
					:error="forwardingError ? t('Invalid IP or hostname') : null"
					:help="t('A host reachable from the device.')"
				>
					<OpInput
						:id="`${uid}-fwd-dest`"
						v-model="formState.forwardDestination"
						mono
						:invalid="forwardingError"
						:placeholder="t('e.g. {example}', { example: '192.168.1.20' })"
					/>
				</OpField>
			</div>

			<div class="grid grid-cols-2 gap-3">
				<OpField
					:label="t('Device port')"
					:for-id="`${uid}-port`"
				>
					<OpInput
						:id="`${uid}-port`"
						v-model="formState.port"
						type="number"
						mono
					/>
				</OpField>
				<CustomThemedSelect
					v-if="formState.service === 'other'"
					:id="`${uid}-protocol`"
					v-model="formState.protocol"
					:label="t('Protocol')"
					:placeholder="t('Select…')"
					:options="protocolOptions"
				/>
			</div>

			<!-- Service extras -->
			<OpCheckbox v-if="formState.service === 'rdp' && has('browser_rdp')">
				{{ t('Enable RDP via browser') }}
			</OpCheckbox>
			<div
				v-if="formState.service === 'vnc' && has('browser_vnc')"
				class="flex flex-col gap-1"
			>
				<OpCheckbox>{{ t('Enable NoVNC (VNC via browser)') }}</OpCheckbox>
			</div>
			<div
				v-if="(formState.service === 'http' || formState.service === 'https') && has('http_proxy_tunnels')"
				class="flex flex-col gap-3"
			>
				<OpCheckbox
					v-if="!proxyOnly"
					v-model="formState.http_proxy"
				>
					{{ t('Open in browser via built-in HTTP proxy') }}
				</OpCheckbox>
				<div
					v-if="formState.http_proxy"
					class="flex flex-col gap-3 rounded-[10px] border border-app-border-subtle bg-app-surface-2 p-3"
				>
					<OpField
						:label="t('Overwrite Host header to')"
						:for-id="`${uid}-host-header`"
					>
						<OpInput
							:id="`${uid}-host-header`"
							v-model="formState.host_header"
							mono
						/>
					</OpField>
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<OpField
							:label="t('Require username')"
							:for-id="`${uid}-auth-user`"
						>
							<OpInput
								:id="`${uid}-auth-user`"
								v-model="formState.auth_user"
							/>
						</OpField>
						<OpField
							:label="t('Require password')"
							:for-id="`${uid}-auth-pass`"
						>
							<OpInput
								:id="`${uid}-auth-pass`"
								v-model="formState.auth_password"
								type="password"
							/>
						</OpField>
					</div>
				</div>
			</div>

			<!-- 2. Public (server) port -->
			<fieldset class="flex min-w-0 flex-col gap-1.5">
				<legend class="mb-1.5 text-[13px] font-medium text-app-text-2">
					{{ t('Server port') }}
				</legend>
				<OpSegmented
					v-model="lportMode"
					:options="lportRandomOptions"
					:label="t('Server port')"
					block
				/>
				<OpField
					v-if="formState.lport_random === 'specify'"
					:for-id="`${uid}-lport`"
					:error="lportError ? lportErrorMessage : null"
					:help="t('Allowed server ports: {range} ({excluded} excluded).', { range: '20000–30000', excluded: '1–1024' })"
				>
					<OpInput
						:id="`${uid}-lport`"
						v-model="formState.lport"
						type="number"
						mono
						:aria-label="t('Server port')"
						:invalid="lportError"
					/>
				</OpField>
			</fieldset>

			<!-- 3. ACL -->
			<div class="flex flex-col gap-2">
				<CustomThemedSelect
					:id="`${uid}-acl-model`"
					v-model="formState.acl_model"
					:label="t('Allowed from')"
					:placeholder="t('Select…')"
					:options="aclModelOptions"
				/>
				<OpField
					v-if="formState.acl_model !== 'anyone'"
					:for-id="`${uid}-acl`"
					:help="formState.acl_model === 'current'
						? t('Defaults to your current IP address.')
						: t('Comma-separate IPs or CIDR ranges, e.g. {example}.', { example: '198.51.100.0/24' })"
				>
					<OpInput
						:id="`${uid}-acl`"
						v-model="formState.acl"
						mono
						:aria-label="t('Allowed IP addresses')"
						:readonly="formState.acl_model === 'current'"
						:aria-describedby="`${uid}-acl-help`"
					/>
				</OpField>
				<div
					v-else
					class="flex flex-col gap-1.5 rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-3"
				>
					<p class="flex items-start gap-2 text-[13px] font-medium text-app-warn">
						<TriangleAlert
							class="mt-0.5 h-4 w-4 shrink-0"
							aria-hidden="true"
						/>
						{{ t('Anyone on the internet who finds this port can reach the device.') }}
					</p>
					<OpCheckbox v-model="formState.acl_risk">
						{{ t('I am aware of the risk') }}
					</OpCheckbox>
					<p
						v-if="!formState.acl_risk"
						class="text-xs font-medium text-app-danger"
					>
						{{ t('Please confirm you are aware of the risk.') }}
					</p>
				</div>
			</div>

			<!-- 4. Closing -->
			<fieldset class="flex min-w-0 flex-col gap-2">
				<legend class="mb-1.5 text-[13px] font-medium text-app-text-2">
					{{ t('Close automatically') }}
				</legend>
				<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
					<OpCheckbox v-model="formState.skip_idle_timeout">
						{{ t('After inactivity of') }}
					</OpCheckbox>
					<div class="flex items-center gap-2">
						<OpInput
							v-model="formState.idle_timeout_minutes"
							type="number"
							class="!w-20"
							:aria-label="t('Idle minutes')"
							:readonly="!formState.skip_idle_timeout"
						/>
						<span class="text-sm text-app-text-3">{{ t('min') }}</span>
					</div>
				</div>
				<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
					<OpCheckbox v-model="formState.autoclose_enable">
						{{ t('Destroy after') }}
					</OpCheckbox>
					<div class="flex items-center gap-2">
						<OpInput
							v-model="formState.autoclose_hour"
							type="number"
							class="!w-16"
							:aria-label="t('Hours')"
							:readonly="!formState.autoclose_enable"
						/>
						<span class="text-sm text-app-text-3">{{ t('h') }}</span>
						<OpInput
							v-model="formState.autoclose_minute"
							type="number"
							class="!w-16"
							:aria-label="t('Minutes')"
							:readonly="!formState.autoclose_enable"
						/>
						<span class="text-sm text-app-text-3">{{ t('min') }}</span>
					</div>
				</div>
			</fieldset>

			<!-- Library -->
			<div class="flex flex-col gap-2">
				<OpCheckbox v-model="formState.storeInLibrary">
					{{ t('Store in library for later re-use') }}
				</OpCheckbox>
				<OpField
					v-if="formState.storeInLibrary"
					:for-id="`${uid}-name`"
					:error="formState.name?.length === 0 ? t('Name or hint is required') : null"
				>
					<OpInput
						:id="`${uid}-name`"
						v-model="formState.name"
						:aria-label="t('Name or hint')"
						:placeholder="t('Name or hint')"
						:invalid="formState.name?.length === 0"
					/>
				</OpField>
			</div>

			<p
				v-if="problem"
				role="alert"
				class="rounded-[10px] border border-app-danger/30 bg-app-danger-bg px-3 py-2.5 text-[13px] text-app-danger"
			>
				{{ problem }}
			</p>
			<p
				v-else-if="submitFailed"
				role="alert"
				class="rounded-[10px] border border-app-danger/30 bg-app-danger-bg px-3 py-2.5 text-[13px] text-app-danger"
			>
				{{ t('The server did not create the tunnel. Check that the device port is listening and that no tunnel to it exists yet.') }}
			</p>
			<AppButton
				type="submit"
				class="relative w-full"
				:disabled="isLoading || !isFormValid"
			>
				<Loader2
					v-if="isLoading"
					class="h-4 w-4 animate-spin"
					aria-hidden="true"
				/>
				{{ t('Create tunnel') }}
			</AppButton>
		</form>
	</div>
</template>

<script setup lang="ts">
import type { PropType } from 'vue';
import { Loader2, TriangleAlert } from 'lucide-vue-next';
import { TUNNEL_OPTIONS } from '~/constants';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OpCheckbox from '~/components/operate/OpCheckbox.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import CommandLine from '~/components/drives/CommandLine.vue';
import { useTunnelForm } from '~/composables/tunnels/useTunnelForm';
import { usePublicPorts } from '~/composables/usePublicPorts';
import type { Client } from '~/types';
import { mainSessionKind } from '~/utils/connectSession';
import { t } from '~/utils/i18n';
import { PROCY_DOCS_URL } from '~/utils/ownApp';
import { portsOffNotes, wayInCommand } from '~/utils/publicPorts';

const props = defineProps({
	device: {
		type: Object as PropType<Client>,
		required: true,
	},
});
const emit = defineEmits<{ (e: 'created'): void }>();

const uid = useId();

const publicPorts = usePublicPorts();
void publicPorts.load();
const { mode: portsMode, portsOff } = publicPorts;
const deviceName = computed(() => props.device.name || props.device.id);
const wayInDevice = computed(() => ({ id: props.device.id, name: props.device.name, windows: mainSessionKind(props.device) === 'rdp' }));
const wayIn = computed(() => wayInCommand(wayInDevice.value));
const forwardHint = computed(() => `procy forward ${deviceName.value} PORT`);

const {
	formState,
	lportError,
	lportErrorMessage,
	forwardingError,
	isLoading,
	isFormValid,
	problem,
	handleSubmit,
} = useTunnelForm(props.device);

const shortLabel = (id: string): string | undefined => ({
	ssh: 'SSH',
	rdp: 'RDP',
	vnc: 'VNC',
	realvnc: 'RealVNC', // i18n-ignore
	http: 'HTTP',
	https: 'HTTPS',
	other: t('Other'),
	forwarding: t('Forwarding'),
} as Record<string, string>)[id];
/** The names of TUNNEL_OPTIONS that are words. */
const optionLabel = (option: { id: string; label: string }): string =>
	({ rdp: t('Remote Desktop (RDP)'), other: t('Any Service'), forwarding: t('Service Forwarding') } as Record<string, string>)[option.id] ?? option.label;
const { has } = useCapabilities();
// Without server-port tunnels, only HTTP(S) through the built-in proxy can be created.
const PROXY_SERVICES = ['http', 'https'];
const proxyOnly = computed(() => !has('port_tunnels'));
const offeredOptions = computed(() => TUNNEL_OPTIONS.filter(option => !proxyOnly.value || PROXY_SERVICES.includes(option.id)));
watchEffect(() => {
	if (!proxyOnly.value) return;
	if (!PROXY_SERVICES.includes(formState.service)) formState.service = 'http';
	formState.http_proxy = true;
});

const serviceCards = computed(() => offeredOptions.value.map(option => ({
	id: option.id,
	label: shortLabel(option.id) ?? optionLabel(option),
	ports: option.id === 'other' || option.id === 'realvnc' ? '' : option.ports,
})));
const forwardingServiceOptions = computed(() => offeredOptions.value
	.filter(option => option.id !== 'forwarding')
	.map(option => ({ value: option.id, label: optionLabel(option) })));
const protocolOptions = [
	{ value: 'tcp', label: 'TCP' },
	{ value: 'udp', label: 'UDP' },
	{ value: 'tcp+udp', label: 'TCP + UDP' },
];
const lportRandomOptions = computed(() => [
	{ value: 'random' as const, label: t('Random free port') },
	{ value: 'specify' as const, label: t('Specific port') },
]);
const lportMode = computed({
	get: () => formState.lport_random ?? 'random',
	set: (value: 'random' | 'specify') => {
		formState.lport_random = value;
	},
});
// With an IP list required, "No restrictions" isn't offered.
const aclModelOptions = computed(() => [
	{ value: 'current', label: t('Only my current IP address') },
	{ value: 'specific', label: t('Specific network range') },
	...(portsMode.value === 'list' ? [] : [{ value: 'anyone', label: t('No restrictions (anyone can access)') }]),
]);
watchEffect(() => {
	if (portsMode.value === 'list' && formState.acl_model === 'anyone') formState.acl_model = 'current';
});

const submitFailed = ref(false);
const onSubmit = async (e: Event) => {
	submitFailed.value = false;
	const created = await handleSubmit(e);
	submitFailed.value = !created;
	if (created) emit('created');
};
</script>

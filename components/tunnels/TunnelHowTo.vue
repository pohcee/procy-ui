<template>
	<!-- The command or address to use a tunnel with. -->
	<section
		aria-label="How to connect"
		class="flex flex-col gap-2.5 rounded-xl border border-app-border bg-app-surface p-[18px]"
	>
		<div class="flex items-center justify-between gap-3">
			<h2 class="text-[15px] font-semibold text-app-text">
				Connect to <span class="font-mono">{{ tunnel.client_name }}</span>
			</h2>
			<span :class="['rounded-md px-2 py-[3px] text-xs font-semibold', tunnel.badge.class]">{{ tunnel.badge.label }}</span>
		</div>
		<div class="flex items-center gap-2.5 rounded-[10px] bg-[#0F151D] py-1.5 pl-3.5 pr-1.5">
			<code class="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-[13px] text-[#E6EBF2]">{{ connectCommand }}</code>
			<button
				type="button"
				class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#222B37] px-3 text-[13px] font-medium text-[#E6EBF2] hover:bg-[#2A3442]"
				@click="copyCommand"
			>
				<component
					:is="copied ? Check : Copy"
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
				{{ copied ? 'Copied' : 'Copy' }}
			</button>
		</div>
		<p class="text-[13px] text-app-text-3">
			{{ connectHint }}
		</p>
		<p
			v-if="tunnel.openToAll"
			class="flex items-center gap-1.5 text-[13px] font-medium text-app-warn"
		>
			<TriangleAlert
				class="h-4 w-4 shrink-0"
				aria-hidden="true"
			/>
			Open to any address: anyone on the internet can use this port.
		</p>
		<p
			v-else
			class="text-[13px] text-app-text-3"
		>
			Only <span class="font-mono text-app-text-2">{{ tunnel.acl }}</span>
			<template v-if="ownIp && tunnel.acl.includes(ownIp)">
				(your current IP)
			</template> can use this port.
		</p>
	</section>
</template>

<script setup lang="ts">
import { Check, Copy, TriangleAlert } from 'lucide-vue-next';
import type { TunnelRow } from '~/components/tunnels/TunnelActions.vue';

const props = defineProps<{
	tunnel: TunnelRow;
	/** For tunnels that don't name their own. */
	serverHost: string;
	ownIp?: string;
}>();
const snackbar = useSnackbar();

const hostOf = (tunnel: TunnelRow) => tunnel.tunnel_host || props.serverHost;
const tunnelUrl = (tunnel: TunnelRow) => tunnel.tunnel_url
	|| `${tunnel.scheme === 'https' ? 'https' : 'http'}://${hostOf(tunnel)}:${tunnel.lport}`;

const connectCommand = computed(() => {
	const t = props.tunnel;
	if (t.isSsh) return `ssh -p ${t.lport} <user>@${hostOf(t)}`;
	if (t.isRdp) return `mstsc /v:${hostOf(t)}:${t.lport}`;
	if (t.isWeb) return tunnelUrl(t);
	return `${hostOf(t)}:${t.lport}`;
});
const connectHint = computed(() => {
	const t = props.tunnel;
	if (t.isSsh) return 'Replace <user> with an account on the device.';
	if (t.isRdp) return 'Run on Windows, or download the .rdp file for any RDP client.';
	if (t.isWeb) return 'Open in a browser.';
	return 'Point your client at this address.';
});

const copied = ref(false);
const copyCommand = async () => {
	try {
		await navigator.clipboard.writeText(connectCommand.value);
		copied.value = true;
		setTimeout(() => {
			copied.value = false;
		}, 1500);
	}
	catch {
		snackbar.add({ type: 'error', text: 'Could not copy to the clipboard' });
	}
};
</script>

<!--
	Opens a terminal on a device. A plain link, so no popup blocker applies: a new tab, or the same one on phones.
	Hidden without the server's `browser_terminal` capability or the tunnels permission, disabled while offline.
-->
<template>
	<span
		v-if="canConnect && hasTerminalButton(device)"
		:class="variant === 'header' ? 'inline-flex' : 'contents'"
	>
		<NuxtLink
			v-if="online"
			:to="connectPath(device.id)"
			:target="target"
			:rel="target ? 'noopener' : undefined"
			no-prefetch
			:aria-label="variant === 'row' ? `Open a terminal on ${device.name || device.id}` : undefined"
			:title="variant === 'row' ? 'Terminal' : undefined"
			:class="linkClass"
		>
			<SquareTerminal
				:class="variant === 'phone' ? 'h-[18px] w-[18px]' : 'h-4 w-4'"
				aria-hidden="true"
			/>
			<template v-if="variant !== 'row'">Terminal</template>
		</NuxtLink>
		<span
			v-else
			role="link"
			aria-disabled="true"
			:aria-label="variant === 'row' ? `Terminal: ${device.name || device.id} is offline` : undefined"
			title="The device is offline"
			:class="[linkClass, 'cursor-not-allowed opacity-50']"
		>
			<SquareTerminal
				:class="variant === 'phone' ? 'h-[18px] w-[18px]' : 'h-4 w-4'"
				aria-hidden="true"
			/>
			<template v-if="variant !== 'row'">Terminal</template>
		</span>
		<DropdownMenu v-if="variant === 'header'">
			<DropdownMenuTrigger as-child>
				<button
					type="button"
					aria-label="More ways to connect"
					:disabled="!online"
					class="inline-flex h-11 w-9 items-center justify-center rounded-r-[10px] border-l border-white/25 bg-app-accent text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50"
				>
					<ChevronDown
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				:side-offset="8"
				class="z-40 w-max min-w-[13rem] rounded-xl border border-app-border bg-app-surface p-1.5 text-app-text shadow-lg"
			>
				<DropdownMenuItem
					as-child
					class="flex h-10 w-full items-center rounded-lg px-2.5 text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover"
				>
					<NuxtLink
						:to="connectPath(device.id, { other: true })"
						:target="target"
						:rel="target ? 'noopener' : undefined"
						no-prefetch
					>
						Other connection…
					</NuxtLink>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</span>
</template>

<script setup lang="ts">
import { ChevronDown, SquareTerminal } from 'lucide-vue-next';
import { isClientOnline } from '~/components/device/deviceHelpers';
import type { Client } from '~/types';
import { connectPath, hasTerminalButton } from '~/utils/connectSession';

const props = defineProps<{
	device: Client;
	/** The device page's main button (with the menu), the same on a phone, or an icon in the device list. */
	variant: 'header' | 'phone' | 'row';
}>();

const { canConnect, target } = useConnect();
const online = computed(() => isClientOnline(props.device));
const linkClass = computed(() => ({
	header: 'inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-l-[10px] bg-app-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent',
	phone: 'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-app-accent text-[15px] font-semibold text-white hover:bg-app-accent-hover',
	row: 'inline-flex h-11 w-11 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text md:h-9 md:w-9',
}[props.variant]));
</script>

<!--
	Opens a session on a device: a terminal, or a remote desktop on Windows. In the browser it is a plain link, so no
	popup blocker applies: a new tab, or the same one on phones. Or in the user's own app (Settings → Profile).
	Hidden without a way to connect or a known device, disabled while offline.
-->
<template>
	<span
		v-if="session"
		:class="variant === 'header' ? 'inline-flex' : 'contents'"
	>
		<component
			:is="!online ? 'span' : session.method === 'browser' ? NuxtLinkComp : 'button'"
			v-bind="mainProps"
			:class="[
				linkClass,
				variant === 'header' ? (menu.length ? 'rounded-l-[10px]' : 'rounded-[10px]') : '',
				online ? '' : 'cursor-not-allowed opacity-50',
			]"
		>
			<component
				:is="session.kind === 'rdp' ? Monitor : SquareTerminal"
				:class="variant === 'phone' ? 'h-[18px] w-[18px]' : 'h-4 w-4'"
				aria-hidden="true"
			/>
			<template v-if="variant !== 'row'">
				{{ variant === 'phone' && session.kind === 'rdp' ? 'Desktop' : label }}
			</template>
		</component>
		<DropdownMenu
			v-if="variant === 'header' && menu.length"
			@update:open="open => open && checkRdp()"
		>
			<DropdownMenuTrigger as-child>
				<button
					type="button"
					aria-label="More ways to connect"
					:disabled="!online"
					class="inline-flex h-11 w-9 items-center justify-center rounded-r-[10px] border-l border-white/25 bg-app-accent text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50"
					@pointerenter="checkRdp"
					@focus="checkRdp"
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
				<template
					v-for="item in menu"
					:key="item.label"
				>
					<DropdownMenuItem
						v-if="item.to"
						as-child
						:class="itemClass"
					>
						<NuxtLink
							:to="item.to"
							:target="target"
							:rel="target ? 'noopener' : undefined"
							no-prefetch
						>
							{{ item.label }}
						</NuxtLink>
					</DropdownMenuItem>
					<DropdownMenuItem
						v-else
						:class="itemClass"
						@select="ownApp.open(device, session.kind)"
					>
						{{ item.label }}
					</DropdownMenuItem>
				</template>
			</DropdownMenuContent>
		</DropdownMenu>
	</span>
</template>

<script setup lang="ts">
import { ChevronDown, Monitor, SquareTerminal } from 'lucide-vue-next';
import { isClientOnline } from '~/components/device/deviceHelpers';
import { useOwnApp, useRdpCredentials, useSessionMethods } from '~/composables/useOwnApp';
import type { Client } from '~/types';
import { connectPath } from '~/utils/connectSession';
import { appName } from '~/utils/ownApp';

const props = defineProps<{
	device: Client;
	/** The device page's main button (with the menu), the same on a phone, or an icon in the device list. */
	variant: 'header' | 'phone' | 'row';
}>();

const NuxtLinkComp = resolveComponent('NuxtLink');

const { canConnect, target } = useConnect();
const { mainSession, offered } = useSessionMethods();
const ownApp = useOwnApp();
const online = computed(() => isClientOnline(props.device));
const session = computed(() => mainSession(props.device));
const label = computed(() => (session.value?.kind === 'rdp' ? 'Remote desktop' : 'Terminal'));
const deviceName = computed(() => props.device.name || props.device.id);

const mainProps = computed(() => {
	const { kind, method } = session.value!;
	const row = props.variant === 'row';
	if (!online.value) {
		return {
			'role': method === 'browser' ? 'link' : 'button',
			'aria-disabled': 'true',
			'aria-label': row ? `${label.value}: ${deviceName.value} is offline` : undefined,
			'title': 'The device is offline',
		};
	}
	const name = row
		? { 'aria-label': `Open a ${kind === 'rdp' ? 'remote desktop' : 'terminal'} on ${deviceName.value}`, 'title': label.value }
		: {};
	if (method === 'browser') {
		return {
			...name,
			to: connectPath(props.device.id, {}, kind),
			target: target.value,
			rel: target.value ? 'noopener' : undefined,
			noPrefetch: true,
		};
	}
	return { ...name, type: 'button', title: `Opens in your ${appName(kind)}`, onClick: () => ownApp.open(props.device, kind) };
});

// Other devices than Windows offer a remote desktop too when they have a credential for it.
const { check, hasRdp } = useRdpCredentials();
const checkRdp = () => {
	if (session.value?.kind === 'ssh' && online.value) void check(props.device.id);
};

/** The other ways. Entries without an address open the own app. */
const menu = computed<{ label: string; to?: string }[]>(() => {
	if (!session.value) return [];
	const { kind, method } = session.value;
	const { browser, app } = offered(kind);
	const { id } = props.device;
	const desktop = offered('rdp').browser;
	return [
		...(browser && method === 'app' ? [{ label: 'Open in the browser', to: connectPath(id, {}, kind) }] : []),
		...(app ? [{ label: `Open in my ${appName(kind)}` }] : []),
		...(canConnect.value && kind === 'rdp' ? [{ label: 'Terminal', to: connectPath(id) }] : []),
		...(desktop && kind === 'ssh' && hasRdp(id) ? [{ label: 'Remote desktop', to: connectPath(id, {}, 'rdp') }] : []),
		...(canConnect.value ? [{ label: 'Other connection…', to: connectPath(id, { other: true }, desktop ? kind : 'ssh') }] : []),
	];
});

const itemClass = 'flex h-11 w-full cursor-pointer items-center rounded-lg px-2.5 text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover';
const linkClass = computed(() => ({
	header: 'inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-app-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent',
	phone: 'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-app-accent text-[15px] font-semibold text-white hover:bg-app-accent-hover',
	row: 'inline-flex h-11 w-11 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text md:h-9 md:w-9',
}[props.variant]));
</script>

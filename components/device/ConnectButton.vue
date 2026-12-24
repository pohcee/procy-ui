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
			:is="!usable ? 'span' : session.method === 'browser' || needsRequest ? NuxtLinkComp : 'button'"
			v-bind="mainProps"
			:class="[
				linkClass,
				variant === 'header' ? (menu.length ? 'rounded-l-[10px]' : 'rounded-[10px]') : '',
				usable ? '' : 'cursor-not-allowed opacity-50',
			]"
		>
			<component
				:is="needsRequest && usable ? Lock : session.kind === 'rdp' ? Monitor : SquareTerminal"
				:class="variant === 'phone' ? 'h-[18px] w-[18px]' : 'h-4 w-4'"
				aria-hidden="true"
			/>
			<template v-if="variant !== 'row'">
				{{ variant === 'phone' && session.kind === 'rdp' ? t('Desktop') : label }}
			</template>
		</component>
		<DropdownMenu
			v-if="variant === 'header' && menu.length"
			@update:open="open => open && checkSaved()"
		>
			<DropdownMenuTrigger as-child>
				<button
					type="button"
					:aria-label="t('More ways to connect')"
					:disabled="!usable || needsRequest"
					class="inline-flex h-11 w-9 items-center justify-center rounded-r-[10px] border-l border-white/25 bg-app-accent text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50"
					@pointerenter="checkSaved"
					@focus="checkSaved"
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
import { t } from '~/utils/i18n';
import { ChevronDown, Lock, Monitor, SquareTerminal } from 'lucide-vue-next';
import { isClientOnline } from '~/components/device/deviceHelpers';
import { useOwnApp, useSavedSessions, useSessionMethods } from '~/composables/useOwnApp';
import type { Client } from '~/types';
import { needsRequestText } from '~/utils/accessRequests';
import { connectPath, mainSessionKind, otherConnection } from '~/utils/connectSession';
import { refusesServer, refusesServerText } from '~/utils/publicPorts';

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
/** The I-4 sentence when the device doesn't accept connections made by the server, else ''. */
const refused = computed(() => (refusesServer(props.device)
	? refusesServerText({ id: props.device.id, name: props.device.name, windows: mainSessionKind(props.device) === 'rdp' })
	: ''));
const usable = computed(() => online.value && !refused.value);
const session = computed(() => mainSession(props.device));
const label = computed(() => (session.value?.kind === 'rdp' ? t('Remote desktop') : t('Terminal')));
const deviceName = computed(() => props.device.name || props.device.id);
/** The device needs an approved access request, and none runs: the button leads to the form on the device page. */
const accessRequests = useAccessRequests();
const needsRequest = computed(() => accessRequests.blocked(props.device.id,
	session.value?.method !== 'browser' ? false : session.value?.kind === 'rdp' ? 'desktop' : session.value?.kind === 'ssh' ? 'terminal' : false));

const mainProps = computed(() => {
	const { kind, method } = session.value!;
	const row = props.variant === 'row';
	if (!online.value) {
		return {
			'role': method === 'browser' ? 'link' : 'button',
			'aria-disabled': 'true',
			// i18n-ignore -- the button's name, then the sentence
			'aria-label': row ? `${label.value}: ${t('{device} is offline', { device: deviceName.value })}` : undefined,
			'title': t('The device is offline'),
		};
	}
	// The website's terminal and desktop, and the tunnel for an own app, are connections the server makes.
	if (refused.value) {
		return {
			'role': method === 'browser' ? 'link' : 'button',
			'aria-disabled': 'true',
			'aria-label': row ? `${label.value}: ${refused.value}` : undefined,
			'title': refused.value,
		};
	}
	if (needsRequest.value) {
		return {
			'to': `/dashboard/${encodeURIComponent(props.device.id)}#access-request`,
			// i18n-ignore -- the button's name, then the sentence
			'aria-label': row ? `${label.value}: ${t('{device} needs an approved access request', { device: deviceName.value })}` : undefined,
			'title': row ? t('Needs an approved access request. Ask on the device page.') : needsRequestText(),
		};
	}
	const name = row
		? {
				'aria-label': kind === 'rdp'
					? t('Open a remote desktop on {device}', { device: deviceName.value })
					: t('Open a terminal on {device}', { device: deviceName.value }),
				'title': label.value,
			}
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
	return { ...name, type: 'button', title: kind === 'rdp' ? t('Opens in your remote desktop app') : t('Opens in your SSH app'), onClick: () => ownApp.open(props.device, kind) };
});

// SSH on Windows, where few devices run an SSH server, and a remote desktop elsewhere: only with a credential for it.
const { check, has } = useSavedSessions();
const checkSaved = () => {
	if (session.value && usable.value) void check(props.device.id);
};

/** The other ways. Entries without an address open the own app. */
const menu = computed<{ label: string; to?: string }[]>(() => {
	if (!session.value) return [];
	const { kind, method } = session.value;
	const { browser, app } = offered(kind);
	const { id } = props.device;
	const other = canConnect.value ? otherConnection(kind, has(id, 'ssh'), offered('rdp').browser) : null;
	return [
		...(browser && method === 'app' ? [{ label: t('Open in the browser'), to: connectPath(id, {}, kind) }] : []),
		...(app ? [{ label: kind === 'rdp' ? t('Open in my remote desktop app') : t('Open in my SSH app') }] : []),
		...(canConnect.value && kind === 'rdp' && has(id, 'ssh') ? [{ label: t('Terminal'), to: connectPath(id) }] : []),
		...(kind === 'ssh' && has(id, 'rdp') && offered('rdp').browser ? [{ label: t('Remote desktop'), to: connectPath(id, {}, 'rdp') }] : []),
		...(other ? [{ label: t('Other connection…'), to: connectPath(id, { other: true }, other) }] : []),
	];
});

const itemClass = 'flex h-11 w-full cursor-pointer items-center rounded-lg px-2.5 text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover';
const linkClass = computed(() => ({
	header: 'inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-app-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-app-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent',
	phone: 'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-app-accent text-[15px] font-semibold text-white hover:bg-app-accent-hover',
	row: 'inline-flex h-11 w-11 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text md:h-9 md:w-9',
}[props.variant]));
</script>

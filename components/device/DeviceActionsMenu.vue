<template>
	<DropdownMenu @update:open="open => open && checkSaved()">
		<DropdownMenuTrigger as-child>
			<button
				type="button"
				:aria-label="device?.name ? t('More actions for {device}', { device: device.name }) : t('More actions for this device')"
				:class="[
					'inline-flex items-center justify-center text-app-text-2 hover:bg-app-hover hover:text-app-text',
					bordered ? 'h-11 w-11 rounded-[10px] border border-app-border-strong bg-app-surface' : small ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-[10px]',
				]"
				@pointerenter="checkSaved"
				@focus="checkSaved"
			>
				<MoreHorizontal
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</DropdownMenuTrigger>
		<DropdownMenuContent
			align="end"
			:side-offset="8"
			class="z-40 max-h-[var(--reka-dropdown-menu-content-available-height)] w-max min-w-[14rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-app-border bg-app-surface p-1.5 text-left text-app-text shadow-lg"
		>
			<!-- Links, so that a new tab opens without a popup blocker in the way. -->
			<template
				v-for="item in connectItems"
				:key="item.label"
			>
				<DropdownMenuItem
					v-if="item.to"
					as-child
					:class="connectItemClass"
				>
					<NuxtLink
						:to="item.to"
						:target="target"
						:rel="target ? 'noopener' : undefined"
						no-prefetch
					>
						<component
							:is="item.icon"
							class="h-4 w-4 shrink-0 text-app-text-3"
							aria-hidden="true"
						/>
						{{ item.label }}
					</NuxtLink>
				</DropdownMenuItem>
				<DropdownMenuItem
					v-else
					:class="connectItemClass"
					@select="ownApp.open(device, item.app!)"
				>
					<component
						:is="item.icon"
						class="h-4 w-4 shrink-0 text-app-text-3"
						aria-hidden="true"
					/>
					{{ item.label }}
				</DropdownMenuItem>
			</template>
			<DropdownMenuItem
				v-for="item in items"
				:key="item.id"
				:class="[
					'flex h-11 w-full md:h-10 items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-left text-sm focus:bg-app-hover data-[highlighted]:bg-app-hover',
					item.danger ? 'text-app-danger focus:text-app-danger' : 'text-app-text focus:text-app-text',
				]"
				@select="emit('action', item.id)"
			>
				<component
					:is="item.icon"
					:class="['h-4 w-4 shrink-0', item.danger ? 'text-app-danger' : 'text-app-text-3']"
					aria-hidden="true"
				/>
				{{ item.label }}
			</DropdownMenuItem>
		</DropdownMenuContent>
	</DropdownMenu>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import type { Component } from 'vue';
import { ArrowRightLeft, Cable, ClipboardCopy, FileClock, KeyRound, Monitor, MoreHorizontal, RefreshCw, SlidersHorizontal, SquareTerminal, Star, Tags, Terminal, Trash2 } from 'lucide-vue-next';
import type { Client } from '~/types';
import { isClientOnline, useFavoriteDevices } from '~/components/device/deviceHelpers';
import { useOwnApp, useSavedSessions, useSessionMethods } from '~/composables/useOwnApp';
import { connectPath, mainSessionKind, offersSession, otherConnection } from '~/utils/connectSession';
import { canOfferMove } from '~/utils/deviceMove';
import type { SessionKind } from '~/utils/ownApp';

const props = defineProps<{
	device?: Partial<Client>;
	bordered?: boolean;
	small?: boolean;
	/** Row menu in the device list: adds navigation-type entries. */
	list?: boolean;
}>();

const emit = defineEmits<{
	(e: 'action', action: string): void;
}>();

const { isFavorite } = useFavoriteDevices();
const { canCreateTunnels } = useCapabilities();
const { orgs } = useMembership();
const { isAdmin } = useIsAdmin();
// only for administrators of more than one organization (the server checks the target)
const canMove = computed(() => canOfferMove(orgs.value, isAdmin.value));

// Every way to connect: in the browser (with an address), or in an app of the user's own. A remote desktop is for
// Windows and SSH for the others; with a credential for it, a device offers the other one too. Nothing to open while
// the device is offline.
const { canConnect, target } = useConnect();
const { offered } = useSessionMethods();
const { check, has } = useSavedSessions();
const ownApp = useOwnApp();
const connectItemClass = 'flex h-11 w-full md:h-10 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-left text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover';
const checkSaved = () => {
	if (isClientOnline(props.device)) void check(props.device?.id);
};
// A device that needs an approved access request, and none runs: nothing to open, and its tags can't be changed.
const accessRequests = useAccessRequests();
const needsRequest = computed(() => accessRequests.blocked(props.device?.id));
const connectItems = computed<{ label: string; icon: Component; to?: string; app?: SessionKind }[]>(() => {
	const id = props.device?.id;
	if (!id || !isClientOnline(props.device) || needsRequest.value) return [];
	const main = mainSessionKind(props.device);
	const ways = (kind: SessionKind) => (offersSession(main, kind, has(id, kind)) ? offered(kind) : { browser: false, app: false });
	const ssh = ways('ssh');
	const rdp = ways('rdp');
	const other = canConnect.value ? otherConnection(main, has(id, 'ssh'), offered('rdp').browser) : null;
	return [
		...(ssh.browser ? [{ to: connectPath(id), label: t('Terminal'), icon: SquareTerminal }] : []),
		...(ssh.app ? [{ app: 'ssh' as const, label: t('Open in my SSH app'), icon: SquareTerminal }] : []),
		...(rdp.browser ? [{ to: connectPath(id, {}, 'rdp'), label: t('Remote desktop'), icon: Monitor }] : []),
		...(rdp.app ? [{ app: 'rdp' as const, label: t('Open in my remote desktop app'), icon: Monitor }] : []),
		...(other ? [{ to: connectPath(id, { other: true }, other), label: t('Other connection…'), icon: SlidersHorizontal }] : []),
	];
});

interface MenuItem { id: string; label: string; icon: Component; danger?: boolean }

const items = computed<MenuItem[]>(() => {
	const fav = isFavorite(props.device?.id);
	const favItem = { id: 'favorite', label: fav ? t('Remove from favorites') : t('Add to favorites'), icon: Star };
	const deleteItem = { id: 'delete', label: t('Delete device…'), icon: Trash2, danger: true };
	const moveItems = canMove.value ? [{ id: 'move', label: t('Move to organization…'), icon: ArrowRightLeft }] : [];
	if (props.list) {
		return [
			{ id: 'command', label: t('Run command'), icon: Terminal },
			...(canCreateTunnels.value ? [{ id: 'tunnel', label: t('Open tunnel'), icon: Cable }] : []),
			favItem,
			{ id: 'copy-id', label: t('Copy client ID'), icon: ClipboardCopy },
			...moveItems,
			deleteItem,
		];
	}
	return [
		...(needsRequest.value ? [] : [{ id: 'tags', label: t('Edit tags & labels'), icon: Tags }]),
		{ id: 'reload', label: t('Reload device data'), icon: RefreshCw },
		favItem,
		{ id: 'copy-id', label: t('Copy client ID'), icon: ClipboardCopy },
		{ id: 'audit', label: t('View audit log'), icon: FileClock },
		...(props.device?.client_auth_id ? [{ id: 'client-access', label: t('Client access credentials'), icon: KeyRound }] : []),
		...moveItems,
		deleteItem,
	];
});
</script>

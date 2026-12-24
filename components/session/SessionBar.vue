<template>
	<header
		:class="['flex shrink-0 items-center border-b border-app-border bg-app-surface text-app-text', phone ? 'h-11 gap-1 pr-1' : 'h-10 gap-0.5 pl-3 pr-1.5']"
	>
		<button
			v-if="phone"
			type="button"
			aria-label="Back to the device"
			class="inline-flex h-11 w-11 flex-none items-center justify-center"
			@click="emit('back')"
		>
			<ChevronLeft
				class="h-5 w-5"
				aria-hidden="true"
			/>
		</button>
		<span
			:class="['h-2 w-2 flex-none rounded-full', dot]"
			role="img"
			:aria-label="status"
			:title="status"
		/>
		<span class="ml-1.5 min-w-0 truncate font-mono text-[13px] font-medium">{{ deviceName }}</span>
		<span
			v-if="username"
			class="ml-2 min-w-0 flex-none truncate text-[13px] text-app-text-3"
			:title="keyName ? `Signed in with your key “${keyName}”` : credentialLabel ? `Signed in with “${credentialLabel}”` : undefined"
		>{{ username }}</span>
		<span
			v-if="badge"
			:class="['ml-2 inline-flex flex-none items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium', badge.on ? 'bg-app-danger-bg text-app-danger' : 'bg-app-chip text-app-text-3']"
			role="status"
			:title="badge.title"
			:aria-label="`${badge.label}. ${badge.title}`"
		>
			<span
				:class="['h-2 w-2 flex-none rounded-full', badge.on ? 'bg-app-danger' : 'border border-current']"
				aria-hidden="true"
			/>
			<span
				v-if="!phone"
				aria-hidden="true"
			>{{ badge.label }}</span>
		</span>
		<div class="flex-1" />

		<button
			v-if="hasFiles"
			type="button"
			:class="phone ? 'inline-flex h-11 w-11 flex-none items-center justify-center text-app-text-2' : 'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-app-text-2 hover:bg-app-hover hover:text-app-text'"
			:aria-label="phone ? (filesBusy ? 'Files, uploading' : 'Files') : undefined"
			title="Files of the device"
			:aria-expanded="filesOpen"
			@click="emit('files')"
		>
			<component
				:is="filesBusy && !filesOpen ? LoaderCircle : Folder"
				:class="[phone ? 'h-5 w-5' : 'h-4 w-4', filesBusy && !filesOpen ? 'animate-spin motion-reduce:animate-none' : '']"
				aria-hidden="true"
			/>
			<template v-if="!phone">
				Files
			</template>
		</button>
		<template v-if="!phone">
			<button
				v-if="!desktop"
				type="button"
				:class="iconButton"
				aria-label="Search"
				title="Search (Ctrl+Shift+F)"
				@click="emit('search')"
			>
				<Search
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
			<DropdownMenu v-if="live">
				<DropdownMenuTrigger as-child>
					<button
						type="button"
						:class="iconButton"
						aria-label="Send a key"
						title="Send a key the browser keeps for itself"
					>
						<Keyboard
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					:class="menuClass"
					@close-auto-focus="refocus"
				>
					<div class="px-2.5 pb-1 pt-1.5 text-xs text-app-text-3">
						Send to the device
					</div>
					<template v-if="desktop">
						<DropdownMenuItem
							v-for="c in CHORDS"
							:key="c.label"
							:class="itemClass"
							@select="emit('chord', c.keys)"
						>
							{{ c.label }}
						</DropdownMenuItem>
					</template>
					<template v-else>
						<DropdownMenuItem
							v-for="k in browserKeys"
							:key="k.label"
							:class="itemClass"
							@select="emit('press', k.key, k.mods)"
						>
							{{ k.label }}
						</DropdownMenuItem>
					</template>
				</DropdownMenuContent>
			</DropdownMenu>
			<button
				type="button"
				:class="iconButton"
				aria-label="Settings"
				title="Settings"
				:aria-expanded="settingsOpen"
				@click="emit('settings')"
			>
				<Settings
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
			<button
				v-if="canFullscreen"
				type="button"
				:class="iconButton"
				:aria-label="fullscreen ? 'Leave full screen' : 'Full screen'"
				:title="fullscreen ? 'Leave full screen' : 'Full screen'"
				@click="emit('fullscreen')"
			>
				<component
					:is="fullscreen ? Minimize : Maximize"
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
			<a
				v-if="!desktop"
				:href="newHref"
				target="_blank"
				rel="noopener"
				class="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-app-text-2 hover:bg-app-hover hover:text-app-text"
				title="Another terminal on this device"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>New
			</a>
			<button
				v-if="live"
				type="button"
				class="inline-flex h-8 items-center rounded-lg px-2.5 text-[13px] font-medium text-app-danger hover:bg-app-danger-bg"
				@click="emit('disconnect')"
			>
				Disconnect
			</button>
		</template>

		<DropdownMenu>
			<DropdownMenuTrigger as-child>
				<button
					type="button"
					:class="phone ? 'inline-flex h-11 w-11 flex-none items-center justify-center' : iconButton"
					aria-label="More"
				>
					<EllipsisVertical
						:class="phone ? 'h-5 w-5' : 'h-4 w-4'"
						aria-hidden="true"
					/>
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				:class="menuClass"
				@close-auto-focus="refocus"
			>
				<DropdownMenuItem
					v-for="item in items"
					:key="item.id"
					:class="[itemClass, item.danger ? 'text-app-danger focus:text-app-danger' : '']"
					@select="emit('menu', item.id)"
				>
					<component
						:is="item.icon"
						:class="['h-4 w-4 shrink-0', item.danger ? '' : 'text-app-text-3']"
						aria-hidden="true"
					/>
					{{ item.label }}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</header>
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import {
	ChevronLeft, ClipboardPaste, Copy, Download, EllipsisVertical, Folder, Keyboard, KeyRound, LoaderCircle, Maximize, Minimize, Plus, Scaling, Search, Settings, SlidersHorizontal, Unplug,
} from 'lucide-vue-next';
import { CHORDS } from '~/utils/desktopKeys';
import { recordingBadge, type SessionRecording } from '~/utils/recordings';
import type { SessionState } from '~/utils/remoteSessionProtocol';
import type { KeyName, Modifiers } from '~/utils/terminalKeys';

export type BarAction = 'paste' | 'copy' | 'search' | 'settings' | 'download' | 'keybar' | 'add-key' | 'other' | 'disconnect' | 'scale';

const props = defineProps<{
	deviceName: string;
	username: string;
	credentialLabel: string;
	/** The user's own SSH key that signed in. */
	keyName?: string;
	/** Offer to put the user's SSH key on the device. */
	canAddKey?: boolean;
	state: SessionState;
	phone: boolean;
	canFullscreen: boolean;
	fullscreen: boolean;
	settingsOpen: boolean;
	/** The server offers the files of the device. */
	hasFiles?: boolean;
	filesOpen?: boolean;
	filesBusy?: boolean;
	keyBar: boolean;
	newHref: string;
	/** For a remote desktop: how it is shown, whether there is text to copy from it, and whether it has no clipboard. */
	desktop?: { scale: 'fit' | 'actual'; copy: boolean; noClipboard?: boolean };
	/** Whether the server records this session (its output, or a desktop's pictures). */
	recording?: SessionRecording;
}>();
const emit = defineEmits<{
	(e: 'back' | 'files' | 'search' | 'settings' | 'fullscreen' | 'disconnect' | 'refocus'): void;
	(e: 'press', key: KeyName | { text: string }, mods: Modifiers): void;
	(e: 'chord', keys: number[]): void;
	(e: 'menu', action: BarAction): void;
}>();

const live = computed(() => props.state.kind === 'ready' || props.state.kind === 'reconnecting');
const badge = computed(() => recordingBadge(props.recording ?? '', !!props.desktop));
const status = computed(() => ({
	idle: 'Not connected', connecting: 'Connecting', signing_in: 'Signing in', auth: 'Waiting for a sign-in', prompt: 'Waiting for an answer', passphrase: 'Waiting for a passphrase',
	host_key: 'Identity changed', ready: 'Connected', reconnecting: 'Reconnecting', ended: 'Disconnected', error: 'Not connected',
}[props.state.kind]));
const dot = computed(() => {
	if (props.state.kind === 'ready') return 'bg-[#22C55E]';
	if (props.state.kind === 'ended' || props.state.kind === 'error' || props.state.kind === 'idle') return 'border-2 border-app-text-4';
	return 'animate-pulse bg-[#F5A524]';
});

const iconButton = 'inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text';
const menuClass = 'z-40 w-max min-w-[13rem] rounded-xl border border-app-border bg-app-surface p-1.5 text-left text-app-text shadow-lg';
const itemClass = computed(() => [
	'flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover',
	props.phone ? 'h-11' : 'h-9',
]);

const ctrl = { ctrl: true };
const browserKeys: { label: string; key: KeyName | { text: string }; mods: Modifiers }[] = [
	{ label: 'Ctrl+W', key: { text: 'w' }, mods: ctrl },
	{ label: 'Ctrl+T', key: { text: 't' }, mods: ctrl },
	{ label: 'Ctrl+N', key: { text: 'n' }, mods: ctrl },
	{ label: 'F11', key: 'F11', mods: {} },
];

const items = computed(() => {
	const list: { id: BarAction; label: string; icon: Component; danger?: boolean; when?: boolean }[] = [
		{ id: 'copy', label: props.desktop ? 'Copy the desktop’s clipboard' : 'Copy selection', icon: Copy, when: props.desktop ? props.desktop.copy : !props.phone },
		{ id: 'paste', label: 'Paste', icon: ClipboardPaste, when: live.value && !props.desktop?.noClipboard },
		{ id: 'search', label: 'Search', icon: Search, when: props.phone && !props.desktop },
		{ id: 'scale', label: props.desktop?.scale === 'actual' ? 'Fit to the window' : 'Actual size', icon: Scaling, when: !!props.desktop },
		{ id: 'settings', label: 'Settings', icon: Settings, when: props.phone },
		{ id: 'keybar', label: props.keyBar ? 'Hide the key bar' : 'Show the key bar', icon: Keyboard },
		{ id: 'download', label: 'Download the output', icon: Download, when: !props.desktop },
		{ id: 'add-key', label: 'Add my key to this device…', icon: KeyRound, when: props.canAddKey },
		{ id: 'other', label: 'Other connection…', icon: SlidersHorizontal },
		{ id: 'disconnect', label: 'Disconnect', icon: Unplug, danger: true, when: props.phone && live.value },
	];
	return list.filter(i => i.when !== false);
});

function refocus(e: Event) {
	e.preventDefault();
	emit('refocus');
}
</script>

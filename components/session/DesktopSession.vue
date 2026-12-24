<!--
	A remote desktop of a device, in its own tab (full screen on a phone): /connect/<device>?type=rdp. The counterpart of
	the terminal in pages/connect/[id].vue: it connects at once, and shows only what the server asks for on the way.
-->
<template>
	<div class="relative flex min-h-0 flex-1 flex-col">
		<SessionBar
			v-show="headerShown"
			:class="fullscreen ? 'absolute inset-x-0 top-0 z-30' : ''"
			:style="{ paddingTop: fullscreen ? undefined : 'env(safe-area-inset-top)', height: fullscreen ? undefined : `calc(${phone ? 44 : 40}px + env(safe-area-inset-top))` }"
			:device-name="deviceName"
			:username="info?.username ?? ''"
			:credential-label="info?.credentialLabel ?? ''"
			:state="state"
			:phone="phone"
			:can-fullscreen="canFullscreen"
			:fullscreen="fullscreen"
			:settings-open="settingsOpen"
			:key-bar="keyBar"
			new-href=""
			:desktop="{ scale: settings.scale, copy: !!remoteText && !noClipboard, noClipboard }"
			:recording="barRecording"
			@back="goBack"
			@settings="settingsOpen = !settingsOpen"
			@fullscreen="toggleFullscreen"
			@disconnect="session.disconnect()"
			@refocus="focusDesktop"
			@chord="keys => view?.tap(keys)"
			@menu="onMenu"
			@mouseleave="barShown = false"
		/>

		<main class="relative flex min-h-0 flex-1 flex-col">
			<!-- Full screen: the bar comes back at the top edge. -->
			<div
				v-if="fullscreen && !barShown"
				class="absolute inset-x-0 top-0 z-30 h-1"
				@mouseenter="barShown = true"
			/>
			<!-- Without the bar, the desktop still says that it is recorded. -->
			<span
				v-if="!headerShown && hiddenBadge"
				class="pointer-events-none absolute right-2 top-2 z-20 inline-flex items-center gap-1.5 rounded-full bg-app-surface/80 px-2 py-0.5 text-xs font-medium text-app-danger shadow"
				role="status"
				:aria-label="`${hiddenBadge.label}. ${hiddenBadge.title}`"
			>
				<span
					class="h-2 w-2 flex-none rounded-full bg-app-danger"
					aria-hidden="true"
				/>
				<span aria-hidden="true">{{ hiddenBadge.label }}</span>
			</span>
			<DesktopView
				ref="view"
				:name="deviceName"
				:settings="settings"
				:touch="touch"
				:keyboard-open="keyboardOpen"
				:dimmed="state.kind !== 'ready'"
				:no-clipboard="noClipboard"
				@data="bytes => session.input(bytes)"
				@clipboard="onClipboard"
				@cut="say(t('The text is too long: only the first 256 KB were pasted.'))"
				@leave="leaveDesktop"
				@typed="releaseHeld"
				@shown="hasPicture = true"
			/>

			<DesktopSettings
				v-if="settingsOpen"
				:settings="settings"
				:changed="settingsChanged"
				:touch="touch"
				@change="change"
				@save-default="saveDefault"
				@close="closeSettings"
			/>

			<!-- What is going on, without covering the picture -->
			<div
				class="pointer-events-none absolute inset-x-0 top-2 z-10 flex flex-col items-center gap-2 px-3"
				role="status"
			>
				<div
					v-if="pill"
					class="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-full border border-app-border bg-app-surface py-1 pl-3.5 pr-3.5 text-[13px] font-medium text-app-text shadow-lg"
				>
					<LoaderCircle
						class="h-4 w-4 flex-none animate-spin text-app-text-3"
						aria-hidden="true"
					/>
					<span class="min-w-0 truncate py-1">{{ pill }}</span>
					<button
						v-if="state.kind === 'reconnecting' && state.retryAt !== null"
						type="button"
						class="-my-1 -mr-3.5 h-11 flex-none rounded-full px-3.5 text-app-link hover:underline sm:h-9"
						@click="session.retryNow()"
					>
						{{ t('Try now') }}
					</button>
				</div>
				<!-- Before the desktop opens: the organization records desktops. -->
				<div
					v-if="recordedNotice"
					class="pointer-events-auto flex max-w-[560px] items-start gap-2.5 rounded-xl border border-app-border bg-app-surface px-3.5 py-2.5 text-[13px] text-app-text shadow-lg"
				>
					<span
						class="mt-1 h-2 w-2 flex-none rounded-full bg-app-danger"
						aria-hidden="true"
					/>
					<span class="min-w-0">{{ recordedNotice }}</span>
				</div>
				<div
					v-if="notice"
					class="pointer-events-auto flex max-w-[560px] items-center gap-2 rounded-xl border border-app-border bg-app-surface py-2 pl-3.5 pr-2 text-[13px] text-app-text shadow-lg"
				>
					<span class="min-w-0">{{ notice }}</span>
					<button
						type="button"
						:aria-label="t('Dismiss')"
						:class="dismiss"
						@click="notice = ''"
					>
						<X
							class="h-3.5 w-3.5"
							aria-hidden="true"
						/>
					</button>
				</div>
				<div
					v-if="clipboardOffered"
					class="pointer-events-auto flex max-w-[560px] flex-wrap items-center gap-x-1 rounded-xl border border-app-border bg-app-surface py-1 pl-3.5 pr-2 text-[13px] text-app-text shadow-lg"
					@mousedown.prevent
				>
					<span class="min-w-0 py-1.5 pr-1.5">{{ t('Text was copied on {name}.', { name: deviceName }) }}</span>
					<button
						type="button"
						class="h-11 flex-none rounded-lg px-2 font-medium text-app-link hover:underline sm:h-8"
						@click="copyHere(false)"
					>
						{{ t('Copy it here') }}
					</button>
					<button
						type="button"
						class="h-11 flex-none rounded-lg px-2 font-medium text-app-link hover:underline sm:h-8"
						:title="t('For the rest of this window')"
						@click="copyHere(true)"
					>
						{{ t('Always') }}
					</button>
					<button
						type="button"
						:aria-label="t('Dismiss')"
						:class="dismiss"
						@click="clipboardOffered = false"
					>
						<X
							class="h-3.5 w-3.5"
							aria-hidden="true"
						/>
					</button>
				</div>
			</div>

			<!-- Questions and messages -->
			<SessionCard
				v-if="unavailable"
				:title="unavailable.title"
				:text="unavailable.text"
				alert
			>
				<AppButton
					class="mt-5"
					to="/dashboard"
				>
					{{ t('Back to devices') }}
				</AppButton>
			</SessionCard>
			<OtherConnection
				v-else-if="choosing"
				:device-id="deviceId"
				:device-name="deviceName"
				:target="target"
				:main="mainSessionKind(device)"
				desktop
				:without-nla="withoutNla || (state.kind === 'error' && state.code === 'nla_required')"
				@connect="connectOther"
				@cancel="cancelOther"
			/>
			<div
				v-else-if="waiting && !hasPicture"
				class="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-app-bg px-4 text-center"
				role="status"
			>
				<LoaderCircle
					class="h-6 w-6 animate-spin text-app-text-3"
					aria-hidden="true"
				/>
				<p class="text-sm text-app-text-2">
					{{ state.kind === 'signing_in' ? t('Signing in to {name}…', { name: deviceName }) : t('Connecting to {name}…', { name: deviceName }) }}
				</p>
				<AppButton
					variant="ghost"
					@click="session.disconnect()"
				>
					{{ t('Cancel') }}
				</AppButton>
			</div>
			<SignInForm
				v-else-if="state.kind === 'auth'"
				:key="`auth-${question}`"
				:device-name="deviceName"
				:username="state.username"
				:can-save="state.canSave"
				:text="authReasonText(state.reason, deviceName, true)"
				:said="state.said"
				desktop
				@submit="(username, password, save) => session.signIn(username, password, save)"
				@cancel="session.disconnect()"
			/>
			<HostKeyChanged
				v-else-if="state.kind === 'host_key'"
				:device-name="deviceName"
				:old-fingerprint="state.oldFingerprint"
				:new-fingerprint="state.newFingerprint"
				:can-accept="state.canAccept"
				desktop
				@accept="session.acceptHostKey()"
				@cancel="session.disconnect()"
			/>
			<SessionNotice
				v-else-if="end"
				:message="end"
				:device-id="deviceId"
				:strip="hasPicture"
				@retry="connect()"
				@other="choosing = true"
			/>
		</main>

		<DesktopBar
			v-if="keyBar && live"
			:keyboard-open="keyboardOpen"
			:touch-mode="settings.touch"
			:held="held"
			:header-hidden="!headerShown"
			:no-clipboard="noClipboard"
			@keyboard="view?.toggleKeyboard()"
			@touch-mode="change({ touch: settings.touch === 'touchpad' ? 'direct' : 'touchpad' })"
			@keys="onKeys"
			@toggle="toggleHeld"
			@paste="pasteFromClipboard"
			@header="barShown = true"
		/>

		<PasteWarning
			v-if="pastingByHand"
			:text="null"
			@paste="text => { closePaste(); view?.paste(text); }"
			@cancel="closePaste"
		/>
	</div>
</template>

<script setup lang="ts">
import { useEventListener, useIntervalFn, useMediaQuery } from '@vueuse/core';
import { LoaderCircle, X } from 'lucide-vue-next';
import DesktopBar from '~/components/session/DesktopBar.vue';
import DesktopSettings from '~/components/session/DesktopSettings.vue';
import DesktopView from '~/components/session/DesktopView.vue';
import HostKeyChanged from '~/components/session/HostKeyChanged.vue';
import OtherConnection from '~/components/session/OtherConnection.vue';
import PasteWarning from '~/components/session/PasteWarning.vue';
import SessionBar, { type BarAction } from '~/components/session/SessionBar.vue';
import SessionCard from '~/components/session/SessionCard.vue';
import SessionNotice from '~/components/session/SessionNotice.vue';
import SignInForm from '~/components/session/SignInForm.vue';
import type { Client } from '~/types';
import { httpStatusOf } from '~/utils/apiStatus';
import { copyText } from '~/utils/clipboard';
import { connectPath, mainSessionKind, sessionStorageKey, targetFromQuery, type SessionTarget } from '~/utils/connectSession';
import { wayInCommand } from '~/utils/publicPorts';
import { keyboardForLanguages } from '~/utils/desktopKeyboards';
import { t } from '~/utils/i18n';
import type { DesktopPreferences } from '~/utils/preferences';
import type { OpenRequest, ReadyInfo } from '~/utils/remoteSessionProtocol';
import { authReasonText, endMessage, sessionTitle } from '~/utils/sessionMessages';
import { RECORDED_DESKTOP_APPROVAL, approvalRunning, isRecordedKind, scopeAllows } from '~/utils/accessRequests';
import { desktopRecordedNotice, desktopRecordingNotice, recordingBadge, recordingStopped, shownRecording, type RecordingSettings, type SessionRecording } from '~/utils/recordings';

const props = defineProps<{ deviceId: string }>();
const deviceId = props.deviceId;

const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { $api } = useNuxtApp();

const view = ref<InstanceType<typeof DesktopView> | null>(null);
const target = ref<SessionTarget>(targetFromQuery(route.query));
const choosing = ref(target.value.other === true);
/** A machine without NLA was allowed, for sign-ins that are typed. */
const withoutNla = ref(false);

// ---- The device ----

const device = ref<Client | null>(null);
const missing = ref(false);
const deviceName = computed(() => device.value?.name || (device.value ? deviceId : t('the device')));
$api.clients.show(deviceId).then((r) => {
	device.value = r.data as Client;
}, (e) => {
	missing.value = httpStatusOf(e) === 404;
});

// ---- Settings ----

const preferences = usePreferencesStore();
/** Changes made in this window only. */
const changes = ref<Partial<DesktopPreferences>>({});
const settings = computed<DesktopPreferences>(() => ({ ...preferences.desktop, ...changes.value }));
const settingsChanged = computed(() => (Object.keys(changes.value) as (keyof DesktopPreferences)[])
	.some(k => changes.value[k] !== preferences.desktop[k]));
const settingsOpen = ref(false);
const change = (patch: Partial<DesktopPreferences>) => {
	changes.value = { ...changes.value, ...patch };
};
async function saveDefault() {
	const saved = changes.value;
	if (await preferences.saveDesktop(saved)) {
		if (changes.value === saved) changes.value = {};
		say(t('Saved'));
	}
	else {
		say(t('Couldn’t save. Check your connection and try again.'));
	}
}
function closeSettings() {
	settingsOpen.value = false;
	focusDesktop();
}
// What the machine is told when signing in.
watch(() => [settings.value.keyboard, settings.value.quality, settings.value.sound].join(), () => session.restart());

// ---- The session ----

const info = ref<ReadyInfo | null>(null);
const hasPicture = ref(false);
/** Whether the server records this desktop ('stopped': it did, then stopped). */
const recording = ref<SessionRecording>('');
/** Counts questions, so that the same one asked again starts with empty fields. */
const question = ref(0);
const { session, state } = useRemoteSession({
	kind: 'rdp',
	storageKey: () => sessionStorageKey(deviceId, target.value, 'rdp'),
	desktop: () => ({
		...(view.value?.size() ?? { width: 1280, height: 800 }),
		keyboard: settings.value.keyboard || keyboardForLanguages(navigator.languages),
		timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
		quality: settings.value.quality,
		sound: settings.value.sound,
	}),
	onOutput(bytes, done) {
		view.value?.receive(bytes);
		done();
	},
	onReady(ready) {
		info.value = ready;
		// A resumed desktop says it again; once stopped, it stays stopped.
		if (!(recording.value === 'stopped' && ready.resumed)) recording.value = ready.recording;
		held.value = [];
		view.value?.begin();
		const approval = ready.recordedOnly && !ready.resumed ? RECORDED_DESKTOP_APPROVAL : '';
		if (ready.replaced) say(t('The earlier connection had ended. This is a new one.'));
		else if (ready.notice || approval) say([ready.notice, approval].filter(Boolean).join(' '), 12_000);
		focusDesktop();
	},
	onRecording(_state, message) {
		recording.value = 'stopped';
		// The server's message says why.
		say(message || recordingStopped(), 12_000);
	},
});
/** Not "Recorded" once the desktop ended because its recording stopped. */
const barRecording = computed(() => shownRecording(recording.value, state.value));
const hiddenBadge = computed(() => {
	const b = live.value ? recordingBadge(barRecording.value, true) : null;
	return b?.on ? b : null;
});
const live = computed(() => state.value.kind === 'ready' || state.value.kind === 'reconnecting');
/** An approval of recorded sessions: the server copies and pastes nothing, so nothing here offers it. */
const noClipboard = computed(() => info.value?.noClipboard === true);
const waiting = computed(() => ['idle', 'connecting', 'signing_in'].includes(state.value.kind));
// A device that refuses the server: a desktop is reached with procy rdp.
const wayIn = computed(() => (device.value ? wayInCommand({ id: device.value.id, name: device.value.name, windows: true }) : null));
const end = computed(() => endMessage(state.value, deviceName.value, 'rdp', wayIn.value));

const { remoteDesktop, sessionRecording } = useCapabilities();
const { mayConnect, phone } = useConnect();
const { profileReady } = usePermissions();
const statusStore = useStatusStore();
const unavailable = computed(() => {
	if (missing.value) return { title: t('Device not found'), text: t('It may have been removed, or you don’t have access to it.') };
	// guacd may be away for a moment, or just its answer: an open desktop says itself when it ends.
	if (state.value.kind === 'idle' && statusStore.status?.version && !remoteDesktop.value) return { title: t('No remote desktops here'), text: t('This server doesn’t offer remote desktops in the browser.') };
	if (profileReady.value && !mayConnect.value) return { title: t('You can’t open remote desktops'), text: t('This needs the Tunnels permission. Ask an administrator for it.') };
	return null;
});
watch(unavailable, (reason) => {
	if (reason && state.value.kind !== 'idle') session.disconnect();
});

// ---- Recording (GET /recordings/settings, any member; desktops only on servers that record them) ----

const recordingSettings = ref<RecordingSettings | null>(null);
const recordingLoaded = (async () => {
	await statusStore.ensureStatus();
	if (!sessionRecording.value) return;
	try {
		recordingSettings.value = await $api.recordings.settings();
	}
	catch {
		// Unknown: the desktop itself says whether it is recorded.
	}
})();
// An approval of a recorded desktop records it whatever the organization's setting (people who aren't administrators).
const accessRequests = useAccessRequests();
const { isAdmin } = useIsAdmin();
const recordedByApproval = computed(() => {
	const d = isAdmin.value ? null : accessRequests.deviceOf(deviceId);
	return !!d && approvalRunning(d, Date.now()) && isRecordedKind(d.scope) && scopeAllows(d.scope, 'desktop');
});
/** Until the desktop is up; then the bar shows whether it is recorded. */
const recordedNotice = computed(() => {
	if (unavailable.value || choosing.value || end.value || live.value) return '';
	return recordedByApproval.value ? desktopRecordedNotice() : desktopRecordingNotice(recordingSettings.value);
});

/** Opens a session. `resume`: the page was loaded, so this tab may have had one. */
async function connect(resume = false, signIn: Pick<OpenRequest, 'username' | 'password'> = { username: session.username }) {
	await nextTick();
	// The notice that the desktop is recorded comes before it, as far as the setting arrives in time.
	await Promise.race([recordingLoaded, new Promise(done => setTimeout(done, 3000))]);
	if (!view.value || unavailable.value) return;
	info.value = null;
	recording.value = '';
	const { credentialId, host, port } = target.value;
	await session.start({ clientId: deviceId, credentialId, host, port, ...signIn, ...(withoutNla.value ? { security: 'tls' as const } : {}) }, resume);
}

function connectOther(next: SessionTarget, username: string, password: string, allowed: boolean) {
	if (live.value) session.disconnect();
	choosing.value = false;
	target.value = next;
	withoutNla.value = allowed;
	// Without the sign-in: addresses are kept in the browser's history.
	router.replace(connectPath(deviceId, next, 'rdp'));
	connect(false, username ? { username, password } : {});
}

function cancelOther() {
	choosing.value = false;
	if (state.value.kind === 'idle') session.disconnect();
	else focusDesktop();
}

onMounted(() => {
	if (!choosing.value) connect(true);
});

watch(state, (now, before) => {
	if (now.kind === 'auth') question.value++;
	if (now.kind !== 'ready' && before.kind === 'ready') {
		held.value = [];
		view.value?.end();
	}
});

const now = ref(Date.now());
useIntervalFn(() => {
	now.value = Date.now();
}, 500);
const pill = computed(() => {
	const s = state.value;
	if (unavailable.value || choosing.value) return '';
	if (s.kind === 'reconnecting') {
		if (s.attempt === 0) return t('Connecting again with the new settings…');
		const name = deviceName.value;
		const seconds = s.retryAt === null ? 0 : Math.ceil((s.retryAt - now.value) / 1000);
		if (seconds > 1) {
			return s.problem === 'device_offline'
				? t('{name} is offline. Next try in {seconds} s', { name, seconds })
				: s.problem ? t('{name} doesn’t answer. Next try in {seconds} s', { name, seconds }) : t('Connection lost. Next try in {seconds} s', { seconds });
		}
		return s.problem === 'device_offline'
			? t('{name} is offline. Reconnecting…', { name })
			: s.problem ? t('{name} doesn’t answer. Reconnecting…', { name }) : t('Connection lost. Reconnecting…');
	}
	if (waiting.value && hasPicture.value) return s.kind === 'signing_in' ? t('Signing in…') : t('Connecting…');
	return '';
});

// ---- Leaving ----

useEventListener(window, 'beforeunload', (e) => {
	if (live.value) e.preventDefault();
});
onBeforeRouteLeave((to) => {
	if (state.value.kind === 'ready' && to.path.startsWith('/dashboard')) {
		snackbar.add({ type: 'info', text: t('You can go back to this desktop for 5 minutes. Its programs usually keep running.') });
	}
});
function goBack() {
	const path = `/dashboard/${encodeURIComponent(deviceId)}`;
	if (String(window.history.state?.back ?? '').startsWith('/dashboard')) router.back();
	else navigateTo(path, { replace: true });
}

// ---- Window ----

const { keyboardOpen } = useVisibleArea();
const touch = useMediaQuery('(pointer: coarse)');
const keyBar = ref(touch.value);
const lying = useMediaQuery('(orientation: landscape)');
const dismiss = '-my-1.5 inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg text-app-text-3 hover:text-app-text';
const notice = ref('');
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function say(text: string, ms = text.length < 12 ? 1500 : 8000) {
	notice.value = text;
	clearTimeout(noticeTimer);
	noticeTimer = setTimeout(() => {
		notice.value = '';
	}, ms);
}

/** A phone's keyboard only opens for a tap, and not for one on a field that has the focus already. */
function focusDesktop() {
	if (!touch.value && live.value) nextTick(() => view.value?.focus());
}
/** Out of the desktop with the keyboard alone. */
function leaveDesktop() {
	barShown.value = true;
	nextTick(() => document.querySelector<HTMLElement>('header button:not([tabindex="-1"])')?.focus());
}

const fullscreen = ref(false);
const barShown = ref(false);
/** A phone on its side has no room for it, and nor has full screen. Without a desktop to see there is room. */
const headerShown = computed(() => barShown.value || !(fullscreen.value || (phone.value && lying.value && live.value && keyBar.value)));
watch([phone, lying], () => {
	barShown.value = false;
});
const canFullscreen = document.fullscreenEnabled === true;
interface KeyboardLock { lock?: (codes?: string[]) => Promise<void>; unlock?: () => void }
const keyboard = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
async function toggleFullscreen() {
	if (document.fullscreenElement) {
		await document.exitFullscreen();
		return;
	}
	try {
		await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
		// Chrome and Edge then hand over all keys, also the Windows key and Alt+Tab. Holding Escape leaves full screen.
		await keyboard?.lock?.();
	}
	catch {
		// Refused, or no such lock: full screen without it.
	}
	focusDesktop();
}
useEventListener(document, 'fullscreenchange', () => {
	fullscreen.value = !!document.fullscreenElement;
	barShown.value = false;
	if (!fullscreen.value) keyboard?.unlock?.();
});

const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#10161F"/><path d="M7 8h18v12H7zM12 25h8M16 20v5" fill="none" stroke="#7DB2FF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>')}`;
const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
const appIcon = icon?.href;
if (icon) icon.href = ICON;
onBeforeUnmount(() => {
	if (icon && appIcon) icon.href = appIcon;
	clearTimeout(noticeTimer);
	clearTimeout(clipboardTimer);
});

useHead({
	title: computed(() => sessionTitle(device.value?.name || t('Device'), '', state.value, 'rdp')),
	titleTemplate: title => title ?? '',
	htmlAttrs: { style: 'overscroll-behavior: none' },
	// No zooming into the page, and the whole screen on phones with a notch.
	meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content' }],
});

// ---- Keys of the phone's bar ----

/** Ctrl and the like: down until the next key. */
const held = ref<number[]>([]);
function toggleHeld(key: number) {
	const down = !held.value.includes(key);
	held.value = down ? [...held.value, key] : held.value.filter(k => k !== key);
	view.value?.hold(key, down);
}
function releaseHeld() {
	held.value.forEach(key => view.value?.hold(key, false));
	held.value = [];
}
function onKeys(keys: number[]) {
	view.value?.tap(keys);
	releaseHeld();
}

// ---- Clipboard ----

const pastingByHand = ref(false);
async function pasteFromClipboard() {
	if (noClipboard.value) return;
	try {
		const text = await navigator.clipboard.readText();
		if (text) view.value?.paste(text);
		else say(t('There is no text on your clipboard.'));
		focusDesktop();
	}
	catch {
		// Not offered or not allowed.
		pastingByHand.value = true;
	}
}
function closePaste() {
	pastingByHand.value = false;
	focusDesktop();
}

/** The last text copied on the desktop. Nothing from there gets to this computer's clipboard without a yes. */
const remoteText = ref('');
const clipboardOffered = ref(false);
let clipboardTimer: ReturnType<typeof setTimeout> | undefined;
let copyAlways = false;
async function onClipboard(text: string) {
	if (noClipboard.value) return;
	// Some desktops repeat their clipboard, and all of them say what was just pasted.
	if (text === remoteText.value) return;
	remoteText.value = text;
	if (copyAlways && await navigator.clipboard?.writeText(text).then(() => true, () => false)) return;
	clipboardOffered.value = true;
	clearTimeout(clipboardTimer);
	clipboardTimer = setTimeout(() => {
		clipboardOffered.value = false;
	}, 10_000);
}
async function copyHere(always: boolean) {
	copyAlways ||= always;
	clipboardOffered.value = false;
	say(await copyText(remoteText.value) ? t('Copied') : t('The browser didn’t allow copying.'));
	focusDesktop();
}

function onMenu(action: BarAction) {
	switch (action) {
		case 'paste':
			pasteFromClipboard();
			break;
		case 'copy':
			copyHere(false);
			break;
		case 'scale':
			change({ scale: settings.value.scale === 'fit' ? 'actual' : 'fit' });
			break;
		case 'settings':
			settingsOpen.value = true;
			break;
		case 'keybar':
			keyBar.value = !keyBar.value;
			break;
		case 'other':
			// A running session stays; on a phone there is only this window.
			if (live.value && !phone.value) window.open(router.resolve(connectPath(deviceId, { other: true }, 'rdp')).href, '_blank', 'noopener');
			else choosing.value = true;
			break;
		case 'disconnect':
			session.disconnect();
			break;
	}
}
</script>

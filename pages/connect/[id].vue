<!--
	A terminal on a device, in its own tab (full screen on a phone): /connect/<device>?type=ssh, optionally with
	credential or key, host and port. It connects at once; only what the server asks for is shown on the way. With ?type=rdp the
	page is a remote desktop, which is a component of its own.
-->
<template>
	<DesktopSession
		v-if="desktop"
		:device-id="deviceId"
	/>
	<div
		v-else
		class="relative flex min-h-0 flex-1 flex-col"
	>
		<SessionBar
			v-show="!fullscreen || barShown"
			:inert="covered"
			:class="fullscreen ? 'absolute inset-x-0 top-0 z-30' : ''"
			:style="{ paddingTop: fullscreen ? undefined : 'env(safe-area-inset-top)', height: fullscreen ? undefined : `calc(${phone ? 44 : 40}px + env(safe-area-inset-top))` }"
			:device-name="deviceName"
			:username="info?.username ?? ''"
			:credential-label="info?.credentialLabel ?? ''"
			:key-name="info?.keyName ?? ''"
			:can-add-key="sshKeys && state.kind === 'ready' && !info?.keyId && !info?.recordedOnly"
			:state="state"
			:phone="phone"
			:can-fullscreen="canFullscreen"
			:fullscreen="fullscreen"
			:settings-open="settingsOpen"
			:has-files="canFiles"
			:files-open="filesOpen"
			:files-busy="uploading"
			:key-bar="keyBar"
			:new-href="newHref"
			:recording="barRecording"
			@back="goBack"
			@files="filesOpen ? closeFiles() : openFiles()"
			@search="openSearch"
			@settings="settingsOpen = !settingsOpen"
			@fullscreen="toggleFullscreen"
			@disconnect="disconnect"
			@refocus="focusTerminal"
			@press="(key, mods) => view?.press(key, mods)"
			@menu="onMenu"
			@mouseleave="barShown = false"
		/>

		<main
			:class="['relative flex min-h-0 flex-1 flex-col', filesOpen && !phone ? 'mr-[clamp(300px,36vw,440px)]' : '']"
			:inert="covered"
		>
			<!-- Full screen: the bar comes back at the top edge. -->
			<div
				v-if="fullscreen && !barShown"
				class="absolute inset-x-0 top-0 z-30 h-1.5"
				@mouseenter="barShown = true"
			/>
			<TerminalView
				ref="view"
				:settings="settings"
				:dark="dark"
				:touch="touch"
				:keyboard-open="keyboardOpen"
				:modifiers="modifiers"
				@data="onData"
				@resized="resizeSoon"
				@sticky-used="releaseSticky"
				@search="openSearch"
				@copied="say(t('Copied'))"
				@title="programTitle = $event"
				@clipboard="onClipboard"
				@paste="onPaste"
				@paste-by-hand="pasting = { text: null }"
				@link="link = $event"
				@font-size="change({ font_size: $event })"
			/>

			<SearchBar
				v-if="searching"
				ref="searchBar"
				:index="view?.searchResult.index ?? -1"
				:count="view?.searchResult.count ?? 0"
				@find="(query, direction, typing) => view?.find(query, direction, typing)"
				@close="closeSearch"
			/>
			<SessionSettings
				v-if="settingsOpen"
				:settings="settings"
				:changed="settingsChanged"
				:touch="touch"
				@change="change"
				@save-default="saveDefault"
				@close="closeSettings"
			/>

			<!-- What is going on, without covering the output -->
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
				<!-- Before the session: the organization records terminals. -->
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
						class="-my-1.5 inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg text-app-text-3 hover:text-app-text"
						@click="notice = ''"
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
				@connect="connectOther"
				@cancel="cancelOther"
			/>
			<div
				v-else-if="waiting && !hasOutput"
				class="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4 text-center"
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
				:text="signInText(state, deviceName)"
				:said="state.said"
				:keys="ownKeys ?? []"
				:key-id="state.keyId"
				@submit="(username, password, save) => session.signIn(username, password, save)"
				@key="(keyId, username) => session.signInWithKey(keyId, username)"
				@cancel="session.disconnect()"
			/>
			<SessionPrompt
				v-else-if="state.kind === 'prompt'"
				:key="`prompt-${question}`"
				:device-name="deviceName"
				:instruction="state.instruction"
				:prompts="state.prompts"
				:retry="state.retry"
				@submit="answers => session.answer(answers)"
				@cancel="session.disconnect()"
			/>
			<KeyPassphrase
				v-else-if="state.kind === 'passphrase'"
				:key="`passphrase-${question}`"
				:label="state.label"
				:wrong="state.wrong"
				:can-skip="state.canSkip"
				@submit="unlock"
				@skip="session.unlockKey(null)"
				@cancel="session.disconnect()"
			/>
			<HostKeyChanged
				v-else-if="state.kind === 'host_key'"
				:device-name="deviceName"
				:old-fingerprint="state.oldFingerprint"
				:new-fingerprint="state.newFingerprint"
				:can-accept="state.canAccept"
				@accept="session.acceptHostKey()"
				@cancel="session.disconnect()"
			/>
			<SessionNotice
				v-else-if="end"
				:message="end"
				:device-id="deviceId"
				:strip="hasOutput"
				@retry="connect()"
				@other="choosing = true"
			/>

			<!-- Beside the terminal, in the room that the margin leaves -->
			<FilesPanel
				v-if="filesOpen && !phone"
				:files="files"
				:live="!!address"
				:phone="false"
				@close="closeFiles"
			/>
		</main>

		<KeyBar
			v-if="keyBar && live"
			:inert="covered"
			:ctrl="ctrl"
			:alt="alt"
			:keyboard-open="keyboardOpen"
			@press="onKey"
			@toggle="toggleSticky"
			@paste="view?.pasteFromClipboard()"
		/>

		<FilesPanel
			v-if="filesOpen && phone"
			:files="files"
			:live="!!address"
			phone
			@close="closeFiles"
		/>
		<SessionDialog
			v-if="files.question.value"
			:key="files.question.value.key"
			:title="t('Replace the file on the device?')"
			:cancel-text="t('Skip')"
			@cancel="answerReplace(false)"
		>
			<p class="break-all font-mono text-[13px] text-app-text">
				{{ showName(joinPath(files.question.value.folder, files.question.value.name)) }}
			</p>
			<p>{{ t('There is already a file with this name.') }}</p>
			<label
				v-if="files.queue.rest"
				class="flex min-h-11 cursor-pointer items-center gap-2.5 text-app-text"
			>
				<input
					v-model="sameForRest"
					type="checkbox"
					class="h-[18px] w-[18px] rounded accent-app-accent"
				>
				{{ t('Do the same for the rest of the files') }}
			</label>
			<template #ok>
				<AppButton @click="answerReplace(true)">
					{{ t('Replace') }}
				</AppButton>
			</template>
		</SessionDialog>
		<PasteWarning
			v-if="pasting"
			:text="pasting.text"
			@paste="confirmPaste"
			@cancel="closeDialog"
		/>
		<AddKeyDialog
			v-if="addingKey"
			:device-name="deviceName"
			:username="info?.username ?? ''"
			:keys="ownKeys"
			:failed="keysFailed"
			@add="addKey"
			@cancel="closeAddKey"
		/>
		<SessionDialog
			v-if="clipboard !== null"
			:title="t('Let {name} copy to your clipboard?', { name: deviceName })"
			:cancel-text="t('Don’t allow')"
			@cancel="answerClipboard(false)"
		>
			<p>{{ t('A program on the device wants to replace what is on your clipboard with this:') }}</p>
			<pre class="max-h-40 min-h-0 overflow-auto whitespace-pre-wrap break-all rounded-[10px] border border-app-border bg-app-surface-2 p-3 font-mono text-[13px] leading-normal text-app-text">{{ clipboard.slice(0, CLIPBOARD_SHOWN) }}</pre>
			<p v-if="clipboard.length > CLIPBOARD_SHOWN">
				{{ tn('Only the beginning is shown. The whole text has {n} character.', 'Only the beginning is shown. The whole text has {n} characters.', clipboard.length) }}
			</p>
			<label class="flex min-h-11 cursor-pointer items-center gap-2.5 text-app-text">
				<input
					v-model="rememberClipboard"
					type="checkbox"
					class="h-[18px] w-[18px] rounded accent-app-accent"
				>
				{{ t('Do the same for the rest of this window') }}
			</label>
			<template #ok>
				<AppButton @click="answerClipboard(true)">
					{{ t('Allow') }}
				</AppButton>
			</template>
		</SessionDialog>
		<SessionDialog
			v-if="link"
			:title="t('Open this link?')"
			@cancel="closeLink"
		>
			<p>{{ t('It was made by a program on {name} and leads to:', { name: deviceName }) }}</p>
			<p class="max-h-40 overflow-auto break-all rounded-[10px] border border-app-border bg-app-surface-2 p-3 font-mono text-[13px] text-app-text">
				{{ link }}
			</p>
			<template #ok>
				<a
					:href="link"
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex h-11 items-center justify-center rounded-[10px] bg-app-accent px-4 text-sm font-semibold text-white hover:bg-app-accent-hover"
					@click="closeLink"
				>{{ t('Open') }}</a>
			</template>
		</SessionDialog>
	</div>
</template>

<script setup lang="ts">
import { useEventListener, useIntervalFn, useMediaQuery } from '@vueuse/core';
import { LoaderCircle, X } from 'lucide-vue-next';
import AddKeyDialog from '~/components/session/AddKeyDialog.vue';
import FilesPanel from '~/components/session/FilesPanel.vue';
import HostKeyChanged from '~/components/session/HostKeyChanged.vue';
import KeyBar from '~/components/session/KeyBar.vue';
import KeyPassphrase from '~/components/session/KeyPassphrase.vue';
import OtherConnection from '~/components/session/OtherConnection.vue';
import PasteWarning from '~/components/session/PasteWarning.vue';
import SearchBar from '~/components/session/SearchBar.vue';
import SessionBar, { type BarAction } from '~/components/session/SessionBar.vue';
import SessionCard from '~/components/session/SessionCard.vue';
import SessionDialog from '~/components/session/SessionDialog.vue';
import SessionNotice from '~/components/session/SessionNotice.vue';
import SessionPrompt from '~/components/session/SessionPrompt.vue';
import SessionSettings from '~/components/session/SessionSettings.vue';
import SignInForm from '~/components/session/SignInForm.vue';
import TerminalView from '~/components/session/TerminalView.vue';
import type { TerminalPreferences } from '~/utils/preferences';
import type { Client, SshKey } from '~/types';
import { httpStatusOf } from '~/utils/apiStatus';
import { copyText } from '~/utils/clipboard';
import { connectPath, mainSessionKind, sessionStorageKey, targetFromQuery, type SessionTarget } from '~/utils/connectSession';
import { wayInCommand } from '~/utils/publicPorts';
import { t, tn } from '~/utils/i18n';
import { keyPassphrases } from '~/utils/keyPassphrases';
import type { OpenRequest, ReadyInfo } from '~/utils/remoteSessionProtocol';
import { joinPath, showName } from '~/utils/sessionFiles';
import { endMessage, sessionTitle, signInText } from '~/utils/sessionMessages';
import { recordingNotice, recordingStopped, shownRecording, type RecordingSettings, type SessionRecording } from '~/utils/recordings';
import { needsPasteWarning, type KeyName, type Modifiers } from '~/utils/terminalKeys';
import { isActive, uploadSummary } from '~/utils/uploadQueue';

definePageMeta({
	layout: 'session',
	// Another device is another session; a changed target is not another page.
	key: route => `connect-${String(route.params.id)}${route.query.type === 'rdp' ? '-rdp' : ''}`,
});

const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { $api } = useNuxtApp();
const deviceId = String(route.params.id);
/** Only then is its code loaded. Nothing of the terminal below starts. */
const DesktopSession = defineAsyncComponent(() => import('~/components/session/DesktopSession.vue'));
const desktop = route.query.type === 'rdp';

const view = ref<InstanceType<typeof TerminalView> | null>(null);
const target = ref<SessionTarget>(targetFromQuery(route.query));
const choosing = ref(target.value.other === true);
/** The username typed for this connection. It isn't in the address, so another window has to ask for it. */
const chosenUser = ref('');
const newHref = computed(() => router.resolve(connectPath(deviceId, { ...target.value, other: chosenUser.value ? true : undefined })).href);

// ---- The device ----

const device = ref<Client | null>(null);
const missing = ref(false);
const deviceName = computed(() => device.value?.name || (device.value ? deviceId : t('the device')));
if (!desktop) $api.clients.show(deviceId).then((r) => {
	device.value = r.data as Client;
}, (e) => {
	missing.value = httpStatusOf(e) === 404;
});

// ---- The session ----

const info = ref<ReadyInfo | null>(null);
const hasOutput = ref(false);
/** Whether the server records this session ('stopped': it did, then stopped). */
const recording = ref<SessionRecording>('');
/** Counts questions, so that the same one asked again starts with empty fields. */
const question = ref(0);
const { session, state } = useRemoteSession({
	storageKey: () => sessionStorageKey(deviceId, target.value),
	size: () => view.value?.size() ?? { cols: 80, rows: 24 },
	onOutput(bytes, done, replay) {
		hasOutput.value = true;
		if (view.value) view.value.write(bytes, done, replay);
		else done();
	},
	onReady(ready) {
		info.value = ready;
		// A resumed session says it again; once stopped, it stays stopped.
		if (!(recording.value === 'stopped' && ready.resumed)) recording.value = ready.recording;
		if (!ready.resumed) keyPassphrases.worked(ready.keyId);
		if (ready.gap) view.value?.cut();
		if (ready.truncated) setTimeout(() => session.redraw(), 400);
		if (ready.replaced) say(t('The earlier session had ended. This is a new one.'));
		else if (ready.gap) say(t('Some output from while you were away is missing.'));
		else if (ready.inputLost) say(t('The connection dropped while you were typing. Check whether your last input arrived.'));
		else if (ready.notice) say(ready.notice, 12_000);
		else if (ready.recordedOnly && !ready.resumed) say(t('Your approval is for this recorded terminal only: it has no files panel, and it ends when the approval ends.'), 12_000);
		focusTerminal();
	},
	onKeyAdded: (_ok, message) => say(message, 12_000),
	onRecording(_state, message) {
		recording.value = 'stopped';
		// The server's message says why.
		say(message || recordingStopped(), 12_000);
	},
});
/** Not "Recorded" once the session ended because its recording failed. */
const barRecording = computed(() => shownRecording(recording.value, state.value));
const live = computed(() => state.value.kind === 'ready' || state.value.kind === 'reconnecting');
const waiting = computed(() => ['idle', 'connecting', 'signing_in'].includes(state.value.kind));
// A device that refuses the server: procy ssh, or procy rdp for a Windows device (never SSH there).
const wayIn = computed(() => (device.value
	? wayInCommand({ id: device.value.id, name: device.value.name, windows: mainSessionKind(device.value) === 'rdp' })
	: null));
const end = computed(() => endMessage(state.value, deviceName.value, 'ssh', wayIn.value));

const { browserTerminal, sessionFiles, sshKeys, sessionRecording } = useCapabilities();
const { mayConnect, phone } = useConnect();
const { profileReady } = usePermissions();
const statusStore = useStatusStore();
const unavailable = computed(() => {
	if (missing.value) return { title: t('Device not found'), text: t('It may have been removed, or you don’t have access to it.') };
	if (statusStore.status?.version && !browserTerminal.value) return { title: t('No terminals here'), text: t('This server doesn’t offer terminals in the browser yet.') };
	if (profileReady.value && !mayConnect.value) return { title: t('You can’t open terminals'), text: t('This needs the Tunnels permission. Ask an administrator for it.') };
	return null;
});
watch(unavailable, (reason) => {
	if (reason && state.value.kind !== 'idle') session.disconnect();
});

// ---- Recording (GET /recordings/settings, any member; servers with session_recording) ----

const recordingSettings = ref<RecordingSettings | null>(null);
const recordingLoaded = (async () => {
	if (desktop) return;
	await statusStore.ensureStatus();
	if (!sessionRecording.value) return;
	try {
		recordingSettings.value = await $api.recordings.settings();
	}
	catch {
		// Unknown: the session itself says whether it is recorded.
	}
})();
/** Until the session is up; then the bar shows whether it is recorded. */
const recordedNotice = computed(() => {
	if (unavailable.value || choosing.value || end.value || live.value) return '';
	return recordingNotice(recordingSettings.value);
});

/** Opens a session. `resume`: the page was loaded, so this tab may have had one. */
async function connect(resume = false, signIn: Pick<OpenRequest, 'username' | 'password'> = { username: session.username }) {
	await nextTick();
	await view.value?.ready;
	// The notice that the session is recorded comes before it, as far as the setting arrives in time.
	await Promise.race([recordingLoaded, new Promise(done => setTimeout(done, 3000))]);
	if (!view.value || unavailable.value) return;
	if (hasOutput.value) view.value.divide(t('New session'));
	info.value = null;
	recording.value = '';
	programTitle.value = '';
	const { credentialId, keyId, host, port } = target.value;
	await session.start({ clientId: deviceId, credentialId, keyId, host, port, ...signIn }, resume);
	chosenUser.value = session.username;
}

async function disconnect() {
	// While the connection is still there, the server can remove what has arrived of an upload.
	if (uploading.value) {
		files.queue.cancelAll();
		await new Promise(done => setTimeout(done, 700));
	}
	session.disconnect();
}

function connectOther(next: SessionTarget, username: string, password: string) {
	if (live.value) session.disconnect();
	choosing.value = false;
	target.value = next;
	// Without the sign-in: addresses are kept in the browser's history.
	router.replace(connectPath(deviceId, next));
	connect(false, username ? { username, password } : {});
}

function cancelOther() {
	choosing.value = false;
	if (state.value.kind === 'idle') session.disconnect();
	else focusTerminal();
}

onMounted(() => {
	if (!choosing.value && !desktop) connect(true);
});

watch(state, (now, before) => {
	if (now.kind === 'passphrase') {
		if (now.wrong) keyPassphrases.forget(now.keyId);
		const known = keyPassphrases.get(now.keyId);
		if (known !== undefined) {
			session.unlockKey(known);
			return;
		}
	}
	if (now.kind === 'auth') loadKeys();
	if (now.kind === 'auth' || now.kind === 'prompt' || now.kind === 'passphrase') question.value++;
	if ((now.kind === 'ended' || now.kind === 'error') && (before.kind === 'ready' || before.kind === 'reconnecting')) {
		view.value?.plain();
		ctrl.value = alt.value = 'off';
	}
});

// ---- The user's SSH keys ----

/** Null until they are loaded, which only some questions need. */
const ownKeys = ref<SshKey[] | null>(null);
const keysFailed = ref(false);
async function loadKeys() {
	if (!sshKeys.value) return;
	try {
		ownKeys.value = await $api.sshKeys.list();
		keysFailed.value = false;
	}
	catch {
		ownKeys.value ??= [];
		keysFailed.value = true;
	}
}
function unlock(passphrase: string, remember: boolean) {
	if (state.value.kind !== 'passphrase') return;
	if (remember) keyPassphrases.remember(state.value.keyId, passphrase);
	session.unlockKey(passphrase);
}

const addingKey = ref(false);
function addKey(keyId: number) {
	closeAddKey();
	say(session.addKey(keyId) ? t('Adding your key…') : t('Not added: the connection is away.'));
}
function closeAddKey() {
	addingKey.value = false;
	focusTerminal();
}

const now = ref(Date.now());
useIntervalFn(() => {
	now.value = Date.now();
}, 500);
const pill = computed(() => {
	if (unavailable.value || choosing.value) return '';
	if (state.value.kind === 'reconnecting') {
		const seconds = state.value.retryAt === null ? 0 : Math.ceil((state.value.retryAt - now.value) / 1000);
		return seconds > 1 ? t('Connection lost. Next try in {seconds} s', { seconds }) : t('Connection lost. Reconnecting…');
	}
	if (waiting.value && hasOutput.value) return state.value.kind === 'signing_in' ? t('Signing in…') : t('Connecting…');
	return '';
});

// ---- Leaving ----

useEventListener(window, 'beforeunload', (e) => {
	if (live.value) e.preventDefault();
});
onBeforeRouteLeave((to) => {
	if (state.value.kind === 'ready' && to.path.startsWith('/dashboard')) {
		snackbar.add({ type: 'info', text: t('The terminal stays open for 5 minutes. Go back to it to continue.') });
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
const { colorMode } = useTheme();
const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
const dark = computed(() => (colorMode.value === 'auto' ? systemDark.value : colorMode.value === 'dark'));
const programTitle = ref('');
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
function focusTerminal() {
	if (!touch.value && live.value) nextTick(() => view.value?.focus());
}

const fullscreen = ref(false);
const barShown = ref(false);
const canFullscreen = document.fullscreenEnabled === true;
interface KeyboardLock { lock?: (codes: string[]) => Promise<void>; unlock?: () => void }
const keyboard = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
async function toggleFullscreen() {
	if (document.fullscreenElement) {
		await document.exitFullscreen();
		return;
	}
	try {
		await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
		// Chrome and Edge then hand over the shortcuts they keep otherwise. Holding Escape leaves full screen.
		await keyboard?.lock?.(['KeyW', 'KeyT', 'KeyN', 'Escape']); // i18n-ignore: key codes
	}
	catch {
		// Refused, or no such lock: full screen without it.
	}
	focusTerminal();
}
useEventListener(document, 'fullscreenchange', () => {
	fullscreen.value = !!document.fullscreenElement;
	barShown.value = false;
	if (!fullscreen.value) keyboard?.unlock?.();
});

const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#10161F"/><path d="M8 10l6 6-6 6M17 22h7" fill="none" stroke="#7DB2FF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>')}`;
const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
const appIcon = icon?.href;
if (icon && !desktop) icon.href = ICON;
onBeforeUnmount(() => {
	if (icon && appIcon && !desktop) icon.href = appIcon;
	clearTimeout(noticeTimer);
	clearTimeout(resizeTimer);
});

if (!desktop) useHead({
	title: computed(() => sessionTitle(device.value?.name || t('Device'), programTitle.value, state.value)),
	titleTemplate: title => title ?? '',
	htmlAttrs: { style: 'overscroll-behavior: none' },
	// No zooming into the page, and the whole screen on phones with a notch.
	meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content' }],
});

// ---- Input ----

type Sticky = 'off' | 'once' | 'locked';
const ctrl = ref<Sticky>('off');
const alt = ref<Sticky>('off');
const modifiers = computed<Modifiers>(() => ({ ctrl: ctrl.value !== 'off', alt: alt.value !== 'off' }));
function toggleSticky(mod: 'ctrl' | 'alt') {
	const which = mod === 'ctrl' ? ctrl : alt;
	which.value = which.value === 'off' ? 'once' : which.value === 'once' ? 'locked' : 'off';
}
function releaseSticky() {
	if (ctrl.value === 'once') ctrl.value = 'off';
	if (alt.value === 'once') alt.value = 'off';
}

const onData = (data: Uint8Array) => {
	if (!session.input(data) && live.value) say(t('Not sent: the connection is away.'));
};
function onKey(key: KeyName | { text: string }, mods: Modifiers) {
	view.value?.press(key, mods);
	releaseSticky();
}

let resizeTimer: ReturnType<typeof setTimeout> | undefined;
function resizeSoon() {
	clearTimeout(resizeTimer);
	resizeTimer = setTimeout(() => session.resize(), 120);
}

// ---- Clipboard and links ----

/** A paste waiting for an answer; `text` null asks for the text itself. */
const pasting = ref<{ text: string | null } | null>(null);
let pasteFreely = false;
function onPaste(text: string) {
	if (!live.value) return;
	if (needsPasteWarning(text) && !pasteFreely) pasting.value = { text };
	else view.value?.paste(text);
}
function confirmPaste(text: string, always: boolean) {
	pasteFreely ||= always;
	closeDialog();
	view.value?.paste(text);
}
function closeDialog() {
	pasting.value = null;
	focusTerminal();
}

const CLIPBOARD_SHOWN = 2000;
const clipboard = ref<string | null>(null);
const rememberClipboard = ref(false);
let clipboardRule: 'ask' | 'allow' | 'deny' = 'ask';
async function onClipboard(text: string) {
	// While the question is open its text stays: what is allowed is what was shown.
	if (!text || clipboardRule === 'deny' || clipboard.value !== null) return;
	if (clipboardRule === 'allow') {
		if (await navigator.clipboard?.writeText(text).then(() => true, () => false)) {
			say(t('Copied'));
			return;
		}
	}
	clipboard.value ??= text;
}
async function answerClipboard(allow: boolean) {
	const text = clipboard.value;
	clipboard.value = null;
	if (rememberClipboard.value) clipboardRule = allow ? 'allow' : 'deny';
	if (allow && text) say(await copyText(text) ? t('Copied') : t('The browser didn’t allow copying.'));
	focusTerminal();
}

const link = ref('');
function closeLink() {
	link.value = '';
	focusTerminal();
}

// ---- Files ----

const address = computed(() => (live.value && info.value?.filesToken ? { sessionId: info.value.sessionId, token: info.value.filesToken } : null));
const files = useSessionFiles(address);
const filesOpen = ref(false);
const sameForRest = ref(false);
/** The panel is over everything else. */
const covered = computed(() => filesOpen.value && phone.value);
// Once open, the panel stays at the end of a session: it shows how the uploads went.
const canFiles = computed(() => sessionFiles.value && (!!address.value || filesOpen.value));
const uploading = computed(() => files.uploads.value.some(isActive));
watch(uploading, (now) => {
	if (!now && !filesOpen.value && files.uploads.value.length) say(`${uploadSummary(files.uploads.value)}.`, 8000);
});
function openFiles() {
	settingsOpen.value = false;
	filesOpen.value = true;
}
function closeFiles() {
	filesOpen.value = false;
	focusTerminal();
}
function answerReplace(replace: boolean) {
	const all = sameForRest.value;
	sameForRest.value = false;
	files.queue.answer(replace, all);
}

// ---- Search, settings, menu ----

const searching = ref(false);
const searchBar = ref<InstanceType<typeof SearchBar> | null>(null);
function openSearch() {
	settingsOpen.value = false;
	if (searching.value) searchBar.value?.focus();
	searching.value = true;
}
function closeSearch() {
	searching.value = false;
	view.value?.endSearch();
	focusTerminal();
}

const preferences = usePreferencesStore();
/** Changes made in this window only. */
const changes = ref<Partial<TerminalPreferences>>({});
const settings = computed<TerminalPreferences>(() => ({ ...preferences.terminal, ...changes.value }));
const settingsChanged = computed(() => (Object.keys(changes.value) as (keyof TerminalPreferences)[])
	.some(k => changes.value[k] !== preferences.terminal[k]));
const settingsOpen = ref(false);
const change = (patch: Partial<TerminalPreferences>) => {
	changes.value = { ...changes.value, ...patch };
};
async function saveDefault() {
	if (await preferences.saveTerminal(changes.value)) {
		changes.value = {};
		say(t('Saved'));
	}
	else {
		say(t('Couldn’t save. Check your connection and try again.'));
	}
}
function closeSettings() {
	settingsOpen.value = false;
	focusTerminal();
}

function download() {
	const name = (device.value?.name || deviceId).replace(/[^\w.-]+/g, '_');
	const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
	downloadText(view.value?.text() ?? '', `${name}-${stamp}.txt`);
}

function onMenu(action: BarAction) {
	switch (action) {
		case 'paste':
			view.value?.pasteFromClipboard();
			break;
		case 'copy':
			view.value?.copySelection();
			break;
		case 'search':
			openSearch();
			break;
		case 'settings':
			settingsOpen.value = true;
			searching.value = false;
			break;
		case 'keybar':
			keyBar.value = !keyBar.value;
			break;
		case 'download':
			download();
			break;
		case 'add-key':
			ownKeys.value = null;
			addingKey.value = true;
			loadKeys();
			break;
		case 'other':
			// A running session stays; on a phone there is only this window.
			if (live.value && !phone.value) window.open(router.resolve(connectPath(deviceId, { other: true })).href, '_blank', 'noopener');
			else choosing.value = true;
			break;
		case 'disconnect':
			void disconnect();
			break;
	}
}
</script>

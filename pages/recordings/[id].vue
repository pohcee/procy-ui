<!--
	Replays one recording (GET /recordings/{id}). A remote desktop's plays in components/recordings/DesktopRecordingPlayer.vue
	(/pictures); a terminal's here (/events until done). The recording is someone else's
	terminal output, so it is untrusted: it plays into utils/replayTerminal.ts, which takes no input and connects nothing
	to the outside, and its metadata is shown as text only.
-->
<template>
	<new-page-wrapper>
		<AppPage
			:title="recording ? (desktop ? t('Remote desktop of {name}', { name: recording.clientName || recording.clientId }) : t('Recording of {name}', { name: recording.clientName || recording.clientId })) : t('Recording')"
			:description="desktop ? desktopRecordedText(recording?.picturesPerSecond || 1) : recordedScreen()"
		>
			<template #actions>
				<template v-if="downloadable">
					<AppButton
						v-if="downloading"
						variant="ghost"
						@click="downloadAbort?.abort()"
					>
						{{ t('Cancel') }}
					</AppButton>
					<AppButton
						variant="secondary"
						:disabled="downloading || !videoOk"
						:title="videoOk ? downloadHint : t('This browser can’t make a WebM video. Try a recent Chrome, Edge or Firefox.')"
						@click="startDownload"
					>
						<component
							:is="downloading ? LoaderCircle : Download"
							:class="['h-4 w-4', downloading ? 'animate-spin' : '']"
							aria-hidden="true"
						/>
						<span
							v-if="downloading"
							role="status"
						>{{ t('Downloading… {percent}%', { percent: Math.round(downloadShare * 100) }) }}</span>
						<template v-else>
							{{ t('Download') }}
						</template>
					</AppButton>
				</template>
				<AppButton
					variant="secondary"
					to="/recordings"
				>
					<ArrowLeft
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('All recordings') }}
				</AppButton>
			</template>

			<AppCard
				v-if="!sessionRecording"
				flush
			>
				<OpEmpty
					:icon="CirclePlay"
					:title="t('This server doesn’t record terminals')"
				/>
			</AppCard>
			<AppCard
				v-else-if="loadError"
				flush
			>
				<OpEmpty
					:icon="forbidden ? Lock : CircleAlert"
					:title="forbidden ? t('You can’t see recordings') : t('Couldn’t load the recording')"
					:description="loadError"
				/>
			</AppCard>
			<AppCard
				v-else-if="!recording"
				flush
			>
				<OpEmpty
					loading
					:title="t('Loading the recording…')"
				/>
			</AppCard>

			<template v-else>
				<!-- What it is -->
				<AppCard :title="t('Details')">
					<dl class="grid grid-cols-1 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
						<div
							v-for="item in details"
							:key="item.label"
							class="min-w-0"
						>
							<dt class="text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3">
								{{ item.label }}
							</dt>
							<dd :class="['mt-0.5 break-words text-app-text', item.mono ? 'font-mono' : '']">
								{{ item.value }}
							</dd>
						</div>
					</dl>
					<p class="mt-4 text-[13px] text-app-text-3">
						{{ downloadable ? t('Viewing or downloading a recording is written to the audit log.') : t('Viewing a recording is written to the audit log.') }}
						<template v-if="recording.state && recording.state !== 'complete'">
							{{ recordingEndLine({ state: recording.state, endReason: recording.endReason }) }}
						</template>
					</p>
					<div
						v-if="seal"
						:role="seal.bad ? 'alert' : undefined"
						:class="['mt-3 rounded-[10px] p-3 text-[13px]', seal.bad ? 'bg-app-danger-bg text-app-danger' : 'border border-app-border bg-app-surface-2 text-app-text-2']"
					>
						<p :class="seal.bad ? 'font-semibold' : 'font-medium text-app-text'">
							{{ seal.line }}
						</p>
						<p :class="['mt-1', seal.bad ? '' : 'text-app-text-3']">
							{{ integrityLimit() }}
							<template v-if="desktop">
								{{ t('For a remote desktop the seal covers the list of its parts; each part is checked as it is replayed, and one that doesn’t match is shown as a gap.') }}
							</template>
						</p>
					</div>
				</AppCard>

				<DesktopRecordingPlayer
					v-if="desktop"
					:recording="recording"
				/>

				<!-- The player -->
				<section
					v-else
					ref="playerEl"
					:aria-label="t('Player')"
					class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
				>
					<div class="border-b border-app-border px-4 py-2.5">
						<h2 class="text-[15px] font-semibold text-app-text">
							<SectionToggle
								id="player"
								@change="open => !open && player?.playing && player.toggle()"
							>
								{{ t('Player') }}
							</SectionToggle>
						</h2>
					</div>
					<div
						ref="stage"
						class="overflow-auto p-3"
						:style="{ background: theme.background, maxHeight: `${room}px` }"
					>
						<div
							ref="host"
							class="w-max"
						/>
					</div>
					<div class="flex flex-wrap items-center gap-3 border-t border-app-border px-4 py-3">
						<AppButton
							:aria-label="playing ? t('Pause') : t('Play')"
							:disabled="!terminalReady"
							@click="player?.toggle()"
						>
							<component
								:is="playing ? Pause : Play"
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ playing ? t('Pause') : t('Play') }}
						</AppButton>
						<span class="text-[13px] tabular-nums text-app-text-2">
							{{ formatRecordingDuration(position) }} / {{ formatRecordingDuration(duration) }}
						</span>
						<input
							type="range"
							class="min-w-[160px] flex-1 accent-app-accent"
							:aria-label="t('Position')"
							min="0"
							:max="duration"
							step="100"
							:value="position"
							:disabled="!terminalReady"
							@input="seek"
						>
						<div
							role="group"
							:aria-label="t('Speed')"
							class="inline-flex overflow-hidden rounded-lg border border-app-border-strong"
						>
							<button
								v-for="s in SPEEDS"
								:key="s"
								type="button"
								:aria-pressed="speed === s"
								:class="['h-9 px-2.5 text-[13px] font-medium tabular-nums', speed === s ? 'bg-app-accent text-white' : 'text-app-text-2 hover:bg-app-hover']"
								@click="setSpeed(s)"
							>
								{{ s }}×
							</button>
						</div>
						<label class="flex min-h-9 cursor-pointer items-center gap-2 text-[13px] text-app-text-2">
							<input
								type="checkbox"
								class="h-4 w-4 accent-app-accent"
								:checked="skipIdle"
								@change="setSkipIdle(($event.target as HTMLInputElement).checked)"
							>
							{{ t('Shorten pauses to {seconds} s', { seconds: IDLE_CAP_MS / 1000 }) }}
						</label>
					</div>
					<p
						v-if="sizeNote"
						class="border-t border-app-border px-4 py-2.5 text-[13px] text-app-text-3"
					>
						{{ sizeNote }}
					</p>
					<p
						v-if="waiting || seeking || eventsError"
						:role="eventsError ? 'alert' : 'status'"
						:class="['flex items-center gap-3 border-t border-app-border px-4 py-2.5 text-[13px]', eventsError ? 'text-app-danger' : 'text-app-text-3']"
					>
						<template v-if="eventsError">
							{{ t('Couldn’t load the rest of the recording: {reason}', { reason: eventsError }) }}
							<AppButton
								variant="secondary"
								@click="player?.retry()"
							>
								{{ t('Try again') }}
							</AppButton>
						</template>
						<template v-else-if="seeking">
							{{ t('Going to {time}… ({percent}%) A jump far ahead takes a moment: the screen is rebuilt from an earlier point.', { time: formatRecordingDuration(position), percent: Math.round(seekProgress * 100) }) }}
						</template>
						<template v-else>
							{{ t('Loading more of the recording…') }}
						</template>
					</p>
				</section>
			</template>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import '@xterm/xterm/css/xterm.css';
import { Terminal } from '@xterm/xterm';
import { SerializeAddon } from '@xterm/addon-serialize';
import { useIntervalFn, useMediaQuery } from '@vueuse/core';
import { ArrowLeft, CircleAlert, CirclePlay, Download, LoaderCircle, Lock, Pause, Play } from 'lucide-vue-next';
import SectionToggle from '~/components/app/SectionToggle.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import { apiErrorMessage, apiErrorTitle } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import { fitSize, IDLE_CAP_MS, MAX_COLS, MAX_ROWS, RecordingPlayer, SPEEDS, type IndexEntry } from '~/utils/recordingPlayer';
import DesktopRecordingPlayer from '~/components/recordings/DesktopRecordingPlayer.vue';
import { t, tc } from '~/utils/i18n';
import { fittingFontSize } from '~/utils/playerRoom';
import {
	desktopRecordedText, formatRecordingDuration, formatWhen, integrityLimit, integrityText, isDesktopRecording, missingPartsText, recordedScreen,
	recordingEndLine, recordingSize, recordingWho, RECORDING_STATE_TEXT, type Recording,
} from '~/utils/recordings';
import { bitmapDecoder } from '~/utils/desktopReplayCanvas';
import { downloadBlob } from '~/utils/download';
import { canDownload, canMakeVideo, desktopVideo, downloadError, downloadFileName, downloadFormat, terminalCast } from '~/utils/recordingDownload';
import { createReplayTerminal, ReplayScreen, type ReplayTerminal } from '~/utils/replayTerminal';
import { terminalTheme } from '~/utils/terminalThemes';
import { formatBytes } from '~/utils/usage';

useHead({ title: () => t('Recording') });

const route = useRoute();
const { $api } = useNuxtApp();
const { sessionRecording } = useCapabilities();
const id = String(route.params.id);

const { colorMode } = useTheme();
const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
const dark = computed(() => (colorMode.value === 'auto' ? systemDark.value : colorMode.value === 'dark'));
const preferences = usePreferencesStore();
const theme = computed(() => terminalTheme(preferences.terminal.colors, dark.value));

// ---- the recording ----

const recording = ref<Recording | null>(null);
const loadError = ref('');
const forbidden = ref(false);

const when = (iso: string | null) => formatWhen(iso, { seconds: true });
/** A remote desktop's recording: pictures, not terminal output. */
const desktop = computed(() => !!recording.value && isDesktopRecording(recording.value));
const seal = computed(() => (recording.value ? integrityText(recording.value) : null));
const details = computed(() => {
	const r = recording.value;
	if (!r) return [];
	return [
		{ label: t('Device'), value: r.clientName || r.clientId, mono: true },
		{ label: t('User'), value: recordingWho(r), mono: true },
		{ label: t('Address'), value: r.host ? `${r.host}${r.port ? `:${r.port}` : ''}` : '', mono: true },
		{ label: t('State'), value: r.state ? RECORDING_STATE_TEXT[r.state].label : t('Unknown'), mono: false },
		{ label: t('Started'), value: when(r.startedAt), mono: false },
		{ label: t('Ended'), value: r.endedAt ? when(r.endedAt) : t('Still open'), mono: false },
		{ label: tc('recording', 'Duration'), value: formatRecordingDuration(r.durationMs), mono: false },
		...(isDesktopRecording(r)
			? [
					{ label: t('Screen'), value: r.width && r.height ? `${r.width}×${r.height}` : t('Unknown'), mono: false },
					{ label: t('Pictures'), value: r.picturesPerSecond === 2 ? t('Twice a second at most') : t('Once a second at most'), mono: false },
					{ label: t('Size'), value: recordingSize(r, formatBytes).title, mono: false },
					...(r.missingParts ? [{ label: t('Missing'), value: missingPartsText(r), mono: false }] : []),
				]
			: [
					{ label: t('Terminal'), value: `${r.cols}×${r.rows}`, mono: false },
					{ label: t('Size'), value: recordingSize(r, formatBytes).title, mono: false },
				]),
		...(r.required ? [{ label: t('Recording'), value: t('Required by the organization'), mono: false }] : []),
	];
});

watch(sessionRecording, async (on) => {
	if (!on || recording.value) return;
	try {
		const r = await $api.recordings.show(id);
		if (!r) throw new Error(t('The server sent no recording.'));
		recording.value = r;
	}
	catch (e) {
		forbidden.value = httpStatusOf(e) === 403;
		loadError.value = httpStatusOf(e) === 404
			? t('It may have been deleted or kept past its retention, or it is of a device you can’t access.')
			: apiErrorMessage(e);
	}
}, { immediate: true });

// ---- downloading (administrators) ----

const snackbar = useSnackbar();
const { isAdmin } = useIsAdmin();
const downloadable = computed(() => isAdmin.value && !!recording.value && canDownload(recording.value));
/** A desktop's is made into a video by the browser, which needs WebCodecs. */
const videoOk = computed(() => !desktop.value || canMakeVideo());
const downloadHint = computed(() => (desktop.value
	? t('Download as a WebM video. The download is written to the audit log.')
	: t('Download as an asciinema .cast file. The download is written to the audit log.')));
const downloading = ref(false);
const downloadShare = ref(0);
const downloadAbort = shallowRef<AbortController | null>(null);

async function startDownload() {
	const r = recording.value;
	if (!r || downloading.value) return;
	const ctrl = new AbortController();
	downloadAbort.value = ctrl;
	downloading.value = true;
	downloadShare.value = 0;
	const onProgress = (share: number) => {
		downloadShare.value = share;
	};
	let dispose = () => {};
	try {
		await $api.recordings.download(r.id, downloadFormat(r), ctrl.signal);
		let blob: Blob;
		let missed = false;
		if (isDesktopRecording(r)) {
			// Only when a video is made: the encoder stays out of the page until then.
			const { videoMaker } = await import('~/utils/desktopVideo');
			const maker = videoMaker();
			dispose = maker.dispose;
			const res = await desktopVideo(r, (q, signal) => $api.recordings.pictures(r.id, q, signal), maker.surface, bitmapDecoder, maker.encoder, { onProgress, signal: ctrl.signal });
			blob = res.video;
			missed = res.gaps > 0 || res.badPictures > 0;
		}
		else {
			blob = await terminalCast(r, (from, signal) => $api.recordings.events(r.id, from, signal), { onProgress, signal: ctrl.signal });
		}
		if (ctrl.signal.aborted) return;
		downloadBlob(blob, downloadFileName(r));
		snackbar.add(missed
			? { type: 'info', text: t('Recording downloaded. Some parts couldn’t be read; the video shows the screen as it was before them.') }
			: { type: 'success', text: t('Recording downloaded') });
	}
	catch (e) {
		if (!ctrl.signal.aborted) {
			// From the server: what it said, if anything (a locked vault says nothing); else the error's own text.
			const status = httpStatusOf(e) ?? 0;
			snackbar.add({ type: 'error', text: downloadError(status, !status || apiErrorTitle(e) ? apiErrorMessage(e) : '') });
		}
	}
	finally {
		dispose();
		downloading.value = false;
		if (downloadAbort.value === ctrl) downloadAbort.value = null;
	}
}

// ---- the player ----

const host = ref<HTMLElement | null>(null);
const playerEl = ref<HTMLElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const room = usePlayerRoom(playerEl, stage);
/** Of the terminal, which the recording may resize. */
const rows = ref(24);
const fontSize = computed(() => fittingFontSize(preferences.terminal.font_size, rows.value, room.value - 24));
let term: ReplayTerminal | null = null;
const player = shallowRef<RecordingPlayer | null>(null);
const terminalReady = ref(false);
/** Bumped on every change of the player, which isn't reactive itself. */
const tick = ref(0);
function fromPlayer<T>(read: (p: RecordingPlayer | null) => T) {
	return computed(() => {
		void tick.value;
		return read(player.value);
	});
}
const playing = fromPlayer(p => p?.playing ?? false);
const waiting = fromPlayer(p => p?.waiting ?? false);
const speed = fromPlayer(p => p?.speed ?? 1);
const skipIdle = fromPlayer(p => p?.skipIdle ?? true);
const duration = fromPlayer(p => p?.duration ?? recording.value?.durationMs ?? 0);
const position = fromPlayer(p => p?.position() ?? 0);
useIntervalFn(() => {
	if (player.value?.playing) tick.value++;
}, 250);

const seeking = fromPlayer(p => p?.seeking ?? false);
const seekProgress = fromPlayer(p => p?.seekProgress ?? 1);
const eventsError = fromPlayer(p => p?.error ?? '');
const sizeCut = fromPlayer(p => p?.sizeCut ?? false);
const sizeNote = computed(() => (sizeCut.value
	? t('This terminal was larger than {size} at times; it is shown cut to that size.', { size: `${MAX_COLS}×${MAX_ROWS}` })
	: ''));

/** When each chunk starts (not audited); null from a server without an index. */
const abort = new AbortController();
const index = ref<IndexEntry[] | null | undefined>(undefined);
watch(recording, (r) => {
	if (!r || isDesktopRecording(r) || index.value !== undefined) return;
	$api.recordings.index(id, abort.signal).then((chunks) => {
		index.value = chunks;
	});
}, { immediate: true });

watch([recording, host, index], ([r, element, chunks]) => {
	if (!r || isDesktopRecording(r) || !element || term || chunks === undefined || abort.signal.aborted) return;
	// Recorded sizes go up to 2000 columns: the terminal is never made larger than the player shows.
	const size = fitSize(r.cols, r.rows) ?? { cols: 80, rows: 24 };
	term = createReplayTerminal(Terminal, {
		cols: size.cols,
		rows: size.rows,
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
		fontSize: fontSize.value,
		theme: theme.value,
	});
	term.open(element);
	rows.value = term.rows;
	term.onResize(s => rows.value = s.rows);
	player.value = new RecordingPlayer({
		terminal: new ReplayScreen(term, SerializeAddon),
		source: { events: (from, signal) => $api.recordings.events(id, from, signal) },
		cols: r.cols,
		rows: r.rows,
		durationMs: r.durationMs,
		index: chunks,
		onChange: () => tick.value++,
		describeError: apiErrorMessage,
	});
	terminalReady.value = true;
}, { flush: 'post' });

watch(fontSize, (px) => {
	if (term) term.options.fontSize = px;
});
watch(theme, (colors) => {
	if (term) term.options.theme = colors;
});

function seek(e: Event) {
	player.value?.seek(Number((e.target as HTMLInputElement).value));
}
function setSpeed(s: number) {
	player.value?.setSpeed(s);
}
function setSkipIdle(skip: boolean) {
	player.value?.setSkipIdle(skip);
}

onBeforeUnmount(() => {
	abort.abort();
	downloadAbort.value?.abort();
	player.value?.dispose();
	term?.dispose();
	term = null;
});
</script>

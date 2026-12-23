<!--
	Replays one terminal recording (GET /recordings/{id}, then /events until done). The recording is someone else's
	terminal output, so it is untrusted: it plays into utils/replayTerminal.ts, which takes no input and connects nothing
	to the outside, and its metadata is shown as text only.
-->
<template>
	<new-page-wrapper>
		<AppPage
			:title="recording ? `Recording of ${recording.clientName || recording.clientId}` : 'Recording'"
			description="The terminal’s output as it appeared on screen. What was typed isn’t recorded."
		>
			<template #actions>
				<AppButton
					variant="secondary"
					to="/recordings"
				>
					<ArrowLeft
						class="h-4 w-4"
						aria-hidden="true"
					/>
					All recordings
				</AppButton>
			</template>

			<AppCard
				v-if="!sessionRecording"
				flush
			>
				<OpEmpty
					:icon="CirclePlay"
					title="This server doesn’t record terminals"
				/>
			</AppCard>
			<AppCard
				v-else-if="loadError"
				flush
			>
				<OpEmpty
					:icon="forbidden ? Lock : CircleAlert"
					:title="forbidden ? 'You can’t see recordings' : 'Couldn’t load the recording'"
					:description="loadError"
				/>
			</AppCard>
			<AppCard
				v-else-if="!recording"
				flush
			>
				<OpEmpty
					loading
					title="Loading the recording…"
				/>
			</AppCard>

			<template v-else>
				<!-- What it is -->
				<AppCard>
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
						Viewing a recording is written to the audit log.
						<template v-if="recording.state && recording.state !== 'complete'">
							{{ RECORDING_STATE_TEXT[recording.state].line }}
						</template>
					</p>
				</AppCard>

				<!-- The player -->
				<section
					aria-label="Player"
					class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
				>
					<div
						class="overflow-auto p-3"
						:style="{ background: theme.background }"
					>
						<div
							ref="host"
							class="w-max"
						/>
					</div>
					<div class="flex flex-wrap items-center gap-3 border-t border-app-border px-4 py-3">
						<AppButton
							:aria-label="playing ? 'Pause' : 'Play'"
							:disabled="!terminalReady"
							@click="player?.toggle()"
						>
							<component
								:is="playing ? Pause : Play"
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ playing ? 'Pause' : 'Play' }}
						</AppButton>
						<span class="text-[13px] tabular-nums text-app-text-2">
							{{ formatRecordingDuration(position) }} / {{ formatRecordingDuration(duration) }}
						</span>
						<input
							type="range"
							class="min-w-[160px] flex-1 accent-app-accent"
							aria-label="Position"
							min="0"
							:max="duration"
							step="100"
							:value="position"
							:disabled="!terminalReady"
							@input="seek"
						>
						<div
							role="group"
							aria-label="Speed"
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
							Shorten pauses to {{ IDLE_CAP_MS / 1000 }} s
						</label>
					</div>
					<p
						v-if="waiting || eventsError"
						:role="eventsError ? 'alert' : 'status'"
						:class="['flex items-center gap-3 border-t border-app-border px-4 py-2.5 text-[13px]', eventsError ? 'text-app-danger' : 'text-app-text-3']"
					>
						<template v-if="eventsError">
							{{ eventsError }}
							<AppButton
								variant="secondary"
								@click="loadEvents"
							>
								Try again
							</AppButton>
						</template>
						<template v-else>
							Loading more of the recording…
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
import { useIntervalFn, useMediaQuery } from '@vueuse/core';
import { ArrowLeft, CircleAlert, CirclePlay, Lock, Pause, Play } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import { IDLE_CAP_MS, RecordingPlayer, SPEEDS } from '~/utils/recordingPlayer';
import { formatRecordingDuration, recordingWho, RECORDING_STATE_TEXT, type Recording } from '~/utils/recordings';
import { createReplayTerminal, type ReplayTerminal } from '~/utils/replayTerminal';
import { terminalTheme } from '~/utils/terminalThemes';
import { formatBytes } from '~/utils/usage';

useHead({ title: 'Recording' });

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

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' }) : '');
const details = computed(() => {
	const r = recording.value;
	if (!r) return [];
	return [
		{ label: 'Device', value: r.clientName || r.clientId, mono: true },
		{ label: 'User', value: recordingWho(r), mono: true },
		{ label: 'Address', value: r.host ? `${r.host}${r.port ? `:${r.port}` : ''}` : '', mono: true },
		{ label: 'State', value: r.state ? RECORDING_STATE_TEXT[r.state].label : 'Unknown', mono: false },
		{ label: 'Started', value: when(r.startedAt), mono: false },
		{ label: 'Ended', value: r.endedAt ? when(r.endedAt) : 'Still open', mono: false },
		{ label: 'Duration', value: formatRecordingDuration(r.durationMs), mono: false },
		{ label: 'Size', value: `${formatBytes(r.outputBytes)} of output, ${formatBytes(r.storedBytes)} stored`, mono: false },
		...(r.required ? [{ label: 'Recording', value: 'Required by the organization', mono: false }] : []),
	];
});

watch(sessionRecording, async (on) => {
	if (!on || recording.value) return;
	try {
		const r = await $api.recordings.show(id);
		if (!r) throw new Error('The server sent no recording.');
		recording.value = r;
	}
	catch (e) {
		forbidden.value = httpStatusOf(e) === 403;
		loadError.value = httpStatusOf(e) === 404 ? 'It may have been deleted, or kept past its retention.' : apiErrorMessage(e);
	}
}, { immediate: true });

// ---- the player ----

const host = ref<HTMLElement | null>(null);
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

watch([recording, host], ([r, element]) => {
	if (!r || !element || term) return;
	term = createReplayTerminal(Terminal, {
		cols: r.cols,
		rows: r.rows,
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
		fontSize: preferences.terminal.font_size,
		theme: theme.value,
	});
	term.open(element);
	player.value = new RecordingPlayer({
		terminal: { write: data => term!.write(data), resize: (c, rows) => term!.resize(c, rows), reset: () => term!.reset() },
		cols: r.cols,
		rows: r.rows,
		durationMs: r.durationMs,
		onChange: () => tick.value++,
	});
	terminalReady.value = true;
	void loadEvents();
}, { flush: 'post' });

watch(theme, (t) => {
	if (term) term.options.theme = t;
});

// ---- the events, page by page ----

const eventsError = ref('');
let from = 0;
let finished = false;
let loadingEvents = false;
const abort = new AbortController();

async function loadEvents() {
	if (loadingEvents || finished) return;
	loadingEvents = true;
	eventsError.value = '';
	try {
		while (!finished && !abort.signal.aborted) {
			const page = await $api.recordings.events(id, from, abort.signal);
			if (abort.signal.aborted) return;
			finished = page.done;
			if (page.next !== null) from = page.next;
			player.value?.append(page.events, page.done);
		}
	}
	catch (e) {
		if (!abort.signal.aborted) eventsError.value = `Couldn't load the rest of the recording: ${apiErrorMessage(e)}`;
	}
	finally {
		loadingEvents = false;
	}
}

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
	player.value?.dispose();
	term?.dispose();
	term = null;
});
</script>

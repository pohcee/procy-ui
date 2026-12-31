<!--
	Replays a remote desktop's recording (GET /recordings/{id}/index, then /pictures page by page) on two canvases: the
	screen and the pointer. The pictures are someone else's screen: they arrive as data, are decoded only as images
	(utils/desktopReplayCanvas.ts), and nothing of them is put into the page as HTML. The player keeps a page or two and
	a few decoded pictures at a time (utils/desktopReplay.ts).
-->
<template>
	<section
		ref="root"
		:aria-label="t('Player')"
		tabindex="-1"
		:class="['flex flex-col overflow-hidden bg-app-surface outline-none', fullscreen ? 'h-full' : 'rounded-xl border border-app-border']"
		@keydown="onKey"
	>
		<div :class="['border-b border-app-border px-4 py-2.5', fullscreen ? 'hidden' : '']">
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
			:class="['relative flex min-h-[120px] bg-app-surface-2', fullscreen ? 'min-h-0 flex-1' : '', fit ? 'items-center justify-center overflow-hidden p-2 sm:p-3' : 'overflow-auto']"
			:style="fit || fullscreen ? undefined : { maxHeight: `${room}px` }"
		>
			<div
				class="relative flex-none"
				:style="frameStyle"
			>
				<canvas
					ref="screenCanvas"
					class="absolute inset-0 h-full w-full bg-black"
					role="img"
					:aria-label="t('The screen of {name} at {time}', { name: recording.clientName || recording.clientId, time: formatRecordingDuration(position) })"
				/>
				<canvas
					ref="pointerCanvas"
					class="pointer-events-none absolute inset-0 h-full w-full"
					aria-hidden="true"
				/>
				<!-- A part that couldn't be replayed: said in the picture. -->
				<div
					v-if="gap"
					class="absolute inset-0 flex items-center justify-center bg-black/60 p-4"
					role="status"
				>
					<p class="max-w-[440px] rounded-xl border border-app-border bg-app-surface px-4 py-3 text-center text-[13px] text-app-text shadow-lg">
						<span class="block font-medium">{{ gapText(gap) }}</span>
						<span class="mt-1 block text-app-text-3">
							{{ t('{from} to {to}. Replay goes on after it.', { from: formatRecordingDuration(gap.fromT), to: formatRecordingDuration(gap.toT) }) }}
						</span>
					</p>
				</div>
				<div
					v-else-if="!hasPicture && !problem"
					class="absolute inset-0 flex items-center justify-center"
					role="status"
				>
					<span class="inline-flex items-center gap-2 rounded-full bg-app-surface px-3.5 py-1.5 text-[13px] text-app-text-2 shadow">
						<LoaderCircle
							class="h-4 w-4 animate-spin"
							aria-hidden="true"
						/>
						{{ t('Loading the recording…') }}
					</span>
				</div>
			</div>
		</div>

		<!-- The time line, and under it the gaps met so far -->
		<div class="px-4 pt-3">
			<input
				type="range"
				class="w-full accent-app-accent"
				:aria-label="t('Position')"
				:aria-valuetext="t('{position} of {duration}', { position: formatRecordingDuration(position), duration: formatRecordingDuration(duration) })"
				min="0"
				:max="duration"
				step="1000"
				:value="position"
				:disabled="!ready"
				@input="seek(Number(($event.target as HTMLInputElement).value))"
			>
			<template v-if="shownGaps.length">
				<div
					class="relative mx-[7px] mt-1 h-1.5 overflow-hidden rounded-full bg-app-muted"
					aria-hidden="true"
				>
					<span
						v-for="g in shownGaps"
						:key="g.fromT"
						class="absolute inset-y-0 bg-app-danger"
						:style="{ left: `${share(g.fromT)}%`, width: `${Math.max(0.5, share(g.toT) - share(g.fromT))}%` }"
					/>
				</div>
				<p class="mt-1.5 text-xs text-app-text-3">
					<span
						class="mr-1 inline-block h-2 w-3 rounded-sm bg-app-danger align-middle"
						aria-hidden="true"
					/>
					{{ gapsLine }}
				</p>
			</template>
		</div>

		<div class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
			<div class="flex items-center gap-1">
				<AppButton
					variant="ghost"
					:aria-label="t('Back 10 seconds')"
					:title="t('Back 10 seconds (J)')"
					:disabled="!ready"
					@click="jump(-10_000)"
				>
					<RotateCcw
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</AppButton>
				<AppButton
					:aria-label="playing ? t('Pause') : t('Play')"
					:title="playing ? t('Pause (Space)') : t('Play (Space)')"
					:disabled="!ready"
					@click="player?.toggle()"
				>
					<component
						:is="playing ? Pause : Play"
						class="h-4 w-4"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">{{ playing ? t('Pause') : t('Play') }}</span>
				</AppButton>
				<AppButton
					variant="ghost"
					:aria-label="t('Forward 10 seconds')"
					:title="t('Forward 10 seconds (L)')"
					:disabled="!ready"
					@click="jump(10_000)"
				>
					<RotateCw
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</AppButton>
			</div>
			<span class="text-[13px] tabular-nums text-app-text-2">
				{{ formatRecordingDuration(position) }} / {{ formatRecordingDuration(duration) }}
			</span>
			<div class="flex-1" />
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
					@click="player?.setSpeed(s)"
				>
					{{ s }}×
				</button>
			</div>
			<label class="flex min-h-9 cursor-pointer items-center gap-2 text-[13px] text-app-text-2">
				<input
					type="checkbox"
					class="h-4 w-4 accent-app-accent"
					:checked="skipIdle"
					@change="player?.setSkipIdle(($event.target as HTMLInputElement).checked)"
				>
				{{ t('Skip idle time') }}
			</label>
			<div class="flex items-center gap-1">
				<AppButton
					variant="ghost"
					:aria-label="fit ? t('Actual size') : t('Fit to the window')"
					:title="fit ? t('Actual size') : t('Fit to the window')"
					@click="fit = !fit"
				>
					<component
						:is="fit ? ZoomIn : ZoomOut"
						class="h-4 w-4"
						aria-hidden="true"
					/>
					<span class="hidden lg:inline">{{ fit ? t('Actual size') : t('Fit') }}</span>
				</AppButton>
				<AppButton
					v-if="canFullscreen"
					variant="ghost"
					:aria-label="fullscreen ? t('Leave full screen') : t('Full screen')"
					:title="fullscreen ? t('Leave full screen (F)') : t('Full screen (F)')"
					@click="toggleFullscreen"
				>
					<component
						:is="fullscreen ? Minimize : Maximize"
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</AppButton>
			</div>
		</div>

		<p
			v-if="problem || seeking || waiting"
			:role="problem ? 'alert' : 'status'"
			:class="['flex flex-wrap items-center gap-3 border-t border-app-border px-4 py-2.5 text-[13px]', problem ? 'text-app-danger' : 'text-app-text-3']"
		>
			<template v-if="problem">
				{{ problem }}
				<AppButton
					v-if="!unknownFormat"
					variant="secondary"
					@click="player?.retry()"
				>
					{{ t('Try again') }}
				</AppButton>
			</template>
			<template v-else-if="seeking">
				{{ t('Going to {time}…', { time: formatRecordingDuration(position) }) }}
			</template>
			<template v-else>
				{{ t('Loading more of the recording…') }}
			</template>
		</p>
		<p
			v-if="notes.length"
			class="border-t border-app-border px-4 py-2.5 text-[13px] text-app-text-3"
		>
			{{ notes.join(' ') }}
		</p>
		<p
			v-if="!touch && !fullscreen"
			class="hidden border-t border-app-border px-4 py-2 text-xs text-app-text-3 sm:block"
		>
			{{ t('Keys: Space plays or pauses, ← and → go 5 seconds, J and L 10 seconds, Home and End to the start and the end, F full screen.') }}
		</p>
	</section>
</template>

<script setup lang="ts">
import { useElementSize, useEventListener, useIntervalFn, useMediaQuery } from '@vueuse/core';
import { LoaderCircle, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-vue-next';
import SectionToggle from '~/components/app/SectionToggle.vue';
import { apiErrorMessage } from '~/utils/apiError';
import { apiErrorCode } from '~/utils/billing';
import { httpStatusOf } from '~/utils/apiStatus';
import { DesktopReplayer, gapText, mergeGaps, type GapReason } from '~/utils/desktopReplay';
import { bitmapDecoder, ReplayCanvas } from '~/utils/desktopReplayCanvas';
import { t, tn } from '~/utils/i18n';
import { SPEEDS } from '~/utils/recordingPlayer';
import { formatRecordingDuration, missingPartsText, type Recording } from '~/utils/recordings';

const props = defineProps<{ recording: Recording }>();

const { $api } = useNuxtApp();
const touch = useMediaQuery('(pointer: coarse)');

const gapShort = (reason: GapReason): string => ({
	missing: () => t('missing from storage'),
	changed: () => t('changed'),
	unreadable: () => t('can’t be read'),
	after_gap: () => t('after a missing part'),
}[reason])();

const root = ref<HTMLElement | null>(null);
const screenCanvas = ref<HTMLCanvasElement | null>(null);
const pointerCanvas = ref<HTMLCanvasElement | null>(null);
const player = shallowRef<DesktopReplayer<ImageBitmap> | null>(null);
let surface: ReplayCanvas | null = null;

/** Bumped on every change of the player, which isn't reactive itself. */
const tick = ref(0);
function fromPlayer<T>(read: (p: DesktopReplayer<ImageBitmap> | null) => T) {
	return computed(() => {
		void tick.value;
		return read(player.value);
	});
}
const ready = computed(() => !!player.value);
const playing = fromPlayer(p => p?.playing ?? false);
const waiting = fromPlayer(p => p?.waiting ?? false);
const seeking = fromPlayer(p => p?.seeking ?? false);
const speed = fromPlayer(p => p?.speed ?? 1);
const skipIdle = fromPlayer(p => p?.skipIdle ?? true);
const duration = fromPlayer(p => p?.duration ?? props.recording.durationMs);
const position = fromPlayer(p => p?.position() ?? 0);
const size = fromPlayer(p => p?.size ?? null);
const gaps = fromPlayer(p => [...(p?.gaps ?? [])]);
const gap = fromPlayer(p => p?.gapAt(p.position()) ?? null);
const unknownFormat = fromPlayer(p => p?.unknownFormat ?? false);
const badPictures = fromPlayer(p => p?.badPictures ?? 0);
const loadError = fromPlayer(p => p?.error ?? '');
const hasPicture = computed(() => !!size.value);
/** Overlapping gaps (a missing part, and those after it) are one stretch on the time line. */
const shownGaps = computed(() => mergeGaps(gaps.value));
const gapsLine = computed(() => t('Not shown: {gaps}.', { gaps: shownGaps.value
	.map(g => t('{from} to {to} ({reason})', { from: formatRecordingDuration(g.fromT), to: formatRecordingDuration(g.toT), reason: gapShort(g.reason) })).join(', ') }));
useIntervalFn(() => {
	if (player.value?.playing) tick.value++;
}, 250);

// describe() says it in a whole sentence, as does an unknown format.
const problem = computed(() => loadError.value);
const notes = computed(() => {
	const n: string[] = [];
	const missing = missingPartsText(props.recording);
	if (missing) n.push(missing);
	if (badPictures.value) n.push(tn('{n} picture couldn’t be shown.', '{n} pictures couldn’t be shown.', badPictures.value));
	return n;
});

const share = (ms: number) => (duration.value > 0 ? Math.min(100, Math.max(0, (ms / duration.value) * 100)) : 0);

/** What the server says when a page can't be had, plainly. */
function describe(e: unknown): string {
	const status = httpStatusOf(e);
	const code = apiErrorCode(e);
	if (code === 'desktop_store_unavailable' || status === 503) return t('Couldn’t load the recording: this server can’t read where recordings of remote desktops are kept now. Try again in a moment.');
	const reason = apiErrorMessage(e);
	if (status === 409 && !reason) return t('Couldn’t load the recording: the vault is locked. An administrator can unlock it.');
	if (status === 404) return t('Couldn’t load the recording: it may have been deleted, or kept past its retention.');
	return reason ? t('Couldn’t load the recording: {reason}', { reason }) : '';
}

// ---- fit, full screen ----

const fit = ref(true);
const stage = ref<HTMLElement | null>(null);
const { width: stageWidth, height: stageHeight } = useElementSize(stage, undefined, { box: 'border-box' });
const room = usePlayerRoom(root, stage);
const fullscreen = ref(false);
const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled === true;
const frameStyle = computed(() => {
	const w = size.value?.w || props.recording.width || 1280;
	const h = size.value?.h || props.recording.height || 720;
	if (!fit.value) return { width: `${w}px`, height: `${h}px` };
	// As large as there is room for with the controls in view, never larger than the screen was. Full screen: the stage's own height.
	const pad = stageWidth.value >= 640 ? 24 : 16;
	const roomW = Math.max(100, stageWidth.value - pad);
	const roomH = Math.max(100, (fullscreen.value ? stageHeight.value : room.value) - pad);
	const scale = Math.min(1, roomW / w, roomH / h);
	return { width: `${Math.floor(w * scale)}px`, height: `${Math.floor(h * scale)}px` };
});
async function toggleFullscreen() {
	try {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await root.value?.requestFullscreen();
	}
	catch {
		// Refused: stays as it is.
	}
	root.value?.focus();
}
useEventListener(document, 'fullscreenchange', () => {
	fullscreen.value = document.fullscreenElement === root.value && !!root.value;
});

// ---- keys ----

function jump(ms: number) {
	const p = player.value;
	if (p) p.seek(p.position() + ms);
}
function seek(ms: number) {
	player.value?.seek(ms);
}
function onKey(e: KeyboardEvent) {
	if (e.ctrlKey || e.metaKey || e.altKey) return;
	const target = e.target as HTMLElement;
	const control = target.closest('button, a, input[type="checkbox"]');
	const range = target instanceof HTMLInputElement && target.type === 'range';
	const p = player.value;
	if (!p) return;
	let done = true;
	switch (e.key) {
		case ' ':
		case 'k':
			if (control && e.key === ' ') return;
			p.toggle();
			break;
		case 'ArrowLeft':
			if (range) return;
			jump(-5000);
			break;
		case 'ArrowRight':
			if (range) return;
			jump(5000);
			break;
		case 'j':
			jump(-10_000);
			break;
		case 'l':
			jump(10_000);
			break;
		case 'Home':
			p.seek(0);
			break;
		case 'End':
			p.seek(p.duration);
			break;
		case 'f':
			if (canFullscreen) void toggleFullscreen();
			break;
		default:
			done = false;
	}
	if (done) e.preventDefault();
}

// ---- the player ----

const abort = new AbortController();
const id = props.recording.id;

onMounted(async () => {
	const parts = await $api.recordings.desktopIndex(id, abort.signal);
	if (abort.signal.aborted || !screenCanvas.value || !pointerCanvas.value) return;
	surface = new ReplayCanvas(screenCanvas.value, pointerCanvas.value);
	player.value = new DesktopReplayer({
		surface,
		decoder: bitmapDecoder,
		source: { pictures: (q, signal) => $api.recordings.pictures(id, q, signal) },
		durationMs: props.recording.durationMs,
		parts,
		onChange: () => tick.value++,
		describeError: describe,
	});
});

onBeforeUnmount(() => {
	abort.abort();
	player.value?.dispose();
	surface?.dispose();
	surface = null;
});
</script>

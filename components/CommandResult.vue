<template>
	<!--
		Results of the current command/script run: one row per device (status, name, exit code ·
		duration, live elapsed time while running), each expandable to its output. Fed by the
		websocket results merged with what the server lists for the run (useRunTracker).
	-->
	<section
		:aria-label="t('Results')"
		class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
	>
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-app-border px-4 py-3.5 sm:px-[18px]">
			<div class="min-w-0">
				<h2 class="text-[15px] font-semibold text-app-text">
					{{ title || t('Results') }}
				</h2>
				<p
					class="mt-1 text-[13px] text-app-text-3"
					aria-live="polite"
				>
					<template v-if="startedAt">
						{{ t('Started {ago}', { ago: startedAgo }) }} ·
					</template>
					{{ summary }}
				</p>
			</div>
			<div
				v-if="$slots.actions"
				class="flex flex-wrap gap-2"
			>
				<slot name="actions" />
			</div>
		</div>

		<p
			v-if="rows.length === 0"
			class="flex items-center gap-2 px-4 py-5 text-sm text-app-text-3 sm:px-[18px]"
		>
			<Loader2
				v-if="running"
				class="h-4 w-4 shrink-0 animate-spin"
				aria-hidden="true"
			/>
			<CircleAlert
				v-else
				class="h-4 w-4 shrink-0 text-app-danger"
				aria-hidden="true"
			/>
			{{ emptyText }}
		</p>

		<div
			v-if="rows.length"
			v-list-scroll
		>
			<div
				v-for="row in rows"
				:key="row.key"
				:class="row.failed ? 'bg-app-danger-bg' : ''"
				class="border-b border-app-border-subtle last:border-b-0"
			>
				<div class="flex items-center gap-3 px-4 py-2.5 sm:gap-3.5 sm:px-[18px]">
					<span
						:class="[
							'inline-flex w-[96px] shrink-0 items-center gap-1.5 text-[13px] font-semibold sm:w-[104px]',
							stateMeta[row.state].text,
						]"
					>
						<component
							:is="stateMeta[row.state].icon"
							:class="['h-4 w-4 shrink-0', row.state === 'running' ? 'animate-spin' : '']"
							aria-hidden="true"
							:stroke-width="2.4"
						/>
						{{ RUN_STATE_LABELS[row.state] }}
					</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate font-mono text-[13px] text-app-text">{{ row.name }}</span>
						<span
							v-if="row.entry || row.note"
							class="block truncate text-xs text-app-text-3"
						>{{ [row.entry, row.note].filter(Boolean).join(' — ') }}</span>
						<span class="block truncate font-mono text-xs text-app-text-3 sm:hidden">{{ row.meta }}</span>
					</span>
					<span class="hidden shrink-0 font-mono text-xs text-app-text-3 sm:inline">{{ row.meta }}</span>
					<button
						type="button"
						class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text disabled:opacity-30"
						:aria-expanded="isExpanded(row.key)"
						:aria-label="isExpanded(row.key) ? t('Hide output for {name}', { name: row.name }) : t('Show output for {name}', { name: row.name })"
						:disabled="!row.expandable"
						@click="toggle(row.key)"
					>
						<ChevronDown
							:class="['h-4 w-4 transition-transform', isExpanded(row.key) ? 'rotate-180' : '']"
							aria-hidden="true"
						/>
					</button>
				</div>
				<div
					v-if="isExpanded(row.key) && row.expandable"
					:class="[
						'border-t px-4 pb-4 pt-3 sm:pl-[124px] sm:pr-[18px]',
						row.failed ? 'border-app-danger/20' : 'border-app-border-subtle bg-app-surface-2',
					]"
				>
					<RunOutput
						:stdout="row.stdout"
						:stderr="row.stderr"
						:error="row.error"
						:meta="row.pid ? `PID ${row.pid}` : ''"
						:empty-text="row.state === 'running' ? t('No output yet. The device sends its output as it runs (or when it finishes, for older clients).') : t('No output.')"
					/>
				</div>
			</div>
		</div>
	</section>
</template>

<script setup lang="ts">
import { Check, ChevronDown, CircleAlert, CircleHelp, Clock, Loader2, SkipForward, X } from 'lucide-vue-next';
import { useIntervalFn, useTimeAgo } from '@vueuse/core';
import { intlLocale, language as uiLanguage, t, tn } from '~/utils/i18n';
import RunOutput from '~/components/run/RunOutput.vue';
import type { CommandResult } from '~/types';
import { LIBRARY_OS_LABELS, toLibraryOs } from '~/composables/useRunLibrary';
import { RUN_STATE_LABELS, exitCodeOf, formatDuration, jobDurationMs, mergeSocketMessages, runState, summarizeJobs, type RunState } from '~/utils/runHistory';

const props = defineProps({
	results: {
		type: Array as PropType<CommandResult[]>,
		default: () => [],
	},
	// Kept for backwards compatibility with older call sites (output is plain text now).
	language: { type: String, default: 'vim' },
	code: { type: String, default: undefined },
	title: { type: String, default: '' },
	/** Still waiting for (some) devices. */
	running: { type: Boolean, default: false },
	/** The run was started on one device: its output opens by itself. With more, the user opens what they want. */
	singleDevice: { type: Boolean, default: false },
	/** Name of the library entry when this is a library run (shown on each result). */
	entryName: { type: String, default: '' },
	startedAt: { type: Date as PropType<Date | null>, default: null },
	/** The clock for elapsed times (ticks while the run is followed). */
	now: { type: Number, default: 0 },
	/** Shown instead of the device rows when there are none. */
	emptyMessage: { type: String, default: '' },
});

const stateMeta: Record<RunState, { icon: unknown; text: string }> = {
	successful: { icon: Check, text: 'text-app-ok' },
	failed: { icon: X, text: 'text-app-danger' },
	timed_out: { icon: Clock, text: 'text-app-danger' },
	running: { icon: Loader2, text: 'text-app-blue' },
	lost: { icon: CircleHelp, text: 'text-app-text-3' },
	skipped: { icon: SkipForward, text: 'text-app-text-3' },
	unknown: { icon: CircleHelp, text: 'text-app-text-3' },
};

const clock = computed(() => props.now || Date.now());

// The socket can send several messages for one job (streamed output, then the result).
const jobs = computed(() => mergeSocketMessages(props.results.filter(r => r && (r.jid || r.client_id))));

const rows = computed(() => jobs.value.map((result) => {
	const key = result.jid || result.client_id;
	const state = runState(result, clock.value);
	const parts: string[] = [];
	const exitCode = exitCodeOf(result);
	if (exitCode !== null) parts.push(t('exit {code}', { code: String(exitCode) }));
	else if (result.pid && state === 'running') parts.push(`PID ${result.pid}`);
	const duration = formatDuration(jobDurationMs(result, clock.value));
	if (duration) parts.push(state === 'running' ? t('{duration} so far', { duration }) : duration);
	const stdout = result.result?.stdout ?? '';
	const stderr = result.result?.stderr ?? '';
	const libOs = toLibraryOs(result.os);
	const entry = result.library_entry_id
		? [props.entryName, result.library_version ? `v${result.library_version}` : '', libOs ? LIBRARY_OS_LABELS[libOs] : (result.os ?? '')]
				.filter(Boolean).join(' · ')
		: '';
	// A skipped device carries the reason ("no macOS implementation") as its summary.
	const note = state === 'skipped'
		? (result.result?.summary || result.error || '')
		: (state === 'lost' ? t('The server never received a result') : '');
	return {
		key,
		state,
		failed: state === 'failed' || state === 'timed_out',
		entry,
		note,
		name: result.client_name || result.client_id,
		meta: parts.join(' · ') || (state === 'running' ? t('starting') : ''),
		stdout,
		stderr,
		error: result.error ?? '',
		pid: result.pid,
		hasOutput: !!(stdout || stderr || result.error),
		expandable: state !== 'skipped' && (state === 'running' || !!(stdout || stderr || result.error)),
	};
}));

const summary = computed(() => {
	const s = summarizeJobs(jobs.value, clock.value);
	const parts: string[] = [];
	const ok = s.counts.successful;
	const failed = s.counts.failed;
	if (ok) parts.push(tn('{n} succeeded', '{n} succeeded', ok));
	if (failed) parts.push(tn('{n} failed', '{n} failed', failed));
	if (s.counts.timed_out) parts.push(tn('{n} timed out', '{n} timed out', s.counts.timed_out));
	if (s.counts.running) parts.push(tn('{n} running', '{n} running', s.counts.running));
	if (s.counts.lost) parts.push(tn('{n} without result', '{n} without result', s.counts.lost));
	if (s.counts.skipped) parts.push(tn('{n} skipped', '{n} skipped', s.counts.skipped));
	if (s.counts.unknown) parts.push(tn('{n} unknown', '{n} unknown', s.counts.unknown));
	if (!parts.length) return props.running ? t('Waiting for the devices') : t('No results');
	return parts.join(' · ');
});

const emptyText = computed(() => props.emptyMessage
	|| (props.running ? t('Starting the run… Results appear as each device finishes.') : t('No device reported a result.')));

const englishAgo = useTimeAgo(computed(() => props.startedAt ?? new Date()));
const nowTick = ref(Date.now());
useIntervalFn(() => {
	nowTick.value = Date.now();
}, 30_000);
const AGO_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['week', 604_800], ['day', 86_400], ['hour', 3600], ['minute', 60], ['second', 1]];
/** English as before (vueuse); another language through Intl. */
const startedAgo = computed(() => {
	if (uiLanguage() === 'en') return englishAgo.value;
	const seconds = Math.round(((props.startedAt ?? new Date()).getTime() - nowTick.value) / 1000);
	const [unit, size] = AGO_UNITS.find(([, size]) => Math.abs(seconds) >= size) ?? ['second', 1];
	return new Intl.RelativeTimeFormat(intlLocale(), { numeric: 'auto' }).format(Math.round(seconds / size), unit);
});

const expanded = ref<Set<string>>(new Set());
const manuallyToggled = new Set<string>();
const isExpanded = (key: string) => expanded.value.has(key);
const toggle = (key: string) => {
	manuallyToggled.add(key);
	const next = new Set(expanded.value);
	if (next.has(key)) next.delete(key);
	else next.add(key);
	expanded.value = next;
};

// Open the output (live or final) of a single-device run. With several devices nothing opens by
// itself: `rows` fills up as devices report, so its length doesn't say how many the run has.
watch(rows, (value) => {
	const [row] = value;
	if (!props.singleDevice || value.length !== 1 || !row?.expandable) return;
	if (manuallyToggled.has(row.key) || isExpanded(row.key)) return;
	expanded.value = new Set(expanded.value).add(row.key);
}, { immediate: true });
</script>

import type { Ref } from 'vue';
import type { CommandResult } from '~/types';
import { findStartedRuns, jobsMatchRun, mergeRunJobs, mergeSocketMessages, runState, type RunExpectation } from '~/utils/runHistory';

const POLL_MS = 4000;
/** For what each round asks: the next round tries again. */
const ONCE = { retry: false } as const;
/** How long to look for the server's record of a run before saying it has none. */
const FIND_TIMEOUT_MS = 20_000;

/**
 * Follows the run that was just started, independent of its websocket: the server only sends a
 * device's result when it finishes (plus streamed output, if the device supports it), so a long
 * run is silent for minutes and a dropped socket would lose it. This finds the run's multi-device
 * job on the server, polls its device jobs (running, finished, timed out) and fetches the output
 * of devices the socket didn't report.
 */
export const useRunTracker = (socketMessages: Ref<CommandResult[]>, socketOpen: Ref<boolean>) => {
	const { $api } = useNuxtApp();
	const profile = useProfile();

	const multiJobId = ref<string | null>(null);
	const polled = ref<CommandResult[]>([]);
	const fetched = ref(new Map<string, CommandResult>());
	const isTracking = ref(false);
	/** The server has no record of the run (it was rejected or never reached it). */
	const notRecorded = ref(false);
	const now = ref(Date.now());

	const taken = new Set<string>();
	let startedAt = 0;
	let expected: RunExpectation | null = null;
	let generation = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let ticker: ReturnType<typeof setInterval> | undefined;
	const fetching = new Set<string>();

	const socketJobs = computed(() => mergeSocketMessages(socketMessages.value.filter(m => m && (m.jid || m.client_id))));

	const jobs = computed<CommandResult[]>(() => {
		const listed = polled.value.map(j => fetched.value.get(j.jid) ?? j);
		return mergeRunJobs(socketJobs.value, listed);
	});

	const anyRunning = computed(() => jobs.value.some(j => runState(j, now.value) === 'running'));

	const stop = () => {
		clearTimeout(timer);
		clearInterval(ticker);
		timer = undefined;
		ticker = undefined;
		isTracking.value = false;
	};

	/** Output of finished devices the socket didn't deliver. */
	const fetchMissingOutput = async (gen: number) => {
		const socketFinal = new Set(socketJobs.value.filter(j => j.status && j.status !== 'running').map(j => j.jid));
		const todo = polled.value.filter(j => j.status && j.status !== 'running' && !socketFinal.has(j.jid) && !fetched.value.has(j.jid) && !fetching.has(j.jid));
		await Promise.all(todo.map(async (j) => {
			fetching.add(j.jid);
			try {
				const { data } = await $api.jobs.showForClient(j.client_id, j.jid, { retry: 1 });
				if (gen !== generation) return;
				const next = new Map(fetched.value);
				next.set(j.jid, data);
				fetched.value = next;
			}
			catch { /* shown without output */ }
			finally {
				fetching.delete(j.jid);
			}
		}));
	};

	const poll = async (gen: number) => {
		if (gen !== generation) return;
		let answered = false;
		try {
			// The socket names the run once a device reports; it wins over a guess from the list.
			const fromSocket = socketJobs.value.find(j => j.multi_job_id)?.multi_job_id;
			if (fromSocket && fromSocket !== multiJobId.value) {
				multiJobId.value = fromSocket;
				polled.value = [];
				fetched.value = new Map();
			}
			let jobsOfRun: CommandResult[] | null = null;
			if (!multiJobId.value) {
				const res = await $api.jobs.listRuns({ perPage: 10, createdBy: profile.profile?.username || undefined }, ONCE);
				if (gen !== generation) return;
				// A run started just before this one (by you, elsewhere) can qualify too: take the
				// first whose device jobs are what was started here.
				for (const jid of findStartedRuns(res.data ?? [], startedAt, profile.profile?.username, taken)) {
					const jobsRes = await $api.jobs.listRunJobs(jid, {}, ONCE);
					if (gen !== generation) return;
					const listed = jobsRes.data ?? [];
					if (!listed.length) break; // not dispatched yet: look again next round
					if (!jobsMatchRun(listed, expected)) {
						taken.add(jid);
						continue;
					}
					multiJobId.value = jid;
					jobsOfRun = listed;
					break;
				}
			}
			if (multiJobId.value) {
				taken.add(multiJobId.value);
				if (!jobsOfRun) {
					const res = await $api.jobs.listRunJobs(multiJobId.value, {}, ONCE);
					if (gen !== generation) return;
					jobsOfRun = res.data ?? [];
				}
				polled.value = jobsOfRun;
				await fetchMissingOutput(gen);
				if (gen !== generation) return;
			}
			answered = true;
		}
		catch { /* try again on the next round */ }

		const elapsed = Date.now() - startedAt;
		// Only the server can say that it has no record, not a server that is away.
		if (answered && !multiJobId.value && !socketOpen.value && elapsed > FIND_TIMEOUT_MS && !socketJobs.value.length) {
			notRecorded.value = true;
			stop();
			return;
		}
		const done = !socketOpen.value
			&& (multiJobId.value ? polled.value.length > 0 || elapsed > FIND_TIMEOUT_MS : socketJobs.value.length > 0)
			&& !anyRunning.value
			&& fetching.size === 0;
		if (done) {
			stop();
			return;
		}
		timer = setTimeout(() => poll(gen), POLL_MS);
	};

	/** Starts following a run that was started just now, described by `expect`. */
	const start = (expect: RunExpectation | null = null) => {
		stop();
		generation++;
		startedAt = Date.now();
		expected = expect;
		multiJobId.value = null;
		polled.value = [];
		fetched.value = new Map();
		notRecorded.value = false;
		isTracking.value = true;
		now.value = Date.now();
		ticker = setInterval(() => {
			now.value = Date.now();
		}, 1000);
		if (!profile.profile?.username) profile.fetchProfile();
		const gen = generation;
		timer = setTimeout(() => poll(gen), 1500);
	};

	// The socket closing is a good moment to look again (it may have dropped mid-run).
	watch(socketOpen, (open) => {
		if (open || !isTracking.value) return;
		clearTimeout(timer);
		const gen = generation;
		timer = setTimeout(() => poll(gen), 500);
	});

	onBeforeUnmount(stop);

	return { start, stop, jobs, multiJobId, isTracking, notRecorded, anyRunning, now };
};

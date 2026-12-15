/**
 * Secrets shown on screen for a short time. They are handed to `onChange` only (a component's own state), never
 * stored anywhere else. Pure, tested in tests/timedSecrets.test.ts.
 */
export const SHOW_SECRET_MS = 30_000;

interface Options {
	/** The secrets shown now, by id. */
	onChange: (shown: Record<number, string>) => void;
	setTimer?: (fn: () => void, ms: number) => unknown;
	clearTimer?: (timer: unknown) => void;
}

export const createTimedSecrets = ({
	onChange,
	setTimer = (fn, ms) => setTimeout(fn, ms),
	clearTimer = timer => clearTimeout(timer as ReturnType<typeof setTimeout>),
}: Options) => {
	const shown = new Map<number, { value: string; timer: unknown }>();
	// Counts clear() calls, so an answer that arrives after one is dropped.
	let generation = 0;
	const notify = () => onChange(Object.fromEntries([...shown].map(([id, { value }]) => [id, value])));

	const drop = (id: number) => {
		const entry = shown.get(id);
		if (entry) clearTimer(entry.timer);
		shown.delete(id);
	};
	const hide = (id: number) => {
		drop(id);
		notify();
	};

	return {
		hide,
		/** Fetches a secret and shows it until the time is up. A failure is the caller's to report. */
		async reveal(id: number, fetchSecret: () => Promise<string>) {
			const asked = generation;
			const value = await fetchSecret();
			if (asked !== generation) return;
			drop(id);
			shown.set(id, { value, timer: setTimer(() => hide(id), SHOW_SECRET_MS) });
			notify();
		},
		/** Hides everything, also answers still on their way. */
		clear() {
			generation++;
			[...shown.keys()].forEach(drop);
			notify();
		},
	};
};

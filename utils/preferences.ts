/**
 * The user's preferences (GET/PUT /me/preferences): defaults, reading unknown values, the one-time copy of what
 * this browser holds, and the queue that saves changes in order. Pure helpers, tested in tests/preferences.test.ts;
 * stores/preferences.ts puts them together.
 */
import { isDesktopKeyboard } from './desktopKeyboards.ts';
import { type LanguageCode, parseLanguage } from './i18n.ts';
import { parseClosedSections } from './sections.ts';

export type ThemePreference = 'auto' | 'light' | 'dark';
/** 'auto' follows the browser. */
export type LanguagePreference = 'auto' | LanguageCode;

export interface TerminalPreferences {
	font_size: number;
	/** 'match' follows Procy's theme; else the name of a colour scheme. */
	colors: string;
	cursor: 'block' | 'bar' | 'underline';
	cursor_blink: boolean;
	/** Lines. */
	scrollback: number;
	copy_on_select: boolean;
	/** Describes the output to screen readers, which makes the terminal slower. */
	screen_reader: boolean;
}

/** Remote desktops. A device's own settings win over these. */
export interface DesktopPreferences {
	/** 'window' follows the window; else a fixed size such as '1280x720'. */
	size: string;
	/** Of a picture that isn't as large as the window. */
	scale: 'fit' | 'actual';
	/** '' follows the browser's language. */
	keyboard: string;
	quality: 'low' | 'balanced' | 'best';
	sound: boolean;
	/** On a touch screen: the finger moves the pointer, or touches what is under it. */
	touch: 'touchpad' | 'direct';
}

export interface Preferences {
	theme: ThemePreference;
	/** Also the language of the emails the server sends. */
	language: LanguagePreference;
	command_history: number;
	terminal: TerminalPreferences;
	desktop: DesktopPreferences;
	/** Sections of pages that the user closed (utils/sections.ts). */
	closed_sections: string[];
}

export interface PreferencesPatch {
	theme?: ThemePreference;
	language?: LanguagePreference;
	command_history?: number;
	terminal?: Partial<TerminalPreferences>;
	desktop?: Partial<DesktopPreferences>;
	closed_sections?: string[];
}

/** The sections of the document that hold several values. */
export const SECTIONS = ['terminal', 'desktop'] as const;

export const COMMAND_HISTORY_MAX = 200;
export const DEFAULT_COMMAND_HISTORY = 50;
export const DEFAULT_TERMINAL: Readonly<TerminalPreferences> = Object.freeze({
	font_size: 14, colors: 'match', cursor: 'block', cursor_blink: true, scrollback: 5000, copy_on_select: false,
	screen_reader: false,
});
export const DEFAULT_DESKTOP: Readonly<DesktopPreferences> = Object.freeze({
	size: 'window', scale: 'fit', keyboard: '', quality: 'balanced', sound: false, touch: 'touchpad',
});
export const DESKTOP_SIZES = ['1024x768', '1280x720', '1280x960', '1600x900', '1920x1080', '2560x1440'];

const record = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' ? raw as Record<string, unknown> : {});
const wholeNumber = (raw: unknown, min: number, max: number, fallback: number): number =>
	(typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : fallback);

export const parseTheme = (raw: unknown): ThemePreference | null =>
	(raw === 'auto' || raw === 'light' || raw === 'dark' ? raw : null);

/** 0 to 200, from a number or a field's text; null for anything else. */
export const parseCommandHistory = (raw: unknown): number | null => {
	if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) return null;
	const n = Number(raw);
	return Number.isInteger(n) && n >= 0 && n <= COMMAND_HISTORY_MAX ? n : null;
};

export const parseTerminal = (raw: unknown): TerminalPreferences => {
	const t = record(raw);
	const d = DEFAULT_TERMINAL;
	return {
		font_size: wholeNumber(t.font_size, 6, 72, d.font_size),
		colors: typeof t.colors === 'string' && t.colors ? t.colors : d.colors,
		cursor: t.cursor === 'bar' || t.cursor === 'underline' || t.cursor === 'block' ? t.cursor : d.cursor,
		cursor_blink: typeof t.cursor_blink === 'boolean' ? t.cursor_blink : d.cursor_blink,
		scrollback: wholeNumber(t.scrollback, 0, 1_000_000, d.scrollback),
		copy_on_select: typeof t.copy_on_select === 'boolean' ? t.copy_on_select : d.copy_on_select,
		screen_reader: typeof t.screen_reader === 'boolean' ? t.screen_reader : d.screen_reader,
	};
};

/** A fixed size, or null for one that follows the window. */
export const fixedSize = (size: string): { width: number; height: number } | null => {
	const [, w, h] = /^(\d{3,4})x(\d{3,4})$/.exec(size) ?? [];
	return w && h ? { width: Number(w), height: Number(h) } : null;
};

export const parseDesktop = (raw: unknown): DesktopPreferences => {
	const t = record(raw);
	const d = DEFAULT_DESKTOP;
	return {
		size: typeof t.size === 'string' && fixedSize(t.size) ? t.size : d.size,
		scale: t.scale === 'actual' ? 'actual' : d.scale,
		keyboard: isDesktopKeyboard(t.keyboard) ? t.keyboard : d.keyboard,
		quality: t.quality === 'low' || t.quality === 'best' ? t.quality : d.quality,
		sound: t.sound === true,
		touch: t.touch === 'direct' ? 'direct' : d.touch,
	};
};

/**
 * What the fields before this section held. They were stored with their defaults as soon as the page was opened, so
 * those say nothing.
 */
export const desktopFromOldFields = (get: (key: string) => string | null): DesktopPreferences => {
	const size = `${get('profile_rdp_width') ?? ''}x${get('profile_rdp_height') ?? ''}`;
	const keyboard = get('profile_keyboard_layout');
	return parseDesktop({ size: size === '1024x768' ? '' : size, keyboard: keyboard === 'en-us-qwerty' ? '' : keyboard });
};

export const parsePreferences = (raw: unknown): Preferences => {
	const doc = record(raw);
	return {
		theme: parseTheme(doc.theme) ?? 'auto',
		language: parseLanguage(doc.language) ?? 'auto',
		command_history: parseCommandHistory(doc.command_history) ?? DEFAULT_COMMAND_HISTORY,
		terminal: parseTerminal(doc.terminal),
		desktop: parseDesktop(doc.desktop),
		closed_sections: parseClosedSections(doc.closed_sections),
	};
};

/** Both changes as one, `later` winning. */
export const mergePatches = (earlier: PreferencesPatch, later: PreferencesPatch): PreferencesPatch => ({
	...earlier,
	...later,
	...Object.fromEntries(SECTIONS.filter(k => earlier[k] || later[k]).map(k => [k, { ...earlier[k], ...later[k] }])),
});

/** The preferences with changes the server doesn't have yet. */
export const overlayPatch = (prefs: Preferences, patch: PreferencesPatch | null): Preferences => ({
	...prefs,
	...patch,
	terminal: { ...prefs.terminal, ...patch?.terminal },
	desktop: { ...prefs.desktop, ...patch?.desktop },
});

/**
 * What this browser holds and the server's document lacks, or null. Default values stay out, because another
 * browser may hold one the user chose. `owner` is the user this browser's values were last synced for: someone
 * else's are not copied.
 */
export const localValuesToCopy = (
	doc: unknown,
	local: Preferences,
	{ owner, username }: { owner: string | null; username: string },
): PreferencesPatch | null => {
	if (!username || (owner && owner !== username)) return null;
	const has = record(doc);
	const patch: PreferencesPatch = {};
	if (has.theme === undefined && local.theme !== 'auto') patch.theme = local.theme;
	if (has.language === undefined && local.language !== 'auto') patch.language = local.language;
	if (has.command_history === undefined && local.command_history !== DEFAULT_COMMAND_HISTORY) patch.command_history = local.command_history;
	if (has.terminal === undefined && (Object.keys(DEFAULT_TERMINAL) as (keyof TerminalPreferences)[]).some(k => local.terminal[k] !== DEFAULT_TERMINAL[k])) {
		patch.terminal = { ...local.terminal };
	}
	if (has.desktop === undefined && (Object.keys(DEFAULT_DESKTOP) as (keyof DesktopPreferences)[]).some(k => local.desktop[k] !== DEFAULT_DESKTOP[k])) {
		patch.desktop = { ...local.desktop };
	}
	if (has.closed_sections === undefined && local.closed_sections.length) patch.closed_sections = [...local.closed_sections];
	return Object.keys(patch).length ? patch : null;
};

/** Number options of a select, with the current value added when it isn't one of them. */
export const withCurrent = (options: number[], current: number): number[] =>
	[...new Set([...options, current])].sort((a, b) => a - b);

// ---- Saving in order ----

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface QueueOptions {
	send: (patch: PreferencesPatch) => Promise<void>;
	/** How long to wait for further changes, in milliseconds. */
	delay: number;
	onState: (state: SaveState, error?: unknown) => void;
	setTimer?: (fn: () => void, ms: number) => unknown;
	clearTimer?: (timer: unknown) => void;
}

/**
 * Collects changes and sends them one request at a time, so an older request can never land after a newer one.
 * A refused change stays pending and goes along with the next one, or with flush().
 */
export const createSaveQueue = ({
	send,
	delay,
	onState,
	setTimer = (fn, ms) => setTimeout(fn, ms),
	clearTimer = timer => clearTimeout(timer as ReturnType<typeof setTimeout>),
}: QueueOptions) => {
	type Waiter = (saved: boolean) => void;
	let queued: PreferencesPatch | null = null;
	let inFlight: PreferencesPatch | null = null;
	let waiting: Waiter[] = [];
	let waitingInFlight: Waiter[] = [];
	let timer: unknown = null;
	/** The wait was over while a request was under way: send right after it. */
	let due = false;
	let generation = 0;

	const stopTimer = () => {
		if (timer !== null) clearTimer(timer);
		timer = null;
	};

	const run = async () => {
		stopTimer();
		if (!queued) return;
		if (inFlight) {
			due = true;
			return;
		}
		const current = generation;
		const patch = queued;
		inFlight = patch;
		queued = null;
		waitingInFlight = waiting;
		waiting = [];
		onState('saving');
		let failure: { error: unknown } | null = null;
		try {
			await send(patch);
		}
		catch (error) {
			failure = { error };
		}
		if (current !== generation) return;
		const waiters = waitingInFlight;
		waitingInFlight = [];
		inFlight = null;
		if (failure) queued = queued ? mergePatches(patch, queued) : patch;
		if (failure) onState('error', failure.error);
		else if (!queued) onState('saved');
		waiters.forEach(resolve => resolve(!failure));
		if (due) {
			due = false;
			void run();
		}
	};

	return {
		/** Resolves to whether the change was saved; never rejects. */
		push(patch: PreferencesPatch): Promise<boolean> {
			queued = queued ? mergePatches(queued, patch) : patch;
			stopTimer();
			timer = setTimer(() => void run(), delay);
			return new Promise(resolve => waiting.push(resolve));
		},
		/** Sends what is pending now; also the way to try again. */
		flush: () => void run(),
		/** Changes the server hasn't confirmed, or null. */
		pending: (): PreferencesPatch | null => (inFlight && queued ? mergePatches(inFlight, queued) : queued ?? inFlight),
		/** Forgets everything (another user signs in). */
		reset() {
			generation++;
			stopTimer();
			queued = null;
			inFlight = null;
			due = false;
			[...waiting, ...waitingInFlight].forEach(resolve => resolve(false));
			waiting = [];
			waitingInFlight = [];
			onState('idle');
		},
	};
};

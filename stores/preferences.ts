import { useLocalStorage } from '@vueuse/core';
import { defineStore } from 'pinia';
import { apiErrorMessage } from '~/utils/apiError';
import { parseLanguage } from '~/utils/i18n';
import { httpStatusOf } from '~/utils/apiStatus';
import { parseClosedSections, withSection } from '~/utils/sections';
import {
	createSaveQueue, DEFAULT_COMMAND_HISTORY, DEFAULT_DESKTOP, DEFAULT_TERMINAL, desktopFromOldFields, localValuesToCopy, mergePatches,
	overlayPatch, parseCommandHistory, parseDesktop, parsePreferences, parseTerminal, parseTheme, SECTIONS,
	type DesktopPreferences, type LanguagePreference, type Preferences, type PreferencesPatch, type SaveState, type TerminalPreferences, type ThemePreference,
} from '~/utils/preferences';

/** Changes made this quickly after each other are saved together. */
const SAVE_DELAY_MS = 400;

/**
 * The signed-in user's preferences. On servers with the `credentials` capability they are kept on the server and
 * follow the user to every browser; local storage is a cache then, so the theme is right before the first answer.
 * On other servers local storage is all there is, as before.
 *
 * Change them with the save… actions: the new value applies at once and is saved shortly after. `saveState` and
 * `saveError` say how that went; the returned promise resolves to whether it worked and never rejects.
 */
export const usePreferencesStore = defineStore('preferences', () => {
	const { $api } = useNuxtApp();
	const statusStore = useStatusStore();
	const profileStore = useProfile();

	// ---- This browser's copy (the keys of theme and command history are older than this store) ----
	const { colorMode } = useTheme();
	const { choice: localLanguage } = useLanguage();
	const localHistory = useLocalStorage<number>('profile_command_history_max_entries', DEFAULT_COMMAND_HISTORY, { writeDefaults: false });
	const localTerminal = useLocalStorage<Partial<TerminalPreferences>>('profile_terminal', {}, { writeDefaults: false });
	// Empty until the first sync or change: then the fields of earlier versions count.
	const localDesktop = useLocalStorage<Partial<DesktopPreferences>>('profile_desktop', {}, { writeDefaults: false });
	const localClosed = useLocalStorage<string[]>('profile_closed_sections', [], { writeDefaults: false });
	/** Whom this browser's copy belongs to, once it has been synced with the server. */
	const localOwner = useLocalStorage('profile_preferences_user', '', { writeDefaults: false });

	const theme = computed<ThemePreference>(() => parseTheme(colorMode.value) ?? 'auto');
	const languageChoice = computed<LanguagePreference>(() => parseLanguage(localLanguage.value) ?? 'auto');
	const commandHistory = computed(() => parseCommandHistory(localHistory.value) ?? DEFAULT_COMMAND_HISTORY);
	/** Always the same object, so it can be passed around. Change it with saveTerminal(). */
	const terminal = reactive<TerminalPreferences>({ ...DEFAULT_TERMINAL });
	// Also runs when another tab saved something (storage event).
	watch(localTerminal, value => Object.assign(terminal, parseTerminal(value)), { immediate: true, flush: 'sync' });
	/** The same for remote desktops; change it with saveDesktop(). */
	const desktop = reactive<DesktopPreferences>({ ...DEFAULT_DESKTOP });
	watch(localDesktop, (value) => {
		Object.assign(desktop, Object.keys(value).length ? parseDesktop(value) : desktopFromOldFields(key => localStorage.getItem(key)));
	}, { immediate: true, flush: 'sync' });

	/** Keys of the sections the user closed; change them with saveSection(). */
	const closedSections = computed(() => parseClosedSections(localClosed.value));

	const applyLocally = (prefs: Preferences) => {
		if (theme.value !== prefs.theme) colorMode.value = prefs.theme;
		if (languageChoice.value !== prefs.language) localLanguage.value = prefs.language;
		localHistory.value = prefs.command_history;
		localTerminal.value = { ...prefs.terminal };
		localDesktop.value = { ...prefs.desktop };
		if (prefs.closed_sections.join('\n') !== closedSections.value.join('\n')) localClosed.value = [...prefs.closed_sections];
	};
	const local = (): Preferences => ({ theme: theme.value, language: languageChoice.value, command_history: commandHistory.value, terminal: { ...terminal }, desktop: { ...desktop }, closed_sections: closedSections.value });

	// ---- The server's copy ----
	/** The server keeps the preferences. False until they are loaded, and on servers that don't. */
	const onServer = ref(false);
	const saveState = ref<SaveState>('idle');
	const saveError = ref('');

	// Counts sign-ins and sign-outs: answers to an earlier user's requests are dropped.
	let session = 0;
	// Counts changes made here: an answer from before the last one is out of date.
	let revision = 0;
	let loading: Promise<void> | null = null;
	/** The page is closing: no time for a second request. */
	let closing = false;

	const queue = createSaveQueue({
		delay: SAVE_DELAY_MS,
		onState: (state, error) => {
			saveState.value = state;
			saveError.value = state === 'error' ? apiErrorMessage(error) : '';
		},
		send: async (patch) => {
			const current = session;
			const quick = closing;
			await load();
			if (current !== session || !onServer.value) return;
			const body: Record<string, unknown> = { ...patch };
			const sections = SECTIONS.filter(k => patch[k]);
			if (sections.length) {
				// The server replaces a section as a whole: keep fields changed on another device in the meantime.
				const base = quick ? local() : parsePreferences(await $api.preferences.get());
				if (current !== session) return;
				sections.forEach((k) => {
					body[k] = { ...base[k], ...patch[k] };
				});
			}
			const sent = revision;
			const doc = await $api.preferences.merge(body);
			if (current === session && sent === revision) applyLocally(overlayPatch(parsePreferences(doc), queue.pending()));
		},
	});

	const loadDocument = async (current: number) => {
		await statusStore.ensureStatus();
		if (!statusStore.isEnabled('credentials')) return;
		await profileStore.ensureProfile();
		let doc: unknown;
		try {
			doc = await $api.preferences.get();
		}
		catch (e) {
			const status = httpStatusOf(e);
			if (status === 403 || status === 404) return; // not offered to this user: local storage it is
			throw e;
		}
		if (current !== session) return;

		// Once per user: values chosen in this browser before the server kept them.
		const username = profileStore.profile?.username ?? '';
		// Whose values these are isn't known: tried again with the next load().
		if (!username) throw new Error('The profile isn’t loaded.');
		let unsaved: PreferencesPatch | null = localValuesToCopy(doc, local(), { owner: localOwner.value || null, username });
		if (unsaved) {
			try {
				doc = await $api.preferences.merge({ ...unsaved });
				unsaved = null;
			}
			catch {
				// Still used here, and copied the next time.
			}
			if (current !== session) return;
		}
		if (!unsaved) localOwner.value = username;
		applyLocally(overlayPatch(parsePreferences(doc), mergePatches(unsaved ?? {}, queue.pending() ?? {})));
		onServer.value = true;
	};

	/** Loads the server's copy, once per sign-in; app.vue does this. Rejects when the server can't be asked, and then tries again when called again. */
	const load = (): Promise<void> => {
		if (!loading) {
			const current = session;
			loading = loadDocument(current).catch((e) => {
				if (current === session) loading = null;
				throw e;
			});
		}
		return loading;
	};

	/** Reads the server's copy again, for changes made on another device. Keeps the current values when that fails. */
	const refresh = async () => {
		if (!onServer.value) return load().catch(() => {});
		if (queue.pending()) return;
		const current = session;
		const asked = revision;
		try {
			const doc = await $api.preferences.get();
			if (current === session && asked === revision) applyLocally(parsePreferences(doc));
		}
		catch {
			// The values from before are still good.
		}
	};

	const save = (patch: PreferencesPatch): Promise<boolean> => {
		revision++;
		applyLocally(overlayPatch(local(), patch));
		return queue.push(patch);
	};
	const saveTheme = (value: ThemePreference) => save({ theme: value });
	const saveLanguage = (value: LanguagePreference) => save({ language: value });
	/** 0 to 200. */
	const saveCommandHistory = (value: number) => save({ command_history: value });
	const saveTerminal = (patch: Partial<TerminalPreferences>) => save({ terminal: { ...patch } });
	const saveDesktop = (patch: Partial<DesktopPreferences>) => save({ desktop: { ...patch } });

	const saveSection = (key: string, open: boolean) => save({ closed_sections: withSection(closedSections.value, key, open) });

	/** Sends changes that are still waiting; also the way to try again after an error. */
	const flush = (options: { closing?: boolean } = {}) => {
		closing = !!options.closing;
		queue.flush();
		closing = false;
	};

	/** Another user signs in, or this one out. */
	const reset = () => {
		session++;
		loading = null;
		onServer.value = false;
		queue.reset();
	};

	return {
		theme, languageChoice, commandHistory, terminal, desktop, closedSections, onServer, saveState, saveError,
		load, refresh, saveTheme, saveLanguage, saveCommandHistory, saveTerminal, saveDesktop, saveSection, flush, reset,
	};
});

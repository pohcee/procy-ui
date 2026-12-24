/**
 * Recordings of terminals and remote desktops in the browser: the organization's setting (GET/PUT /recordings/settings), the list
 * (GET /recordings), one recording, its index and its events (GET /recordings/{id}/index, /events), and the open
 * terminal sessions that aren't recorded (GET /recordings/unrecorded). A recording holds what appeared on the screen
 * and its size changes: keystrokes aren't recorded as such, but typed text the shell echoes is on the screen.
 * Parsers are tolerant: missing or mistyped fields (an older server) become defaults rather than errors. Pure
 * functions with no Vue or Nuxt imports, tested in tests/recordings.test.ts.
 */

import { intlLocale, t, tc, tn } from './i18n.ts';

type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const positiveInt = (v: unknown, otherwise: number): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : otherwise);
const unwrap = (raw: unknown): unknown => {
	const o = obj(raw);
	return o && 'data' in o ? o.data : raw;
};

/** A label and a line, in the language shown now. */
const labelled = (label: () => string, line: () => string): { label: string; line: string } => ({
	get label() {
		return label();
	},
	get line() {
		return line();
	},
});

// ---- the organization's setting ----

export const RECORDING_MODES = ['off', 'on', 'required'] as const;
export type RecordingSettingsMode = typeof RECORDING_MODES[number];
const isMode = (v: unknown): v is RecordingSettingsMode => (RECORDING_MODES as readonly unknown[]).includes(v);

export const DESKTOP_MODE_TEXT: Record<RecordingSettingsMode, { label: string; line: string }> = {
	off: labelled(() => t('Off'), () => t('Remote desktops aren’t recorded.')),
	on: labelled(() => t('Record when possible'), () => t('If recording can’t start or stops, the desktop goes on unrecorded, and the person is told.')),
	required: labelled(() => tc('recording', 'Required'), () => t('A desktop that can’t be recorded doesn’t open, and one whose recording stops ends.')),
};

export const RECORDING_MODE_TEXT: Record<RecordingSettingsMode, { label: string; line: string }> = {
	off: labelled(() => t('Off'), () => t('Terminal sessions aren’t recorded.')),
	on: labelled(() => t('Record when possible'), () => t('If recording can’t start or fails, the session goes on unrecorded, and the person is told.')),
	required: labelled(() => tc('recording', 'Required'), () => t('A session that can’t be recorded doesn’t start, and one whose recording fails ends.')),
};

export const VAULT_STATES = ['unlocked', 'locked', 'not_set_up'] as const;
export type VaultState = typeof VAULT_STATES[number];

export interface RecordingSettings {
	mode: RecordingSettingsMode;
	retentionDays: number;
	/** The server's shortest retention (0: none said). */
	minRetentionDays: number;
	maxRetentionDays: number;
	/** How long recordings are kept now: after a shortening, the old retention until `retentionShortenedUntil`. */
	effectiveRetentionDays: number;
	retentionShortenedUntil: string | null;
	maxSessionBytes: number;
	/** The most output recorded of one session (0: not said). */
	maxSessionOutputBytes: number;
	maxOrganizationBytes: number;
	usedBytes: number;
	updatedAt: string | null;
	updatedBy: string;
	/** Recordings are encrypted with the vault's key; '' when the server doesn't say. */
	vault: VaultState | '';
	/** False on a server whose configuration turns recording off, or that can't open its recordings (true when not said). */
	serverRecords: boolean;
	/** Why the server can't open its recordings database; '' when it can. Nothing can be changed then. */
	problem: string;
	/** With a problem: the setting can't be read either, and terminals are refused as with Required. */
	modeUnknown: boolean;
	/** The copy of the modes next to the recordings database can't be written; '' when it can. */
	modeCopyProblem: string;
	/** Recording of remote desktops; null on servers that can't record them (older ones): nothing for desktops is offered. */
	desktop: DesktopRecordingSettings | null;
}

export const DESKTOP_UNAVAILABLE = ['no_desktops', 'disabled', 'no_store', 'store_checking', 'store_failed', 'store_not_shared', 'nodes_updating'] as const;
export type DesktopUnavailable = typeof DESKTOP_UNAVAILABLE[number];

/** What an administrator is told when the server doesn't say it in its own words. */
const DESKTOP_UNAVAILABLE_TEXT: Record<DesktopUnavailable, string> = {
	get no_desktops() { return t('This server doesn’t open remote desktops.'); },
	get disabled() { return t('Recording is turned off on this server.'); },
	get no_store() { return t('The server has no place to keep recordings of remote desktops.'); },
	get store_checking() { return t('The server is still checking where it keeps recordings of remote desktops. Try again in a minute.'); },
	get store_failed() { return t('The server can’t write where it keeps recordings of remote desktops.'); },
	get store_not_shared() { return t('The servers of this cluster don’t all keep recordings of remote desktops in the same place.'); },
	get nodes_updating() { return t('A server of an earlier release still runs. It can be turned on once every server is updated.'); },
};

export interface DesktopRecordingSettings {
	mode: RecordingSettingsMode;
	/** Whether `on` or `required` may be chosen now; turning it off or keeping the mode always may. */
	canTurnOn: boolean;
	/** Why it can't be turned on ('' when it can, or for a reason this page doesn't know). */
	unavailable: DesktopUnavailable | '';
	/** The same as a sentence; '' when it can be turned on. */
	unavailableMessage: string;
	/** Whether this server can record desktops now. */
	serverRecords: boolean;
	/** At most this many pictures a second (1 or 2). */
	picturesPerSecond: number;
	maxSessionBytes: number;
	maxOrganizationBytes: number;
	/** Of desktop recordings only. */
	usedBytes: number;
}

const parseDesktopSettings = (raw: unknown): DesktopRecordingSettings | null => {
	const o = obj(raw);
	if (!o) return null;
	const canTurnOn = o.can_turn_on === true;
	const unavailable = (DESKTOP_UNAVAILABLE as readonly unknown[]).includes(o.unavailable) ? o.unavailable as DesktopUnavailable : '';
	return {
		mode: isMode(o.mode) ? o.mode : 'off',
		canTurnOn,
		unavailable: canTurnOn ? '' : unavailable,
		unavailableMessage: canTurnOn
			? ''
			: str(o.unavailable_message) || (unavailable ? DESKTOP_UNAVAILABLE_TEXT[unavailable] : t('Remote desktops can’t be recorded on this server now.')),
		serverRecords: o.server_records === true,
		picturesPerSecond: o.pictures_per_second === 2 ? 2 : 1,
		maxSessionBytes: count(o.max_session_bytes),
		maxOrganizationBytes: count(o.max_organization_bytes),
		usedBytes: count(o.used_bytes),
	};
};

export const parseRecordingSettings = (raw: unknown): RecordingSettings | null => {
	const o = obj(unwrap(raw));
	if (!o) return null;
	const maxRetentionDays = positiveInt(o.max_retention_days, 3650);
	const retentionDays = positiveInt(o.retention_days, Math.min(90, maxRetentionDays));
	return {
		mode: isMode(o.mode) ? o.mode : 'off',
		retentionDays,
		minRetentionDays: positiveInt(o.min_retention_days, 0),
		maxRetentionDays,
		effectiveRetentionDays: positiveInt(o.effective_retention_days, retentionDays),
		retentionShortenedUntil: strOrNull(o.retention_shortened_until),
		maxSessionBytes: count(o.max_session_bytes),
		maxSessionOutputBytes: count(o.max_session_output_bytes),
		maxOrganizationBytes: count(o.max_organization_bytes),
		usedBytes: count(o.used_bytes),
		updatedAt: strOrNull(o.updated_at),
		updatedBy: str(o.updated_by),
		vault: (VAULT_STATES as readonly unknown[]).includes(o.vault) ? o.vault as VaultState : '',
		serverRecords: o.server_records !== false,
		problem: str(o.problem),
		modeUnknown: o.mode_unknown === true,
		modeCopyProblem: str(o.mode_copy_problem),
		desktop: parseDesktopSettings(o.desktop),
	};
};

/** Why recording can't work now, '' when it can (or the server doesn't say). */
export const vaultWarning = (s: RecordingSettings | null): string => {
	if (s?.vault === 'locked') return t('Recordings can’t be made or replayed while the vault is locked. With Required, terminals don’t start. Unlock the vault.');
	if (s?.vault === 'not_set_up') return t('Set up the vault first: recordings are encrypted with its key. Until then nothing is recorded, and with Required terminals don’t start.');
	return '';
};

/** The English of serverDoesntRecord(), which tests compare with. */
export const SERVER_DOESNT_RECORD = 'This server doesn’t record terminal sessions; with Required, terminals are refused here.'; // i18n-ignore
const serverDoesntRecord = (): string => t('This server doesn’t record terminal sessions; with Required, terminals are refused here.');

/** Why this server records nothing now, '' when it records. */
export const serverWarning = (s: RecordingSettings | null): string => {
	if (!s) return '';
	if (s.problem) {
		const terminals = s.modeUnknown
			? t('This organization’s setting can’t be read either, so its terminal sessions are refused.')
			: s.mode === 'required'
				? t('This organization requires recording, so its terminal sessions are refused.')
				: s.mode === 'on'
					? t('Terminal sessions go on unrecorded.')
					: '';
		return `${t('Recordings are unavailable on this server: {problem}.', { problem: s.problem })} ${terminals}`.trim();
	}
	if (!s.serverRecords) return serverDoesntRecord();
	if (s.modeCopyProblem) {
		return t('Recording works, but {problem}. Until it can, a lost recordings database would be judged by an older copy of this setting.', { problem: s.modeCopyProblem });
	}
	return '';
};

/** What a recording holds: the screen, not commands. */
export const recordedScreen = (): string => t('A recording shows what appeared on the screen, not commands. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is. A program can hide its output or turn off echo.');
/** What isn't recorded, also when recording is required. */
const notRecordedText = (): string => t('Not recorded, also under Required: commands, scripts, library runs and schedules, the files panel, drives, remote desktop (RDP and VNC), procy connect, tunnels, and the add-my-key script.');
/** The same, from a server that records remote desktops opened on the website. */
const notRecordedWithDesktops = (): string => t('Not recorded, also under Required: commands, scripts, library runs and schedules, the files panel, drives, VNC, procy connect, procy rdp, tunnels, and the add-my-key script.');
export const notRecorded = (s: Pick<RecordingSettings, 'desktop'> | null): string => (s?.desktop ? notRecordedWithDesktops() : notRecordedText());

// The English of the texts above, which tests compare with; shown through the functions.
export const RECORDED_SCREEN = 'A recording shows what appeared on the screen, not commands. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is. A program can hide its output or turn off echo.'; // i18n-ignore
export const NOT_RECORDED = 'Not recorded, also under Required: commands, scripts, library runs and schedules, the files panel, drives, remote desktop (RDP and VNC), procy connect, tunnels, and the add-my-key script.'; // i18n-ignore
export const NOT_RECORDED_WITH_DESKTOPS = 'Not recorded, also under Required: commands, scripts, library runs and schedules, the files panel, drives, VNC, procy connect, procy rdp, tunnels, and the add-my-key script.'; // i18n-ignore

/** What a recording of a remote desktop holds. */
export const desktopRecordedText = (picturesPerSecond = 1): string => (picturesPerSecond === 2
	? t('A recording of a remote desktop holds pictures of the screen, about twice a second, and where the pointer is. Keys as typed, the clipboard and sound aren’t recorded. Something shown for less than a second may be missing.')
	: t('A recording of a remote desktop holds pictures of the screen, about once a second, and where the pointer is. Keys as typed, the clipboard and sound aren’t recorded. Something shown for less than a second may be missing.'));

/** Terminals must be recorded, while desktops, a setting of their own, aren't: said plainly, '' otherwise. */
export const desktopsNotRecordedWarning = (s: RecordingSettings | null): string => {
	if (!s?.desktop || s.mode !== 'required' || s.desktop.mode !== 'off') return '';
	return t('Terminals must be recorded, but remote desktops opened on the website aren’t recorded: they have a setting of their own, which is off.');
};
/** About end-to-end tunnels. */
export const relayedEncrypted = (): string => t('Procy servers relay this traffic encrypted and don’t see its contents.');
/** The English of relayedEncrypted(). */
export const RELAYED_ENCRYPTED = 'Procy servers relay this traffic encrypted and don’t see its contents.'; // i18n-ignore

/** What the terminal says before connecting, '' when the organization doesn't record. */
const recordedNotice = (): string => t('This session will be recorded. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is.');
/** What the terminal says before connecting where the organization records and this server doesn't, or can't now. */
const notRecordedHere = (): string => t('This server doesn’t record terminal sessions now, so this session won’t be recorded.');
/** What a remote desktop says before it opens, '' when the organization doesn't record desktops (or the server can't). */
export const desktopRecordedNotice = (): string => t('This remote desktop will be recorded: pictures of the screen and where the pointer is. Keys as typed, the clipboard and sound aren’t recorded.');
const desktopNotRecordedHere = (): string => t('This server can’t record remote desktops now, so this one won’t be recorded.');
// The English of the two above, which tests compare with.
export const DESKTOP_RECORDED_NOTICE = 'This remote desktop will be recorded: pictures of the screen and where the pointer is. Keys as typed, the clipboard and sound aren’t recorded.'; // i18n-ignore
export const DESKTOP_NOT_RECORDED_HERE = 'This server can’t record remote desktops now, so this one won’t be recorded.'; // i18n-ignore
export const desktopRecordingNotice = (s: RecordingSettings | null): string => {
	const d = s?.desktop;
	if (!d || d.mode === 'off') return '';
	// A desktop that must be recorded doesn't open here: the server says why.
	if (!d.serverRecords) return d.mode === 'required' ? '' : desktopNotRecordedHere();
	return desktopRecordedNotice();
};

export const recordingNotice = (s: RecordingSettings | null): string => {
	if (!s || s.mode === 'off') return '';
	if (!s.serverRecords || s.problem) {
		// a session that must be recorded doesn't start here: the server says why
		return s.mode === 'required' ? '' : notRecordedHere();
	}
	return recordedNotice();
};

/** The shortest retention that can be chosen. */
export const minRetention = (minRetentionDays: number): number => Math.max(1, Math.floor(minRetentionDays) || 0);

/** Why the setting can't be saved, '' when it can. */
export const settingsError = (mode: string, retentionDays: string | number, maxRetentionDays: number, minRetentionDays = 0): string => {
	if (!isMode(mode)) return t('Choose a mode.');
	const min = minRetention(minRetentionDays);
	const text = String(retentionDays).trim();
	const days = /^\d+$/.test(text) ? Number(text) : NaN;
	if (!Number.isInteger(days) || days < min || days > maxRetentionDays) return t('Keep recordings for {min} to {max} days.', { min, max: maxRetentionDays });
	return '';
};

/**
 * What a change does that is asked about first: turning recording of terminals or desktops off, keeping recordings for
 * less time. `desktopMode`: undefined when the server doesn't record desktops.
 */
export const settingsChange = (
	from: Pick<RecordingSettings, 'mode' | 'retentionDays'> & { desktop?: Pick<DesktopRecordingSettings, 'mode'> | null },
	mode: RecordingSettingsMode,
	retentionDays: number,
	desktopMode?: RecordingSettingsMode,
) => ({
	turnsOff: from.mode !== 'off' && mode === 'off',
	desktopTurnsOff: !!from.desktop && desktopMode !== undefined && from.desktop.mode !== 'off' && desktopMode === 'off',
	shortens: retentionDays < from.retentionDays,
});

/** Why a mode for desktops can't be chosen now, '' when it can: on or required while the server can't record them. */
export const desktopModeError = (d: DesktopRecordingSettings | null, mode: RecordingSettingsMode): string =>
	(d && mode !== 'off' && mode !== d.mode && !d.canTurnOn ? d.unavailableMessage : '');

/** The lines of the confirmation to ask for; none when the change needs none. */
export const settingsConfirmation = (change: { turnsOff: boolean; desktopTurnsOff?: boolean; shortens: boolean }, retentionDays: number): string[] => {
	const lines: string[] = [];
	if (change.turnsOff) lines.push(t('New terminal sessions won’t be recorded. Turning recording off is written to the audit log.'));
	if (change.desktopTurnsOff) lines.push(t('New remote desktops won’t be recorded. Turning recording off is written to the audit log.'));
	if (change.shortens) lines.push(tn('Recordings older than {n} day will be deleted, but not before 7 days have passed.', 'Recordings older than {n} days will be deleted, but not before 7 days have passed.', retentionDays));
	return lines;
};

/** The server asks for the change to be confirmed (409). */
export const CONFIRMATION_REQUIRED = 'confirmation_required';
/** Desktops can't be recorded now (409); nothing was changed. */
export const DESKTOP_RECORDING_UNAVAILABLE = 'desktop_recording_unavailable';

// ---- recordings ----

export const RECORDING_STATES = ['recording', 'complete', 'truncated', 'failed', 'interrupted'] as const;
export type RecordingState = typeof RECORDING_STATES[number];
const isState = (v: unknown): v is RecordingState => (RECORDING_STATES as readonly unknown[]).includes(v);

export const RECORDING_STATE_TEXT: Record<RecordingState, { label: string; line: string }> = {
	recording: labelled(() => t('Recording'), () => t('The session is still open.')),
	complete: labelled(() => t('Complete'), () => t('Recorded to the end of the session.')),
	truncated: labelled(() => t('Cut short'), () => t('Recording stopped at the size limit; the rest of the session wasn’t recorded.')),
	failed: labelled(() => t('Failed'), () => t('Recording failed partway; the rest of the session wasn’t recorded.')),
	interrupted: labelled(() => t('Interrupted'), () => t('The server stopped without closing the recording; the last seconds may be missing.')),
};

/** How a recording ended, in a sentence: its state, or why it failed when the server says. */
export const recordingEndLine = (r: { state: RecordingState; endReason: string }): string => (r.state === 'failed' && r.endReason === 'recording_behind'
	? t('Recording failed partway: it couldn’t keep up with the desktop, or storing it took too long. The rest of the session wasn’t recorded.')
	: RECORDING_STATE_TEXT[r.state].line);

export interface Recording {
	id: string;
	sessionId: string;
	clientId: string;
	clientName: string;
	/** The Procy user. */
	username: string;
	/** The account on the device. */
	login: string;
	kind: string;
	host: string;
	port: number | null;
	cols: number;
	rows: number;
	startedAt: string | null;
	endedAt: string | null;
	/** '' for a state this UI doesn't know. */
	state: RecordingState | '';
	endReason: string;
	required: boolean;
	outputBytes: number;
	storedBytes: number;
	chunks: number;
	durationMs: number;
	/** Whether the recording's seal checks out (GET /recordings/{id}); '' in lists, while the vault is locked, and from older servers. */
	integrity: RecordingIntegrity | '';
	/** Of a desktop: its screen at the start in pixels (0 for a terminal). */
	width: number;
	height: number;
	/** Of a desktop: how often its screen was recorded at most (0 for a terminal). */
	picturesPerSecond: number;
	/** Of a desktop: the parts it is stored in, and how many the server found missing. */
	parts: number;
	missingParts: number;
}

/** A remote desktop's recording, replayed with /pictures; everything else is a terminal's, replayed with /events. */
export const isDesktopRecording = (r: Pick<Recording, 'kind'>): boolean => r.kind === 'desktop';
export const recordingKindLabel = (r: Pick<Recording, 'kind'>): string => (isDesktopRecording(r) ? t('Remote desktop') : t('Terminal'));

/** The size of a recording in a list: what is stored, and in the title what it was before. */
export const recordingSize = (r: Pick<Recording, 'kind' | 'outputBytes' | 'storedBytes'>, format: (n: number) => string): { text: string; title: string } => ({
	text: format(r.storedBytes),
	title: isDesktopRecording(r)
		? t('{size} of pictures, {stored} stored', { size: format(r.outputBytes), stored: format(r.storedBytes) })
		: t('{size} of output, {stored} stored', { size: format(r.outputBytes), stored: format(r.storedBytes) }),
});

/** Parts of a desktop recording missing from storage: '' when none. */
export const missingPartsText = (r: Pick<Recording, 'missingParts' | 'parts'>): string => {
	if (!r.missingParts) return '';
	const n = r.missingParts;
	return r.parts
		? tn('{n} part is missing from storage (of {parts}): replay skips it.', '{n} parts are missing from storage (of {parts}): replay skips them.', n, { parts: r.parts })
		: tn('{n} part is missing from storage: replay skips it.', '{n} parts are missing from storage: replay skips them.', n);
};

export const RECORDING_INTEGRITY = ['verified', 'changed', 'unsealed'] as const;
export type RecordingIntegrity = typeof RECORDING_INTEGRITY[number];

export const integrityLimit = (): string => t('The seal shows changes made through the database. It can’t stop somebody who controls the server.');

/** What the replay page says about the seal; null when the server says nothing. */
export const integrityText = (r: Pick<Recording, 'integrity' | 'state'>): { label: string; line: string; bad: boolean } | null => {
	if (r.integrity === 'verified') return { label: t('Sealed'), line: t('The seal checks out: this is the recording as it was made.'), bad: false };
	if (r.integrity === 'changed') return { label: t('Incomplete or changed'), line: t('Incomplete or changed: this recording doesn’t match what was recorded.'), bad: true };
	if (r.integrity === 'unsealed') {
		const line = r.state === 'recording'
			? t('Not sealed: the session is still being recorded.')
			: r.state === 'interrupted' ? t('Not sealed: the server stopped before the end of the session.') : t('Not sealed: the recording was never closed.');
		return { label: t('Not sealed'), line, bad: false };
	}
	return null;
};

export const parseRecording = (raw: unknown): Recording | null => {
	const o = obj(raw);
	if (!o || !str(o.id)) return null;
	return {
		id: str(o.id),
		sessionId: str(o.session_id),
		clientId: str(o.client_id),
		clientName: str(o.client_name),
		username: str(o.username),
		login: str(o.login),
		kind: str(o.kind),
		host: str(o.host),
		port: typeof o.port === 'number' && o.port > 0 ? o.port : null,
		cols: positiveInt(o.cols, 80),
		rows: positiveInt(o.rows, 24),
		startedAt: strOrNull(o.started_at),
		endedAt: strOrNull(o.ended_at),
		state: isState(o.state) ? o.state : '',
		endReason: str(o.end_reason),
		required: o.required === true,
		outputBytes: count(o.output_bytes),
		storedBytes: count(o.stored_bytes),
		chunks: count(o.chunks),
		durationMs: count(o.duration_ms),
		integrity: (RECORDING_INTEGRITY as readonly unknown[]).includes(o.integrity) ? o.integrity as RecordingIntegrity : '',
		width: positiveInt(o.width, 0),
		height: positiveInt(o.height, 0),
		picturesPerSecond: typeof o.pictures_per_second === 'number' && o.pictures_per_second > 0 && o.pictures_per_second <= 10 ? o.pictures_per_second : 0,
		parts: count(o.parts),
		missingParts: count(o.missing_parts),
	};
};

export interface RecordingPage { rows: Recording[]; count: number }

export const parseRecordingPage = (raw: unknown): RecordingPage => {
	const o = obj(raw);
	const list = Array.isArray(o?.data) ? o.data : Array.isArray(raw) ? raw : [];
	const rows = list.map(parseRecording).filter((r): r is Recording => r !== null);
	const meta = obj(o?.meta);
	return { rows, count: typeof meta?.count === 'number' ? meta.count : rows.length };
};

// ---- events ----

/** Output (raw bytes, a character may be split between events) or a size change, `t` ms after the start. */
export type RecordingEvent = { t: number; o: Uint8Array } | { t: number; cols: number; rows: number };

export interface EventsPage {
	events: RecordingEvent[];
	/** Where the next request starts. */
	next: number | null;
	done: boolean;
}

const fromBase64 = (s: string): Uint8Array | null => {
	try {
		const bin = atob(s);
		const out = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	}
	catch {
		return null;
	}
};

export const parseEventsPage = (raw: unknown): EventsPage => {
	const o = obj(unwrap(raw));
	const events: RecordingEvent[] = [];
	for (const e of Array.isArray(o?.events) ? o.events : []) {
		const ev = obj(e);
		if (!ev || typeof ev.t !== 'number' || !Number.isFinite(ev.t)) continue;
		const t = Math.max(0, ev.t);
		if (typeof ev.o === 'string') {
			const bytes = fromBase64(ev.o);
			if (bytes) events.push({ t, o: bytes });
		}
		else if (typeof ev.cols === 'number' && typeof ev.rows === 'number') {
			events.push({ t, cols: ev.cols, rows: ev.rows });
		}
	}
	const next = typeof o?.next === 'number' && Number.isFinite(o.next) ? o.next : null;
	// Without a place to go on from, there is nothing more to ask for.
	return { events, next, done: o?.done === true || next === null };
};

/** GET /recordings/{id}/index: the chunks and when each starts; null when the server has no index (older server). */
export const parseRecordingIndex = (raw: unknown): { seq: number; t: number }[] | null => {
	const o = obj(unwrap(raw));
	if (!o || !Array.isArray(o.chunks)) return null;
	const chunks: { seq: number; t: number }[] = [];
	for (const c of o.chunks) {
		const e = obj(c);
		if (e && typeof e.seq === 'number' && Number.isFinite(e.seq) && typeof e.t === 'number' && Number.isFinite(e.t)) chunks.push({ seq: e.seq, t: Math.max(0, e.t) });
	}
	return chunks;
};

// ---- open sessions that aren't recorded (administrators) ----

export interface UnrecordedSession {
	sessionId: string;
	/** ssh, or rdp for a remote desktop (listed with kind=all). */
	kind: 'ssh' | 'rdp';
	clientId: string;
	clientName: string;
	username: string;
	startedAt: string | null;
}
export interface Unrecorded {
	count: number;
	/** Of the count, with kind=all (a server that lists desktops too); undefined otherwise. */
	terminals?: number;
	desktops?: number;
	sessions: UnrecordedSession[];
	/** The count covers this server of a cluster only. */
	thisServerOnly: boolean;
}

export const parseUnrecorded = (raw: unknown): Unrecorded => {
	const o = obj(unwrap(raw));
	const sessions = (Array.isArray(o?.sessions) ? o.sessions : []).map(obj).filter((e): e is Obj => !!e).map(e => ({
		sessionId: str(e.session_id),
		kind: e.kind === 'rdp' ? 'rdp' as const : 'ssh' as const,
		clientId: str(e.client_id),
		clientName: str(e.client_name),
		username: str(e.username),
		startedAt: strOrNull(e.started_at),
	}));
	const n = (v: unknown) => (typeof v === 'number' && v >= 0 ? Math.floor(v) : undefined);
	return {
		count: n(o?.count) ?? sessions.length,
		terminals: n(o?.terminals),
		desktops: n(o?.desktops),
		sessions,
		thisServerOnly: o?.this_server_only === true,
	};
};

export const unrecordedText = (u: Pick<Unrecorded, 'count' | 'thisServerOnly' | 'terminals' | 'desktops'>): string => {
	const n = u.count;
	const here = u.thisServerOnly;
	if (u.desktops) {
		const terminals = u.terminals ?? 0;
		const desktops = tn('{n} remote desktop', '{n} remote desktops', u.desktops);
		if (terminals) {
			const params = { terminals: tn('{n} terminal session', '{n} terminal sessions', terminals), desktops };
			return here
				? t('{terminals} and {desktops} that aren’t recorded are open on this server; other servers may have more. Ending them ends them on every server.', params)
				: t('{terminals} and {desktops} that aren’t recorded are open.', params);
		}
		return here
			? tn('{desktops} that isn’t recorded is open on this server; other servers may have more. Ending them ends them on every server.', '{desktops} that aren’t recorded are open on this server; other servers may have more. Ending them ends them on every server.', n, { desktops })
			: tn('{desktops} that isn’t recorded is open.', '{desktops} that aren’t recorded are open.', n, { desktops });
	}
	return here
		? tn('{n} terminal session that isn’t recorded is open on this server; other servers may have more. Ending them ends them on every server.', '{n} terminal sessions that aren’t recorded are open on this server; other servers may have more. Ending them ends them on every server.', n)
		: tn('{n} terminal session that isn’t recorded is open.', '{n} terminal sessions that aren’t recorded are open.', n);
};

export const parseEnded = (raw: unknown): number => {
	const o = obj(unwrap(raw));
	return typeof o?.ended === 'number' && o.ended >= 0 ? Math.floor(o.ended) : 0;
};

// ---- filters (URL query and API parameters) ----

export interface RecordingFilters {
	clientId: string;
	username: string;
	/** Days as yyyy-mm-dd, in the browser's time zone; '' for none. */
	since: string;
	until: string;
	page: number;
	/** The approval of a recorded terminal the sessions ran under ('' for any): `approval` in the address. */
	accessRequestId: string;
	/** Terminals or remote desktops only ('' for both): `kind` in the address; only on servers that record desktops. */
	kind: RecordingKindFilter;
}

export const RECORDING_KIND_FILTERS = ['', 'ssh', 'desktop'] as const;
export type RecordingKindFilter = typeof RECORDING_KIND_FILTERS[number];
export const RECORDING_KIND_FILTER_TEXT: Record<RecordingKindFilter, string> = {
	get ''() {
		return t('All');
	},
	get 'ssh'() {
		return t('Terminals');
	},
	get 'desktop'() {
		return t('Remote desktops');
	},
};

export const emptyRecordingFilters = (): RecordingFilters => ({ clientId: '', username: '', since: '', until: '', page: 0, accessRequestId: '', kind: '' });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (v: unknown): string => {
	const s = Array.isArray(v) ? v[0] : v;
	return typeof s === 'string' && DAY.test(s) ? s : '';
};
const one = (v: unknown): string => {
	const s = Array.isArray(v) ? v[0] : v;
	return typeof s === 'string' ? s : '';
};

export const parseRecordingQuery = (q: Record<string, unknown>): RecordingFilters => {
	const page = Number(one(q.page));
	return {
		clientId: one(q.device),
		username: one(q.user),
		since: day(q.since),
		until: day(q.until),
		page: Number.isInteger(page) && page > 0 ? page : 0,
		accessRequestId: one(q.approval),
		kind: one(q.kind) === 'ssh' || one(q.kind) === 'desktop' ? one(q.kind) as RecordingKindFilter : '',
	};
};

export const recordingQuery = (f: RecordingFilters): Record<string, string> => {
	const q: Record<string, string> = {};
	if (f.clientId) q.device = f.clientId;
	if (f.username) q.user = f.username;
	if (f.since) q.since = f.since;
	if (f.until) q.until = f.until;
	if (f.page) q.page = String(f.page);
	if (f.accessRequestId) q.approval = f.accessRequestId;
	if (f.kind) q.kind = f.kind;
	return q;
};

export const hasRecordingFilters = (f: RecordingFilters): boolean => !!(f.clientId || f.username || f.since || f.until || f.accessRequestId || f.kind);

/** The recordings page of the sessions of an approval of a recorded terminal. */
export const approvalRecordingsPath = (accessRequestId: string): string =>
	`/recordings?${new URLSearchParams({ approval: accessRequestId })}`;

/** The start of a local day; `next` for the start of the day after. */
const startOfDay = (d: string, next = false): string => {
	const [y, m, dd] = d.split('-').map(Number) as [number, number, number];
	return new Date(y, m - 1, dd + (next ? 1 : 0)).toISOString();
};

/** `desktops`: the server records remote desktops, so it is asked for both kinds (else it gives terminals only). */
export const recordingParams = (f: RecordingFilters, limit: number, desktops = false): Record<string, string> => {
	const p: Record<string, string> = { limit: String(limit), offset: String(f.page * limit) };
	if (desktops) p.kind = f.kind || 'all';
	if (f.clientId) p.client_id = f.clientId;
	if (f.username) p.username = f.username;
	if (f.since) p.since = startOfDay(f.since);
	// Up to the end of that day.
	if (f.until) p.until = startOfDay(f.until, true);
	if (f.accessRequestId) p.access_request_id = f.accessRequestId;
	return p;
};

// ---- display ----

/** 0:05, 12:34, 1:02:03. */
export const formatRecordingDuration = (ms: number): string => {
	const total = Math.floor(Math.max(0, ms) / 1000);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = String(total % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

/** The UTC offset of a moment in the browser's time zone: UTC+01:00, UTC−05:30, UTC. */
export const utcOffset = (d: Date): string => {
	const minutes = -d.getTimezoneOffset();
	if (!minutes) return 'UTC';
	const a = Math.abs(minutes);
	return `UTC${minutes > 0 ? '+' : '−'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
};

/** A moment in the browser's time zone, with its offset from UTC; '' for none. */
export const formatWhen = (iso: string | null | undefined, options: { seconds?: boolean } = {}): string => {
	if (!iso) return '';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	const text = d.toLocaleString(intlLocale(), {
		year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', ...(options.seconds ? { second: '2-digit' } : {}),
	});
	return `${text} ${utcOffset(d)}`;
};

/** Who: the Procy user, and the account on the device. */
export const recordingWho = (r: Recording): string => (r.login && r.username ? t('{user} as {login}', { user: r.username, login: r.login }) : r.username || r.login);

/** What the session bar shows: the session is recorded, or recording stopped partway; null when it isn't recorded. */
export type SessionRecording = '' | 'on' | 'required' | 'stopped';
export const recordingStopped = (): string => t('Recording stopped. The rest of this session isn’t recorded.');
/** What the bar says about the recording, given how the session stands: once it ended because its recording failed, not "Recorded". */
export const shownRecording = (r: SessionRecording, state: { kind: string; reason?: string }): SessionRecording =>
	(r && state.kind === 'ended' && state.reason === 'recording_failed' ? 'stopped' : r);

export const recordingBadge = (r: SessionRecording, desktop = false): { label: string; title: string; on: boolean } | null => {
	if (r === 'stopped') return { label: t('Not recorded'), title: recordingStopped(), on: false };
	if (!r) return null;
	const required = r === 'required';
	const title = desktop
		? required
			? t('This remote desktop is recorded, as this organization requires: pictures of the screen and where the pointer is. Keys as typed, the clipboard and sound aren’t recorded.')
			: t('This remote desktop is recorded: pictures of the screen and where the pointer is. Keys as typed, the clipboard and sound aren’t recorded.')
		: required
			? t('This session is recorded, as this organization requires. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is.')
			: t('This session is recorded. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is.');
	return { label: t('Recorded'), title, on: true };
};

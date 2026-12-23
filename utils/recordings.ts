/**
 * Recordings of terminal sessions in the browser: the organization's setting (GET/PUT /recordings/settings), the list
 * (GET /recordings), one recording, its index and its events (GET /recordings/{id}/index, /events), and the open
 * terminal sessions that aren't recorded (GET /recordings/unrecorded). A recording holds what appeared on the screen
 * and its size changes: keystrokes aren't recorded as such, but typed text the shell echoes is on the screen.
 * Parsers are tolerant: missing or mistyped fields (an older server) become defaults rather than errors. Pure
 * functions with no Vue or Nuxt imports, tested in tests/recordings.test.ts.
 */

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

// ---- the organization's setting ----

export const RECORDING_MODES = ['off', 'on', 'required'] as const;
export type RecordingSettingsMode = typeof RECORDING_MODES[number];
const isMode = (v: unknown): v is RecordingSettingsMode => (RECORDING_MODES as readonly unknown[]).includes(v);

export const RECORDING_MODE_TEXT: Record<RecordingSettingsMode, { label: string; line: string }> = {
	off: { label: 'Off', line: 'Terminal sessions aren’t recorded.' },
	on: { label: 'Record when possible', line: 'If recording can’t start or fails, the session goes on unrecorded, and the person is told.' },
	required: { label: 'Required', line: 'A session that can’t be recorded doesn’t start, and one whose recording fails ends.' },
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
}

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
	};
};

/** Why recording can't work now, '' when it can (or the server doesn't say). */
export const vaultWarning = (s: RecordingSettings | null): string => {
	if (s?.vault === 'locked') return 'Recordings can’t be made or replayed while the vault is locked. With Required, terminals don’t start. Unlock the vault.';
	if (s?.vault === 'not_set_up') return 'Set up the vault first: recordings are encrypted with its key. Until then nothing is recorded, and with Required terminals don’t start.';
	return '';
};

export const SERVER_DOESNT_RECORD = 'This server doesn’t record terminal sessions; with Required, terminals are refused here.';

/** Why this server records nothing now, '' when it records. */
export const serverWarning = (s: RecordingSettings | null): string => {
	if (!s) return '';
	if (s.problem) {
		const terminals = s.modeUnknown
			? 'This organization’s setting can’t be read either, so its terminal sessions are refused.'
			: s.mode === 'required'
				? 'This organization requires recording, so its terminal sessions are refused.'
				: s.mode === 'on'
					? 'Terminal sessions go on unrecorded.'
					: '';
		return `Recordings are unavailable on this server: ${s.problem}. ${terminals}`.trim();
	}
	if (!s.serverRecords) return SERVER_DOESNT_RECORD;
	if (s.modeCopyProblem) {
		return `Recording works, but ${s.modeCopyProblem}. Until it can, a lost recordings database would be judged by an older copy of this setting.`;
	}
	return '';
};

/** What a recording holds: the screen, not commands. */
export const RECORDED_SCREEN = 'A recording shows what appeared on the screen, not commands. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is. A program can hide its output or turn off echo.';
/** What isn't recorded, also when recording is required. */
export const NOT_RECORDED = 'Not recorded, also under Required: commands, scripts, library runs and schedules, the files panel, drives, remote desktop (RDP and VNC), procy connect, tunnels, and the add-my-key script.';
/** About end-to-end tunnels. */
export const RELAYED_ENCRYPTED = 'Procy servers relay this traffic encrypted and don’t see its contents.';

/** What the terminal says before connecting, '' when the organization doesn't record. */
export const RECORDED_NOTICE = 'This session will be recorded. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is.';
/** What the terminal says before connecting where the organization records and this server doesn't, or can't now. */
export const NOT_RECORDED_HERE = 'This server doesn’t record terminal sessions now, so this session won’t be recorded.';
export const recordingNotice = (s: RecordingSettings | null): string => {
	if (!s || s.mode === 'off') return '';
	if (!s.serverRecords || s.problem) {
		// a session that must be recorded doesn't start here: the server says why
		return s.mode === 'required' ? '' : NOT_RECORDED_HERE;
	}
	return RECORDED_NOTICE;
};

/** The shortest retention that can be chosen. */
export const minRetention = (minRetentionDays: number): number => Math.max(1, Math.floor(minRetentionDays) || 0);

/** Why the setting can't be saved, '' when it can. */
export const settingsError = (mode: string, retentionDays: string | number, maxRetentionDays: number, minRetentionDays = 0): string => {
	if (!isMode(mode)) return 'Choose a mode.';
	const min = minRetention(minRetentionDays);
	const text = String(retentionDays).trim();
	const days = /^\d+$/.test(text) ? Number(text) : NaN;
	if (!Number.isInteger(days) || days < min || days > maxRetentionDays) return `Keep recordings for ${min} to ${maxRetentionDays} days.`;
	return '';
};

/** What a change does that is asked about first: turning recording off, keeping recordings for less time. */
export const settingsChange = (from: Pick<RecordingSettings, 'mode' | 'retentionDays'>, mode: RecordingSettingsMode, retentionDays: number) => ({
	turnsOff: from.mode !== 'off' && mode === 'off',
	shortens: retentionDays < from.retentionDays,
});

/** The lines of the confirmation to ask for; none when the change needs none. */
export const settingsConfirmation = (change: { turnsOff: boolean; shortens: boolean }, retentionDays: number): string[] => {
	const lines: string[] = [];
	if (change.turnsOff) lines.push('New terminal sessions won’t be recorded. Turning recording off is written to the audit log.');
	if (change.shortens) lines.push(`Recordings older than ${retentionDays} days will be deleted, but not before 7 days have passed.`);
	return lines;
};

/** The server asks for the change to be confirmed (409). */
export const CONFIRMATION_REQUIRED = 'confirmation_required';

// ---- recordings ----

export const RECORDING_STATES = ['recording', 'complete', 'truncated', 'failed', 'interrupted'] as const;
export type RecordingState = typeof RECORDING_STATES[number];
const isState = (v: unknown): v is RecordingState => (RECORDING_STATES as readonly unknown[]).includes(v);

export const RECORDING_STATE_TEXT: Record<RecordingState, { label: string; line: string }> = {
	recording: { label: 'Recording', line: 'The session is still open.' },
	complete: { label: 'Complete', line: 'Recorded to the end of the session.' },
	truncated: { label: 'Cut short', line: 'Recording stopped at the size limit; the rest of the session wasn’t recorded.' },
	failed: { label: 'Failed', line: 'Recording failed partway; the rest of the session wasn’t recorded.' },
	interrupted: { label: 'Interrupted', line: 'The server stopped without closing the recording; the last seconds may be missing.' },
};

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
}

export const RECORDING_INTEGRITY = ['verified', 'changed', 'unsealed'] as const;
export type RecordingIntegrity = typeof RECORDING_INTEGRITY[number];

export const INTEGRITY_LIMIT = 'The seal shows changes made through the database. It can’t stop somebody who controls the server.';

/** What the replay page says about the seal; null when the server says nothing. */
export const integrityText = (r: Pick<Recording, 'integrity' | 'state'>): { label: string; line: string; bad: boolean } | null => {
	if (r.integrity === 'verified') return { label: 'Sealed', line: 'The seal checks out: this is the recording as it was made.', bad: false };
	if (r.integrity === 'changed') return { label: 'Incomplete or changed', line: 'Incomplete or changed: this recording doesn’t match what was recorded.', bad: true };
	if (r.integrity === 'unsealed') {
		const why = r.state === 'recording'
			? 'the session is still being recorded.'
			: r.state === 'interrupted' ? 'the server stopped before the end of the session.' : 'the recording was never closed.';
		return { label: 'Not sealed', line: `Not sealed: ${why}`, bad: false };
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

export interface UnrecordedSession { sessionId: string; clientId: string; clientName: string; username: string; startedAt: string | null }
export interface Unrecorded {
	count: number;
	sessions: UnrecordedSession[];
	/** The count covers this server of a cluster only. */
	thisServerOnly: boolean;
}

export const parseUnrecorded = (raw: unknown): Unrecorded => {
	const o = obj(unwrap(raw));
	const sessions = (Array.isArray(o?.sessions) ? o.sessions : []).map(obj).filter((e): e is Obj => !!e).map(e => ({
		sessionId: str(e.session_id),
		clientId: str(e.client_id),
		clientName: str(e.client_name),
		username: str(e.username),
		startedAt: strOrNull(e.started_at),
	}));
	return {
		count: typeof o?.count === 'number' && o.count >= 0 ? Math.floor(o.count) : sessions.length,
		sessions,
		thisServerOnly: o?.this_server_only === true,
	};
};

export const unrecordedText = (u: Pick<Unrecorded, 'count' | 'thisServerOnly'>): string => {
	const n = u.count;
	const text = `${n} terminal ${n === 1 ? 'session that isn’t recorded is' : 'sessions that aren’t recorded are'} open`;
	return u.thisServerOnly ? `${text} on this server; other servers may have more. Ending them ends them on every server.` : `${text}.`;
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
}

export const emptyRecordingFilters = (): RecordingFilters => ({ clientId: '', username: '', since: '', until: '', page: 0, accessRequestId: '' });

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
	return q;
};

export const hasRecordingFilters = (f: RecordingFilters): boolean => !!(f.clientId || f.username || f.since || f.until || f.accessRequestId);

/** The recordings page of the sessions of an approval of a recorded terminal. */
export const approvalRecordingsPath = (accessRequestId: string): string =>
	`/recordings?${new URLSearchParams({ approval: accessRequestId })}`;

/** The start of a local day; `next` for the start of the day after. */
const startOfDay = (d: string, next = false): string => {
	const [y, m, dd] = d.split('-').map(Number) as [number, number, number];
	return new Date(y, m - 1, dd + (next ? 1 : 0)).toISOString();
};

export const recordingParams = (f: RecordingFilters, limit: number): Record<string, string> => {
	const p: Record<string, string> = { limit: String(limit), offset: String(f.page * limit) };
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
	const text = d.toLocaleString(undefined, {
		year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', ...(options.seconds ? { second: '2-digit' } : {}),
	});
	return `${text} ${utcOffset(d)}`;
};

/** Who: the Procy user, and the account on the device. */
export const recordingWho = (r: Recording): string => (r.login && r.username ? `${r.username} as ${r.login}` : r.username || r.login);

/** What the session bar shows: the session is recorded, or recording stopped partway; null when it isn't recorded. */
export type SessionRecording = '' | 'on' | 'required' | 'stopped';
export const RECORDING_STOPPED = 'Recording stopped. The rest of this session isn’t recorded.';
/** What the bar says about the recording, given how the session stands: once it ended because its recording failed, not "Recorded". */
export const shownRecording = (r: SessionRecording, state: { kind: string; reason?: string }): SessionRecording =>
	(r && state.kind === 'ended' && state.reason === 'recording_failed' ? 'stopped' : r);

export const recordingBadge = (r: SessionRecording): { label: string; title: string; on: boolean } | null => {
	if (r === 'stopped') return { label: 'Not recorded', title: RECORDING_STOPPED, on: false };
	if (!r) return null;
	return {
		label: 'Recorded',
		title: `This session is recorded${r === 'required' ? ', as this organization requires' : ''}. Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is.`,
		on: true,
	};
};

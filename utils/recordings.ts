/**
 * Recordings of terminal sessions in the browser: the organization's setting (GET/PUT /recordings/settings), the list
 * (GET /recordings), one recording and its events (GET /recordings/{id}/events). Only the output and size changes of a
 * terminal are recorded, never what is typed. Parsers are tolerant: missing or mistyped fields become defaults rather
 * than errors. Pure functions with no Vue or Nuxt imports, tested in tests/recordings.test.ts.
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

export interface RecordingSettings {
	mode: RecordingSettingsMode;
	retentionDays: number;
	maxRetentionDays: number;
	maxSessionBytes: number;
	maxOrganizationBytes: number;
	usedBytes: number;
	updatedAt: string | null;
	updatedBy: string;
}

export const parseRecordingSettings = (raw: unknown): RecordingSettings | null => {
	const o = obj(unwrap(raw));
	if (!o) return null;
	const maxRetentionDays = positiveInt(o.max_retention_days, 3650);
	return {
		mode: isMode(o.mode) ? o.mode : 'off',
		retentionDays: positiveInt(o.retention_days, Math.min(90, maxRetentionDays)),
		maxRetentionDays,
		maxSessionBytes: count(o.max_session_bytes),
		maxOrganizationBytes: count(o.max_organization_bytes),
		usedBytes: count(o.used_bytes),
		updatedAt: strOrNull(o.updated_at),
		updatedBy: str(o.updated_by),
	};
};

/** What the terminal says before connecting, '' when the organization doesn't record. */
export const RECORDED_NOTICE = 'This session will be recorded. Its output (what appears on screen) is stored; what you type is not.';
export const recordingNotice = (s: RecordingSettings | null): string => (s && s.mode !== 'off' ? RECORDED_NOTICE : '');

/** Why the setting can't be saved, '' when it can. */
export const settingsError = (mode: string, retentionDays: string | number, maxRetentionDays: number): string => {
	if (!isMode(mode)) return 'Choose a mode.';
	const text = String(retentionDays).trim();
	const days = /^\d+$/.test(text) ? Number(text) : NaN;
	if (!Number.isInteger(days) || days < 1 || days > maxRetentionDays) return `Keep recordings for 1 to ${maxRetentionDays} days.`;
	return '';
};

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
}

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

// ---- filters (URL query and API parameters) ----

export interface RecordingFilters {
	clientId: string;
	username: string;
	/** Days as yyyy-mm-dd, in the browser's time zone; '' for none. */
	since: string;
	until: string;
	page: number;
}

export const emptyRecordingFilters = (): RecordingFilters => ({ clientId: '', username: '', since: '', until: '', page: 0 });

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
	};
};

export const recordingQuery = (f: RecordingFilters): Record<string, string> => {
	const q: Record<string, string> = {};
	if (f.clientId) q.device = f.clientId;
	if (f.username) q.user = f.username;
	if (f.since) q.since = f.since;
	if (f.until) q.until = f.until;
	if (f.page) q.page = String(f.page);
	return q;
};

export const hasRecordingFilters = (f: RecordingFilters): boolean => !!(f.clientId || f.username || f.since || f.until);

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

/** Who: the Procy user, and the account on the device. */
export const recordingWho = (r: Recording): string => (r.login && r.username ? `${r.username} as ${r.login}` : r.username || r.login);

/** What the session bar shows: the session is recorded, or recording stopped partway; null when it isn't recorded. */
export type SessionRecording = '' | 'on' | 'required' | 'stopped';
export const RECORDING_STOPPED = 'Recording stopped. The rest of this session isn’t recorded.';
export const recordingBadge = (r: SessionRecording): { label: string; title: string; on: boolean } | null => {
	if (r === 'stopped') return { label: 'Not recorded', title: RECORDING_STOPPED, on: false };
	if (!r) return null;
	return {
		label: 'Recorded',
		title: `This session’s output (what appears on screen) is recorded${r === 'required' ? ', as this organization requires' : ''}. What you type isn’t.`,
		on: true,
	};
};

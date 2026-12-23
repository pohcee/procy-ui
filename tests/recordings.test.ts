import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	emptyRecordingFilters, formatRecordingDuration, parseEventsPage, parseRecording, parseRecordingPage, parseRecordingQuery,
	parseRecordingSettings, recordingBadge, recordingNotice, recordingParams, recordingQuery, settingsError,
} from '../utils/recordings.ts';

const settings = (over: Record<string, unknown> = {}) => ({
	data: {
		mode: 'on', retention_days: 90, max_retention_days: 3650, max_session_bytes: 50_000_000, max_organization_bytes: 1_000_000_000,
		used_bytes: 1234, updated_at: '2026-12-23T10:00:00Z', updated_by: 'admin', ...over,
	},
});

describe('parseRecordingSettings', () => {
	it('reads the contract', () => {
		const s = parseRecordingSettings(settings())!;
		assert.equal(s.mode, 'on');
		assert.equal(s.retentionDays, 90);
		assert.equal(s.maxRetentionDays, 3650);
		assert.equal(s.usedBytes, 1234);
		assert.equal(s.maxOrganizationBytes, 1_000_000_000);
		assert.equal(s.updatedBy, 'admin');
	});

	it('reads an unknown mode as off', () => {
		assert.equal(parseRecordingSettings(settings({ mode: 'always' }))!.mode, 'off');
		assert.equal(parseRecordingSettings(null), null);
	});
});

describe('recordingNotice', () => {
	it('warns before a session only when the organization records', () => {
		assert.match(recordingNotice(parseRecordingSettings(settings({ mode: 'on' }))), /will be recorded/);
		assert.match(recordingNotice(parseRecordingSettings(settings({ mode: 'required' }))), /what you type is not/);
		assert.equal(recordingNotice(parseRecordingSettings(settings({ mode: 'off' }))), '');
		assert.equal(recordingNotice(null), '');
	});
});

describe('settingsError', () => {
	it('allows whole days from 1 to the server’s maximum', () => {
		assert.equal(settingsError('on', '90', 3650), '');
		assert.equal(settingsError('off', 1, 30), '');
		assert.equal(settingsError('on', 30, 30), '');
		assert.match(settingsError('on', '0', 30), /1 to 30/);
		assert.match(settingsError('on', 31, 30), /1 to 30/);
		assert.match(settingsError('on', '2.5', 30), /1 to 30/);
		assert.match(settingsError('on', '', 30), /1 to 30/);
		assert.match(settingsError('on', 'ten', 30), /1 to 30/);
		assert.match(settingsError('sometimes', 10, 30), /mode/i);
	});
});

const rec = (over: Record<string, unknown> = {}) => ({
	id: 'r1', session_id: 's1', client_id: 'c1', client_name: 'web-1', username: 'alice', login: 'ubuntu', kind: 'ssh',
	host: '127.0.0.1', port: 22, cols: 120, rows: 40, started_at: '2026-12-23T10:00:00Z', ended_at: null, state: 'recording',
	end_reason: '', required: true, output_bytes: 2048, stored_bytes: 512, chunks: 1, duration_ms: 61_000, ...over,
});

describe('parseRecording', () => {
	it('reads the contract', () => {
		const r = parseRecording(rec())!;
		assert.equal(r.clientName, 'web-1');
		assert.equal(r.login, 'ubuntu');
		assert.equal(r.cols, 120);
		assert.equal(r.endedAt, null);
		assert.equal(r.state, 'recording');
		assert.equal(r.required, true);
		assert.equal(r.storedBytes, 512);
		assert.equal(r.durationMs, 61_000);
	});

	it('tolerates what it doesn’t know', () => {
		const r = parseRecording(rec({ state: 'odd', cols: 'x', rows: -1 }))!;
		assert.equal(r.state, '');
		assert.equal(r.cols, 80);
		assert.equal(r.rows, 24);
		assert.equal(parseRecording({ client_id: 'c' }), null);
		assert.equal(parseRecording('x'), null);
	});

	it('reads a page with its count', () => {
		const p = parseRecordingPage({ data: [rec(), rec({ id: 'r2' }), 'junk'], meta: { count: 7 } });
		assert.deepEqual(p.rows.map(r => r.id), ['r1', 'r2']);
		assert.equal(p.count, 7);
	});
});

describe('parseEventsPage', () => {
	it('decodes output and size changes', () => {
		const p = parseEventsPage({ data: { events: [{ t: 0, o: Buffer.from('hé').toString('base64') }, { t: 5, cols: 100, rows: 30 }, { t: 'x' }], next: 3, done: false } });
		assert.equal(p.events.length, 2);
		const first = p.events[0]!;
		assert.ok('o' in first);
		assert.equal(new TextDecoder().decode(first.o), 'hé');
		assert.deepEqual(p.events[1], { t: 5, cols: 100, rows: 30 });
		assert.equal(p.next, 3);
		assert.equal(p.done, false);
	});

	it('ends when the server says so, or gives nothing to go on', () => {
		assert.equal(parseEventsPage({ data: { events: [], next: null, done: true } }).done, true);
		assert.equal(parseEventsPage({ data: { events: [], next: null, done: false } }).done, true);
		assert.equal(parseEventsPage({ data: { events: [{ t: 0, o: '!!!' }], next: 2, done: false } }).events.length, 0);
	});
});

describe('filters', () => {
	it('round-trips through the address', () => {
		const f = { ...emptyRecordingFilters(), clientId: 'c1', username: 'alice', since: '2026-12-01', until: '2026-12-23', page: 2 };
		assert.deepEqual(parseRecordingQuery(recordingQuery(f)), f);
		assert.deepEqual(recordingQuery(emptyRecordingFilters()), {});
	});

	it('asks the API for whole days', () => {
		const p = recordingParams({ ...emptyRecordingFilters(), clientId: 'c1', since: '2026-12-01', until: '2026-12-02', page: 1 }, 50);
		assert.equal(p.client_id, 'c1');
		assert.equal(p.limit, '50');
		assert.equal(p.offset, '50');
		assert.equal(new Date(p.since!).getTime(), new Date(2026, 11, 1).getTime());
		assert.equal(new Date(p.until!).getTime(), new Date(2026, 11, 3).getTime());
		assert.ok(!('username' in p));
	});

	it('ignores dates that aren’t', () => {
		assert.equal(parseRecordingQuery({ since: 'yesterday' }).since, '');
	});
});

describe('formatRecordingDuration', () => {
	it('reads like a clock', () => {
		assert.equal(formatRecordingDuration(0), '0:00');
		assert.equal(formatRecordingDuration(61_500), '1:01');
		assert.equal(formatRecordingDuration(3_723_000), '1:02:03');
	});
});

describe('recordingBadge', () => {
	it('shows a recorded session while it is recorded, and when recording stopped', () => {
		assert.equal(recordingBadge(''), null);
		assert.equal(recordingBadge('on')!.label, 'Recorded');
		assert.match(recordingBadge('required')!.title, /requires/);
		assert.match(recordingBadge('on')!.title, /What you type isn’t/);
		assert.deepEqual([recordingBadge('stopped')!.label, recordingBadge('stopped')!.on], ['Not recorded', false]);
	});
});

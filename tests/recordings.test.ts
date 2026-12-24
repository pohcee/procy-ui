import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	DESKTOP_NOT_RECORDED_HERE, DESKTOP_RECORDED_NOTICE, desktopModeError, desktopRecordedText, desktopRecordingNotice, desktopsNotRecordedWarning,
	isDesktopRecording, missingPartsText, notRecorded, recordingEndLine, NOT_RECORDED_WITH_DESKTOPS, recordingKindLabel, recordingSize,
	emptyRecordingFilters, formatRecordingDuration, formatWhen, integrityText, NOT_RECORDED, parseEnded, parseEventsPage, parseRecording,
	parseRecordingIndex, parseRecordingPage, parseRecordingQuery, parseRecordingSettings, parseUnrecorded, RECORDED_SCREEN, recordingBadge, shownRecording,
	hasRecordingFilters, recordingNotice, recordingParams, recordingQuery, SERVER_DOESNT_RECORD, serverWarning, settingsChange, settingsConfirmation, settingsError, unrecordedText, utcOffset, vaultWarning,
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

	it('reads the retention, the vault and whether the server records', () => {
		const s = parseRecordingSettings(settings({
			min_retention_days: 7, effective_retention_days: 90, retention_days: 30, retention_shortened_until: '2026-12-30T10:00:00Z',
			max_session_output_bytes: 100_000_000, vault: 'locked', server_records: false,
		}))!;
		assert.deepEqual(
			[s.minRetentionDays, s.retentionDays, s.effectiveRetentionDays, s.retentionShortenedUntil, s.maxSessionOutputBytes, s.vault, s.serverRecords],
			[7, 30, 90, '2026-12-30T10:00:00Z', 100_000_000, 'locked', false],
		);
		// An older server.
		const old = parseRecordingSettings(settings())!;
		assert.deepEqual([old.minRetentionDays, old.effectiveRetentionDays, old.retentionShortenedUntil, old.vault, old.serverRecords], [0, 90, null, '', true]);
	});

	it('says when the server can’t open its recordings, and what happens to terminals', () => {
		const s = (o: Record<string, unknown>) => parseRecordingSettings(settings({ server_records: false, problem: 'the server can’t open the recordings database', ...o }));
		assert.equal(serverWarning(parseRecordingSettings(settings())), '');
		assert.equal(serverWarning(parseRecordingSettings(settings({ server_records: false }))), SERVER_DOESNT_RECORD);
		const unknown = s({ mode: 'required', mode_unknown: true })!;
		assert.equal(unknown.modeUnknown, true);
		assert.match(serverWarning(unknown), /^Recordings are unavailable on this server: the server can’t open the recordings database\. .*can’t be read either.*refused\.$/);
		assert.match(serverWarning(s({ mode: 'required' })), /requires recording, so its terminal sessions are refused/);
		assert.match(serverWarning(s({ mode: 'on' })), /go on unrecorded\.$/);
		assert.match(serverWarning(s({ mode: 'off' })), /database\.$/);
		assert.equal(parseRecordingSettings(settings())!.problem, '');
		const stale = parseRecordingSettings(settings({ mode_copy_problem: 'the server can’t write the copy of the recording modes' }))!;
		assert.match(serverWarning(stale), /^Recording works, but the server can’t write the copy/);
	});

	it('warns when the vault is locked or not set up', () => {
		assert.match(vaultWarning(parseRecordingSettings(settings({ vault: 'locked' }))), /locked.*Unlock the vault/);
		assert.match(vaultWarning(parseRecordingSettings(settings({ vault: 'not_set_up' }))), /Set up the vault first/);
		assert.equal(vaultWarning(parseRecordingSettings(settings({ vault: 'unlocked' }))), '');
		assert.equal(vaultWarning(parseRecordingSettings(settings())), '');
	});

	it('reads an unknown mode as off', () => {
		assert.equal(parseRecordingSettings(settings({ mode: 'always' }))!.mode, 'off');
		assert.equal(parseRecordingSettings(null), null);
	});
});

describe('recordingNotice', () => {
	it('warns before a session only when the organization records', () => {
		assert.match(recordingNotice(parseRecordingSettings(settings({ mode: 'on' }))), /will be recorded/);
		assert.match(recordingNotice(parseRecordingSettings(settings({ mode: 'required' }))), /including typed text the shell echoes/);
		assert.equal(recordingNotice(parseRecordingSettings(settings({ mode: 'off' }))), '');
		assert.equal(recordingNotice(null), '');
	});

	it('doesn’t say “will be recorded” where the server doesn’t record, or can’t now', () => {
		for (const over of [{ server_records: false }, { server_records: false, problem: 'the server can’t open the recordings database' }]) {
			assert.match(recordingNotice(parseRecordingSettings(settings({ mode: 'on', ...over }))), /won’t be recorded/);
			assert.doesNotMatch(recordingNotice(parseRecordingSettings(settings({ mode: 'on', ...over }))), /will be recorded/);
			// a required one doesn't start: the server says why
			assert.equal(recordingNotice(parseRecordingSettings(settings({ mode: 'required', ...over }))), '');
		}
		assert.equal(recordingNotice(parseRecordingSettings(settings({ mode: 'off', server_records: false }))), '');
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

	it('keeps to the server’s shortest retention', () => {
		assert.match(settingsError('on', 3, 30, 7), /7 to 30/);
		assert.equal(settingsError('on', 7, 30, 7), '');
	});
});

describe('confirming a change', () => {
	it('asks before turning recording off or keeping recordings for less time', () => {
		const from = { mode: 'required' as const, retentionDays: 90 };
		assert.deepEqual(settingsChange(from, 'on', 90), { turnsOff: false, desktopTurnsOff: false, shortens: false });
		assert.deepEqual(settingsConfirmation(settingsChange(from, 'on', 120), 120), []);
		const both = settingsConfirmation(settingsChange(from, 'off', 30), 30);
		assert.equal(both.length, 2);
		assert.match(both[0]!, /won’t be recorded.*audit log/);
		assert.match(both[1]!, /older than 30 days will be deleted, but not before 7 days/);
	});
});

describe('the recording’s seal', () => {
	it('says whether it checks out, and nothing when the server doesn’t say', () => {
		assert.equal(parseRecording(rec({ integrity: 'verified' }))!.integrity, 'verified');
		assert.equal(parseRecording(rec())!.integrity, '');
		assert.equal(integrityText({ integrity: '', state: 'complete' }), null);
		assert.equal(integrityText({ integrity: 'verified', state: 'complete' })!.bad, false);
		const changed = integrityText({ integrity: 'changed', state: 'complete' })!;
		assert.equal(changed.bad, true);
		assert.match(changed.line, /doesn’t match what was recorded/);
		assert.match(integrityText({ integrity: 'unsealed', state: 'interrupted' })!.line, /^Not sealed: the server stopped/);
		assert.match(integrityText({ integrity: 'unsealed', state: 'recording' })!.line, /still being recorded/);
	});
});

describe('index and unrecorded sessions', () => {
	it('reads the index, or null from a server without one', () => {
		assert.deepEqual(parseRecordingIndex({ data: { chunks: [{ seq: 0, t: 0 }, { seq: 1, t: 5000 }, { seq: 'x' }] } }), [{ seq: 0, t: 0 }, { seq: 1, t: 5000 }]);
		assert.equal(parseRecordingIndex({ data: {} }), null);
	});

	it('reads open sessions that aren’t recorded', () => {
		const u = parseUnrecorded({ data: { count: 2, sessions: [{ session_id: 's', client_id: 'c', client_name: 'web', username: 'alice', started_at: '2026-12-23T10:00:00Z' }], this_server_only: true } });
		assert.equal(u.count, 2);
		assert.equal(u.sessions[0]!.clientName, 'web');
		assert.match(unrecordedText(u), /^2 terminal sessions that aren’t recorded are open on this server; other servers may have more/);
		assert.equal(unrecordedText({ count: 1, thisServerOnly: false }), '1 terminal session that isn’t recorded is open.');
		assert.equal(parseEnded({ data: { ended: 3 } }), 3);
	});
});

describe('wording', () => {
	it('says a recording is the screen, including echoed typing, and what isn’t recorded', () => {
		assert.match(RECORDED_SCREEN, /Keystrokes aren’t recorded as such, but whatever appears on screen, including typed text the shell echoes, is\./);
		for (const what of ['commands', 'scripts', 'library runs and schedules', 'files panel', 'drives', 'RDP', 'VNC', 'procy connect', 'tunnels', 'add-my-key script']) {
			assert.ok(NOT_RECORDED.includes(what), what);
		}
	});
});

describe('times', () => {
	it('show their offset from UTC', () => {
		assert.match(utcOffset(new Date()), /^UTC([+−]\d\d:\d\d)?$/);
		assert.match(formatWhen('2026-12-23T10:00:00Z'), /2026.*UTC/);
		assert.equal(formatWhen(null), '');
		assert.equal(formatWhen('nonsense'), '');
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
		assert.match(recordingBadge('on')!.title, /including typed text the shell echoes/);
		assert.deepEqual([recordingBadge('stopped')!.label, recordingBadge('stopped')!.on], ['Not recorded', false]);
	});

	it('doesn’t say “Recorded” once a session ended because its recording failed', () => {
		const failed = { kind: 'ended', reason: 'recording_failed' };
		assert.equal(shownRecording('required', failed), 'stopped');
		assert.equal(shownRecording('on', failed), 'stopped');
		assert.equal(shownRecording('', failed), '');
		assert.equal(shownRecording('required', { kind: 'ended', reason: 'exited' }), 'required', 'a recorded session that ended');
		assert.equal(shownRecording('required', { kind: 'ready' }), 'required');
	});
});

describe('remote desktops', () => {
	const desktop = (over: Record<string, unknown> = {}) => ({
		mode: 'off', can_turn_on: true, server_records: true, pictures_per_second: 1, max_session_bytes: 512_000_000,
		max_organization_bytes: 5_000_000_000, used_bytes: 42_000_000, ...over,
	});

	it('are offered only by servers whose settings have them', () => {
		assert.equal(parseRecordingSettings(settings())!.desktop, null);
		const s = parseRecordingSettings(settings({ desktop: desktop({ mode: 'required' }) }))!;
		assert.deepEqual(s.desktop, {
			mode: 'required', canTurnOn: true, unavailable: '', unavailableMessage: '', serverRecords: true, picturesPerSecond: 1,
			maxSessionBytes: 512_000_000, maxOrganizationBytes: 5_000_000_000, usedBytes: 42_000_000,
		});
		assert.equal(notRecorded(s), NOT_RECORDED_WITH_DESKTOPS);
		assert.match(NOT_RECORDED_WITH_DESKTOPS, /VNC.*procy rdp, tunnels/);
		assert.equal(notRecorded(parseRecordingSettings(settings())), NOT_RECORDED);
	});

	it('say why they can’t be turned on, in the server’s words or ours', () => {
		const said = parseRecordingSettings(settings({ desktop: desktop({ can_turn_on: false, unavailable: 'no_store', unavailable_message: 'Set [recordings] desktop_store.' }) }))!.desktop!;
		assert.deepEqual([said.canTurnOn, said.unavailable, said.unavailableMessage], [false, 'no_store', 'Set [recordings] desktop_store.']);
		const ours = parseRecordingSettings(settings({ desktop: desktop({ can_turn_on: false, unavailable: 'nodes_updating' }) }))!.desktop!;
		assert.match(ours.unavailableMessage, /earlier release/);
		const unknown = parseRecordingSettings(settings({ desktop: desktop({ can_turn_on: false, unavailable: 'new_reason' }) }))!.desktop!;
		assert.equal(unknown.unavailable, '');
		assert.match(unknown.unavailableMessage, /can’t be recorded on this server now/);
		// Off, or the mode it has, can always be kept; on or required only when it can be turned on.
		assert.equal(desktopModeError(said, 'off'), '');
		assert.equal(desktopModeError(said, 'on'), 'Set [recordings] desktop_store.');
		assert.equal(desktopModeError({ ...said, mode: 'on' }, 'on'), '');
		assert.equal(desktopModeError(null, 'on'), '');
	});

	it('tell an organization that requires terminals that desktops aren’t recorded', () => {
		const s = (mode: string, d: string) => parseRecordingSettings(settings({ mode, desktop: desktop({ mode: d }) }));
		assert.match(desktopsNotRecordedWarning(s('required', 'off')), /^Terminals must be recorded, but remote desktops .* aren’t recorded/);
		assert.equal(desktopsNotRecordedWarning(s('required', 'on')), '');
		assert.equal(desktopsNotRecordedWarning(s('on', 'off')), '');
		assert.equal(desktopsNotRecordedWarning(parseRecordingSettings(settings({ mode: 'required' }))), '', 'an older server says nothing');
	});

	it('are announced before they open', () => {
		const s = (d: Record<string, unknown>) => parseRecordingSettings(settings({ desktop: desktop(d) }));
		assert.equal(desktopRecordingNotice(s({ mode: 'off' })), '');
		assert.equal(desktopRecordingNotice(s({ mode: 'on' })), DESKTOP_RECORDED_NOTICE);
		assert.equal(desktopRecordingNotice(s({ mode: 'required' })), DESKTOP_RECORDED_NOTICE);
		assert.equal(desktopRecordingNotice(s({ mode: 'on', server_records: false })), DESKTOP_NOT_RECORDED_HERE);
		assert.equal(desktopRecordingNotice(s({ mode: 'required', server_records: false })), '');
		assert.equal(desktopRecordingNotice(parseRecordingSettings(settings({ mode: 'required' }))), '', 'terminals’ setting says nothing of desktops');
		assert.match(DESKTOP_RECORDED_NOTICE, /Keys as typed, the clipboard and sound aren’t recorded/);
		assert.match(desktopRecordedText(2), /twice a second/);
		assert.match(recordingBadge('required', true)!.title, /remote desktop is recorded, as this organization requires.*Keys as typed, the clipboard and sound/);
		assert.match(recordingBadge('on')!.title, /shell echoes/);
	});

	it('ask before desktops are turned off, and only then', () => {
		const from = { mode: 'on' as const, retentionDays: 90, desktop: { mode: 'required' as const } };
		assert.equal(settingsChange(from, 'on', 90).desktopTurnsOff, false, 'left out: unchanged');
		assert.equal(settingsChange(from, 'on', 90, 'on').desktopTurnsOff, false);
		const change = settingsChange(from, 'on', 90, 'off');
		assert.equal(change.desktopTurnsOff, true);
		assert.deepEqual(settingsConfirmation(change, 90), ['New remote desktops won’t be recorded. Turning recording off is written to the audit log.']);
		assert.equal(settingsChange({ mode: 'on', retentionDays: 90 }, 'on', 90, 'off').desktopTurnsOff, false, 'a server without desktops');
	});

	it('are listed with their kind, size and missing parts', () => {
		const r = parseRecording(rec({ kind: 'desktop', cols: 0, rows: 0, width: 1920, height: 1080, pictures_per_second: 1, parts: 12, missing_parts: 2, output_bytes: 9_000_000, stored_bytes: 9_100_000 }))!;
		assert.deepEqual([r.width, r.height, r.picturesPerSecond, r.parts, r.missingParts], [1920, 1080, 1, 12, 2]);
		assert.equal(isDesktopRecording(r), true);
		assert.equal(recordingKindLabel(r), 'Remote desktop');
		assert.equal(recordingKindLabel(parseRecording(rec())!), 'Terminal');
		assert.deepEqual(recordingSize(r, n => `${n}`), { text: '9100000', title: '9000000 of pictures, 9100000 stored' });
		assert.equal(missingPartsText(r), '2 parts are missing from storage (of 12): replay skips them.');
		assert.equal(missingPartsText(parseRecording(rec())!), '');
		const old = parseRecording(rec())!;
		assert.deepEqual([old.width, old.parts, old.missingParts, old.picturesPerSecond], [0, 0, 0, 0]);
	});

	it('are asked for only from servers that record them, and filtered by kind', () => {
		const f = { ...emptyRecordingFilters(), kind: 'desktop' as const };
		assert.equal(recordingParams(emptyRecordingFilters(), 50).kind, undefined, 'an older server lists terminals as before');
		assert.equal(recordingParams(emptyRecordingFilters(), 50, true).kind, 'all');
		assert.equal(recordingParams(f, 50, true).kind, 'desktop');
		assert.deepEqual(recordingQuery(f), { kind: 'desktop' });
		assert.equal(parseRecordingQuery({ kind: 'desktop' }).kind, 'desktop');
		assert.equal(parseRecordingQuery({ kind: 'video' }).kind, '');
		assert.equal(hasRecordingFilters(f), true);
	});
});

describe('recordingEndLine', () => {
	it('says why a recording failed only when the server does', () => {
		assert.match(recordingEndLine({ state: 'failed', endReason: 'recording_behind' }), /couldn’t keep up/);
		assert.equal(recordingEndLine({ state: 'failed', endReason: 'closed' }), 'Recording failed partway; the rest of the session wasn’t recorded.');
		assert.equal(recordingEndLine({ state: 'complete', endReason: 'recording_behind' }), 'Recorded to the end of the session.');
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	backupDefaults, backupFormOf, backupInput, backupLocations, backupProblems, backupSchedulePayload, backupState, bucketLabelCommand, cronOf,
	keepLines, keepSummary, longestGapH, mostKept, normalizePattern, parseBackup, parseBackupSets, patternExample, patternProblem,
	procyAccessCommands, sortBackups, usualBytesOf, whenText, withScheduleTimes, suggestedAlertH, whenFormOf, whenProblem, type BackupForm,
	backupPage, schedulesInError,
} from '../utils/backups.ts';
import { browserZone, describeCron, withZone } from '../utils/cronText.ts';
import type { Backup, BackupSet, StorageLocation } from '../types.ts';

const raw = (over: Record<string, unknown> = {}) => ({
	id: 'b1', name: 'Nightly', client_id: 'd1', client_name: 'files-01', location_id: 'l1', location_name: 'Backups', prefix: 'files-01/Nightly/',
	source_path: 'D:\\Backups', pattern: '*', settle_s: 600, rate_kbps: 0, skip: [], keep_weekly: 4, keep_latest: 0, alert_after_h: 192,
	paused: false, state: 'ok', schedules: [{ id: 's1', name: 'Nightly', schedule: '0 3 * * 0' }], ...over,
});
const backup = (over: Record<string, unknown> = {}): Backup => parseBackup(raw(over))!;
const filled = (over: Partial<BackupForm> = {}): BackupForm => ({ ...backupDefaults('d1', 'l1'), name: 'Nightly', folder: 'D:\\Backups', ...over });

describe('backups: reading the API', () => {
	it('fills in what the server leaves out', () => {
		const b = parseBackup({ id: 'x', name: 'A', state: 'something new' })!;
		assert.equal(b.state, 'never_ran');
		assert.equal(b.keep_weekly, 4);
		assert.equal(b.keep_latest, 0);
		assert.equal(b.alert_after_h, 192);
		assert.equal(b.pattern, '*');
		assert.deepEqual(b.schedules, []);
		assert.equal(parseBackup({ name: 'no id' }), null);
	});
	it('compares the newest set with the largest kept since the last accepted one, in the server’s order', () => {
		const set = (bytes: number, over: Partial<BackupSet> = {}): BackupSet => ({ ...parseBackupSets([{ id: 'x', name: 'x', completed_at: '2026-12-01T00:00:00Z', bytes, state: 'complete' }])[0]!, ...over });
		// newest first: the newest (smaller) one is left out; deleted ones and those before the last accepted don't count
		assert.equal(usualBytesOf([set(10, { state: 'smaller' }), set(30), set(90, { state: 'deleted' }), set(50), set(20, { accepted: true, state: 'smaller' }), set(200)]), 50);
		assert.equal(usualBytesOf([set(10, { state: 'smaller' }), set(80), set(60)]), 80);
		assert.equal(usualBytesOf([set(10)]), 0);
		const kept = parseBackupSets([{ id: 'n', name: 'n', completed_at: '2026-12-02T00:00:00Z' }, { id: 'o', name: 'o', completed_at: '2026-12-01T00:00:00Z' }]);
		assert.deepEqual(kept.map(s => s.name), ['n', 'o']);
	});
	it('reads sets, and Go zero times as never', () => {
		const sets = parseBackupSets([
			{ name: 'a', made_at: '2026-12-27T01:00:00Z', completed_at: '0001-01-01T00:00:00Z', files: 3, bytes: 10, state: 'complete', kept_as: 'weekly' },
			{ name: '' },
			{ name: 'b', state: 'odd', kept_as: 'odd' },
		]);
		assert.equal(usualBytesOf([{ ...sets[0]!, completed_at: 'x', bytes: 1 }, { ...sets[0]!, completed_at: null }, { ...sets[0]!, completed_at: 'y', bytes: 9 }]), 9);
		assert.equal(sets.length, 2);
		assert.equal(sets[0]!.completed_at, null);
		assert.equal(sets[0]!.kept_as, 'weekly');
		assert.deepEqual([sets[1]!.state, sets[1]!.kept_as], ['complete', '']);
	});
});

describe('backups: what is kept', () => {
	it('explains the default: one per week, up to 4', () => {
		const lines = keepLines(4, 0);
		assert.equal(lines[0], 'Keeps the newest backup of each of the last 4 weeks, this week included.');
		assert.match(lines[1]!, /replaces that week’s older one/);
		assert.equal(lines.at(-1), 'At most 4 backups are kept; older ones are deleted from the bucket.');
		assert.equal(keepSummary(4, 0), 'keeps one per week, up to 4');
	});
	it('keeps only the latest 6 when there is no weekly rule', () => {
		assert.deepEqual(keepLines(0, 6), ['Keeps the latest 6 backups.', 'At most 6 backups are kept; older ones are deleted from the bucket.']);
		assert.equal(keepSummary(0, 6), 'keeps the latest 6 backups');
		assert.equal(mostKept(0, 6), 6);
	});
	it('counts the newest backup once when both rules keep it', () => {
		assert.equal(mostKept(4, 3), 6);
		assert.equal(keepSummary(4, 3), 'keeps one per week, up to 4, and the latest 3');
	});
	it('refuses to keep nothing', () => {
		assert.ok(backupProblems(filled({ keepWeekly: '0', keepLatest: '0' }), true).keep);
		assert.equal(backupProblems(filled({ keepWeekly: '0', keepLatest: '6' }), true).keep, undefined);
		assert.ok(backupProblems(filled({ keepWeekly: '53' }), true).keepWeekly);
		assert.ok(backupProblems(filled({ keepLatest: '101' }), true).keepLatest);
	});
});

describe('backups: when', () => {
	it('suggests a weekly schedule and an alert after 192 hours', () => {
		const form = backupDefaults();
		// in the person's own time zone
		assert.equal(form.when.zone, browserZone());
		assert.equal(cronOf(form.when), withZone('0 3 * * 0', browserZone()));
		assert.equal(suggestedAlertH(cronOf(form.when)), 192);
		assert.equal(form.alertAfterH, '192');
	});
	it('runs on Monday, Wednesday and Friday at one time, alert after 96 hours', () => {
		const when = { ...backupDefaults().when, kind: 'days' as const, time: '02:30', weekdays: [5, 1, 3], zone: null };
		const cron = cronOf(when);
		assert.equal(cron, '30 2 * * 1,3,5');
		assert.equal(longestGapH(cron), 72);
		assert.equal(suggestedAlertH(cron), 96);
		assert.deepEqual(whenFormOf(cron), { kind: 'days', time: '02:30', weekdays: [1, 3, 5], cron, zone: null });
		// the case the first real backup uses, end to end
		const form = filled({ when, keepWeekly: '0', keepLatest: '6', alertAfterH: '96' });
		assert.deepEqual(backupProblems(form, true), {});
		const input = backupInput(form, true);
		assert.deepEqual([input.keep_weekly, input.keep_latest, input.alert_after_h], [0, 6, 96]);
	});
	it('runs on Tuesday, Thursday and Saturday at 4:30 in Chicago, keeps 6, alert after 96 hours', () => {
		const when = { ...backupDefaults().when, kind: 'days' as const, time: '04:30', weekdays: [6, 2, 4], zone: 'America/Chicago' };
		const cron = cronOf(when);
		assert.equal(cron, 'CRON_TZ=America/Chicago 30 4 * * 2,4,6');
		// the zone doesn't change the gaps: Saturday to Tuesday is the longest
		assert.equal(longestGapH(cron), 72);
		assert.equal(suggestedAlertH(cron), 96);
		assert.deepEqual(whenFormOf(cron), { kind: 'days', time: '04:30', weekdays: [2, 4, 6], cron: '30 4 * * 2,4,6', zone: 'America/Chicago' });
		assert.equal(describeCron(cron), 'At 04:30 AM, only on Tuesday, Thursday, and Saturday, America/Chicago time');
		const form = filled({ when, keepWeekly: '0', keepLatest: '6', alertAfterH: '96' });
		assert.deepEqual(backupProblems(form, true), {});
		const input = backupInput(form, true);
		assert.deepEqual([input.keep_weekly, input.keep_latest, input.alert_after_h], [0, 6, 96]);
		assert.equal(keepSummary(0, 6), 'keeps the latest 6 backups');
		assert.equal(backupSchedulePayload('Nightly', cron, { backupId: 'b1' }).schedule, cron);
	});
	it('keeps the time zone of a schedule it edits, and none means the server’s', () => {
		const tz = whenFormOf('TZ=Europe/Berlin 0 2 * * *');
		assert.deepEqual([tz.kind, tz.time, tz.zone], ['daily', '02:00', 'Europe/Berlin']);
		assert.equal(cronOf(tz), 'CRON_TZ=Europe/Berlin 0 2 * * *');
		const server = whenFormOf('0 3 * * 0');
		assert.equal(server.zone, null);
		assert.equal(cronOf({ ...server, time: '04:00' }), '0 4 * * 0');
		const odd = whenFormOf('CRON_TZ=Asia/Tokyo */10 * * * *');
		assert.deepEqual([odd.kind, odd.cron, odd.zone], ['cron', '*/10 * * * *', 'Asia/Tokyo']);
		assert.equal(cronOf(odd), 'CRON_TZ=Asia/Tokyo */10 * * * *');
		// a zone typed into the expression wins
		assert.equal(cronOf({ ...odd, cron: 'CRON_TZ=UTC 0 1 * * *' }), 'CRON_TZ=UTC 0 1 * * *');
		assert.equal(whenProblem({ ...odd, cron: 'CRON_TZ=Nowhere/Special 0 1 * * *' }) !== null, true);
	});
	it('names the schedules that keep a backup from being deleted', () => {
		const err = { data: { errors: [{ code: 'backup_scheduled', title: 'a schedule runs this backup' }], schedules: [{ id: 's1', name: 'Nightly' }, { id: 's2' }, { name: 'no id' }] } };
		assert.deepEqual(schedulesInError(err), [{ id: 's1', name: 'Nightly' }, { id: 's2', name: 's2' }]);
		assert.deepEqual(schedulesInError(new Error('x')), []);
		assert.deepEqual(schedulesInError(null), []);
	});
	it('reads other schedules', () => {
		assert.equal(whenFormOf('0 3 * * *').kind, 'daily');
		assert.equal(whenFormOf('0 3 * * 1-5').weekdays.join(), '1,2,3,4,5');
		assert.equal(whenFormOf('0 3 * * 0-6').kind, 'daily');
		assert.equal(whenFormOf('*/5 * * * *').kind, 'cron');
		assert.equal(whenFormOf('@daily').kind, 'cron');
		assert.equal(suggestedAlertH('0 3 * * *'), 48);
		assert.equal(suggestedAlertH('0 3,15 * * *'), 36);
		assert.equal(suggestedAlertH('0 3 * * 1-5'), 96);
		assert.equal(suggestedAlertH('@daily'), null);
	});
	it('needs a day and a time', () => {
		assert.ok(whenProblem({ ...backupDefaults().when, weekdays: [] }));
		assert.ok(whenProblem({ ...backupDefaults().when, time: '25:00' }));
		assert.ok(whenProblem({ ...backupDefaults().when, kind: 'cron', cron: 'nope' }));
		assert.equal(whenProblem({ ...backupDefaults().when, kind: 'none' }), null);
	});
	it('makes the schedule of a backup', () => {
		const p = backupSchedulePayload('Nightly', '0 3 * * 0', { backupId: 'b1' });
		assert.equal(p.type, 'backup');
		assert.equal(p.backup_id, 'b1');
		assert.equal(p.details, undefined);
		assert.equal(p.client_ids, undefined);
		assert.equal(backupSchedulePayload('All', '0 3 * * 0', { profileBackupId: 'e1' }).profile_backup_id, 'e1');
	});
});

describe('backups: the form', () => {
	it('sends what was typed', () => {
		const input = backupInput(filled({ folder: 'd:/Backups/', pattern: ' \\*\\nightly_* ', speed: '2,5', alert: false, settleMin: '15' }), true);
		assert.equal(input.source_path, 'D:\\Backups');
		assert.equal(input.pattern, '*/nightly_*');
		assert.equal(input.rate_kbps, 2500);
		assert.equal(input.alert_after_h, 0);
		assert.equal(input.settle_s, 900);
		assert.deepEqual([input.keep_weekly, input.keep_latest], [4, 0]);
	});
	it('reads a backup back into the form', () => {
		const form = backupFormOf(backup({ alert_after_h: 0, rate_kbps: 1500, settle_s: 300 }), '30 2 * * 1,3,5');
		assert.equal(form.alert, false);
		assert.equal(form.alertAfterH, '192');
		assert.equal(form.speed, '1.5');
		assert.equal(form.settleMin, '5');
		assert.deepEqual(form.when.weekdays, [1, 3, 5]);
		assert.equal(backupFormOf(backup(), null).when.kind, 'none');
	});
	it('checks patterns', () => {
		assert.equal(normalizePattern(''), '*');
		assert.equal(patternProblem('*/nightly_*'), null);
		assert.ok(patternProblem('a/b/c/d/e'));
		assert.ok(patternProblem('../x'));
		assert.ok(patternProblem('[abc'));
		assert.equal(patternExample('D:\\Backups\\', '*/nightly_*', true), 'D:\\Backups\\*\\nightly_*');
		assert.equal(patternExample('', '*', false), '/srv/backups/*');
	});
	it('asks for the device, folder and location', () => {
		const problems = backupProblems({ ...backupDefaults(), name: 'x' }, false);
		assert.ok(problems.device && problems.folder && problems.location);
		// a device profile has no device to choose, and takes folders of either system
		assert.equal(backupProblems(filled({ clientId: '', folder: '/srv/backups' }), null).device, undefined);
		assert.equal(backupProblems(filled({ clientId: '', folder: '/srv/backups' }), null).folder, undefined);
	});
});

describe('backups: states and locations', () => {
	it('names every state', () => {
		assert.equal(backupState(backup({ state: 'late' })).tone, 'danger');
		assert.equal(backupState(backup({ state: 'smaller', last_set: { name: 's', bytes: 40e9 } }), new Date(), 100e9).detail,
			'The newest backup has 40 GB, less than half of the largest one kept since the last accepted one (100 GB). Nothing is deleted until someone accepts it.');
		assert.match(backupState(backup({ state: 'unsupported' })).detail, /0\.50\.0/);
		assert.match(backupState(backup({ state: 'never_ran', schedules: [] })).detail, /No schedule/);
		assert.match(backupState(backup({ state: 'waiting_device' })).detail, /files-01/);
	});
	it('says when it runs, with the times from the schedules list', () => {
		const [b] = withScheduleTimes([backup({ schedules: [{ id: 's1', name: 'Nightly' }] })], [
			{ id: 's1', name: 'Nightly', schedule: '0 3 * * 0', type: 'backup', backup_id: 'b1' },
			{ id: 's2', name: 'Extra', schedule: '0 3 * * 3', type: 'backup', details: { backup_id: 'b1' } },
			{ id: 's3', name: 'Other', schedule: '0 3 * * 3', type: 'backup', backup_id: 'b2' },
		]);
		assert.deepEqual(b!.schedules.map(s => [s.id, s.schedule]), [['s1', '0 3 * * 0'], ['s2', '0 3 * * 3']]);
		assert.equal(whenText(b!), '2 schedules');
		assert.equal(whenText(backup({ schedules: [] })), 'No schedule');
		assert.equal(parseBackup(raw({ kept: { sets: 4, bytes: 10 } }))!.kept_count, 4);
	});
	it('puts those that need someone first', () => {
		const list = sortBackups([backup({ id: '1', name: 'B' }), backup({ id: '2', name: 'A', state: 'late' }), backup({ id: '3', name: 'A' })]);
		assert.deepEqual(list.map(b => b.id), ['2', '3', '1']);
	});
	it('offers only add-only locations, never shared storage', () => {
		const l = (over: Partial<StorageLocation>): StorageLocation => ({ id: 'l', name: 'L', kind: 'gcs', bucket: 'b', prefix: '', access: 'key', ...over });
		assert.deepEqual(backupLocations([l({ id: 'a', add_only: true }), l({ id: 'b' }), l({ id: 'shared', add_only: true })]).map(x => x.id), ['a']);
	});
	it('writes the gcloud commands with the bucket, account and organization', () => {
		const cmds = procyAccessCommands('example-backups', 'procy@example.iam.gserviceaccount.com');
		assert.ok(cmds.every(c => c.includes('gs://example-backups') && c.includes('serviceAccount:procy@example.iam.gserviceaccount.com')));
		assert.equal(bucketLabelCommand('example-backups', 'org-1'), 'gcloud storage buckets update gs://example-backups --update-labels=procy-organization=org-1');
	});
});

describe('backups: pages', () => {
	it('links a backup by query, as only the generated pages are served', () => {
		assert.equal(backupPage('b 1'), '/backups/view?id=b%201');
	});
});

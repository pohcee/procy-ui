import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	SHARED_LOCATION_ID, accessText, defaultSharedCopyPrefix, deletedRows, emptySharedForm, keyLocations, placeChangeImpactOf, placeChangeLines,
	placeChanged, procyUsageView, ruleProblems, ruleWarnings, rulesInput, sessionRows, sharedFormOf, sharedInput, sharedLocation, sharedProblems, tooManyRulesText,
	withSharedLocation,
} from '../utils/sharedStorage.ts';
import { setLanguage } from '../utils/i18n.ts';
import type { SharedStorageSettings, StorageLocation } from '../types.ts';

afterEach(() => setLanguage('en'));

const keyed: StorageLocation = { id: 'l1', name: 'Archive', kind: 'gcs', bucket: 'example-archive', prefix: 'procy/', access: 'key' };
const deviceOnly: StorageLocation = { id: 'l2', name: 'Site bucket', kind: 'gcs', bucket: 'example-site', prefix: '', access: 'device' };
const settings = (over: Partial<SharedStorageSettings> = {}): SharedStorageSettings => ({
	enabled: true, name: 'Shared storage', place: 'location', location_id: 'l1', folder: 'shared/', my_access: 'write', procy: null, ...over,
});
const GiB = 1024 ** 3;

describe('shared storage settings', () => {
	it('starts off, named Shared storage, in Procy storage when offered', () => {
		assert.deepEqual(emptySharedForm(true), { enabled: false, name: 'Shared storage', place: 'procy', locationId: '', folder: '' });
		assert.equal(emptySharedForm(false).place, 'location');
	});
	it('offers only locations with a key: a person’s computer has no device access', () => {
		assert.deepEqual(keyLocations([deviceOnly, keyed]).map(l => l.id), ['l1']);
		// shared storage can't be in an add-only location
		assert.deepEqual(keyLocations([deviceOnly, keyed, { ...keyed, id: 'l9', add_only: true }]).map(l => l.id), ['l1']);
	});
	it('checks the form', () => {
		// Before the first save the server answers place '': the default place is offered.
		assert.equal(sharedFormOf(settings({ enabled: false, place: '' as 'procy' }), 'procy').place, 'procy');
		assert.ok(sharedProblems({ ...sharedFormOf(settings()), place: '' as 'procy' }, [keyed]).location);
		const form = { ...sharedFormOf(settings()), name: ' ' };
		assert.ok(sharedProblems(form, [keyed]).name);
		assert.ok(sharedProblems({ ...form, name: 'x', locationId: '' }, [keyed]).location);
		assert.ok(sharedProblems({ ...form, name: 'x', locationId: 'l2' }, [keyed, deviceOnly]).location, 'device access refused');
		assert.ok(sharedProblems({ ...form, name: 'x', folder: 'a/../b' }, [keyed]).folder);
		assert.deepEqual(sharedProblems({ ...form, name: 'x' }, [keyed]), {});
		// Turned off: nothing else needs to be right.
		assert.deepEqual(sharedProblems({ ...form, enabled: false, locationId: '' }, [keyed]), {});
		// Procy storage needs no location.
		assert.deepEqual(sharedProblems({ ...form, name: 'x', place: 'procy', locationId: '' }, []), {});
	});
	it('sends normalised settings', () => {
		const form = { enabled: true, name: ' Team files ', place: 'location' as const, locationId: 'l1', folder: '/shared' };
		assert.deepEqual(sharedInput(form), { enabled: true, name: 'Team files', place: 'location', location_id: 'l1', folder: 'shared/' });
		assert.deepEqual(sharedInput({ ...form, place: 'procy' }, true), { enabled: true, name: 'Team files', place: 'procy', location_id: '', folder: '', confirm: true });
	});
	it('knows when the place changes', () => {
		const s = settings();
		assert.equal(placeChanged(s, sharedFormOf(s)), false);
		assert.equal(placeChanged(s, { ...sharedFormOf(s), name: 'Other' }), false);
		assert.equal(placeChanged(s, { ...sharedFormOf(s), folder: 'other/' }), true);
		assert.equal(placeChanged(s, { ...sharedFormOf(s), place: 'procy' }), true);
		// Turning it on for the first time moves nothing.
		assert.equal(placeChanged(settings({ enabled: false }), { ...sharedFormOf(s), place: 'procy' }), false);
	});
});

describe('changing where shared storage lives', () => {
	it('reads the 409 with what it affects', () => {
		const err = { status: 409, data: { errors: [{ code: 'confirm_place_change', title: 'x' }], copies: 3, drives: 1, sessions: 2, schedules_procy_deletion: true } };
		assert.deepEqual(placeChangeImpactOf(err), { copies: 3, drives: 1, sessions: 2, schedules_procy_deletion: true });
		const inMeta = { data: { errors: [{ code: 'confirm_place_change', meta: { copies: 1, drives: 0, sessions: 0, schedules_procy_deletion: false } }] } };
		assert.deepEqual(placeChangeImpactOf(inMeta), { copies: 1, drives: 0, sessions: 0, schedules_procy_deletion: false });
		assert.equal(placeChangeImpactOf({ data: { errors: [{ code: 'other' }] } }), null);
	});
	it('tells the counts and the 30-day deletion', () => {
		const lines = placeChangeLines({ copies: 3, drives: 1, sessions: 2, schedules_procy_deletion: true });
		assert.ok(lines.includes('No files are moved: the new place starts empty unless it already holds files.'));
		assert.ok(lines.includes('3 copies start again in the new place. Mirror and both-ways copies stop and ask before deleting anything.'));
		assert.ok(lines.includes('1 cloud drive on a device uses the new place from its next access.'));
		assert.ok(lines.includes('2 open drives on people’s computers stop within 15 minutes and have to be mounted again.'));
		assert.ok(lines.some(l => l.startsWith('Files in Procy storage are deleted after 30 days')));
		const quiet = placeChangeLines({ copies: 0, drives: 0, sessions: 0, schedules_procy_deletion: false });
		assert.equal(quiet.length, 1);
	});
});

describe('rules', () => {
	const groups = ['Engineering', 'Support'];
	it('checks group, folder and duplicates', () => {
		const problems = ruleProblems([
			{ group: 'Engineering', folder: '', access: 'read' },
			{ group: '', folder: 'reports', access: 'write' },
			{ group: 'Nobody', folder: '', access: 'read' },
			{ group: 'Support', folder: 'a/../b', access: 'read' },
			{ group: 'Engineering', folder: '/', access: 'write' },
		]);
		assert.equal(problems[0], undefined);
		assert.equal(problems[1], 'Choose a user group.');
		// A group nobody is in yet can have a rule: a warning, not a problem.
		assert.equal(problems[2], undefined);
		assert.deepEqual(ruleWarnings([{ group: 'Nobody', folder: '', access: 'read' }, { group: 'Support', folder: '', access: 'read' }], groups), {
			0: 'There is no user group Nobody yet: the rule applies once there is.',
		});
		assert.ok(problems[3]);
		assert.equal(problems[4], 'Engineering has a rule for this folder already.');
	});
	it('sends folders as the server keeps them', () => {
		assert.deepEqual(rulesInput([{ id: 'r1', group: 'Engineering', folder: '\\reports', access: 'write' }, { group: 'Support', folder: '', access: 'read' }]), [
			{ id: 'r1', group: 'Engineering', folder: 'reports/', access: 'write' },
			{ group: 'Support', folder: '', access: 'read' },
		]);
	});
	it('names the user that would have too many rules', () => {
		const err = { status: 422, data: { errors: [{ code: 'too_many_rules', title: 'x' }], user: 'ana@example.com', count: 12 } };
		assert.equal(tooManyRulesText(err), 'ana@example.com would get 12 folder rules from their groups; at most 10 fit. Merge rules or give a wider folder.');
		assert.equal(tooManyRulesText({ data: { errors: [{ code: 'too_many_rules', meta: { user: 'bo', count: 11 } }] } })!.startsWith('bo would get 11'), true);
		assert.equal(tooManyRulesText({ data: { errors: [{ code: 'other' }] } }), null);
	});
	it('says what access means', () => {
		assert.equal(accessText('read'), 'Read only');
		assert.equal(accessText('write'), 'Read and write');
		assert.equal(accessText('none'), 'No access');
	});
});

describe('Procy storage usage', () => {
	it('shows use, limit and the deletion', () => {
		const view = procyUsageView({ bytes: 9e9, limit_bytes: 10e9, full: false, measured_at: '2026-12-25T10:00:00Z', delete_after: '2027-01-24T10:00:00Z' });
		assert.equal(view.text, '9 GB of 10 GB');
		assert.equal(view.share, 90);
		assert.equal(view.tone, 'warn');
		assert.match(view.deletion!, /^Its files are deleted on Jan 24, 2027/);
		const full = procyUsageView({ bytes: 11 * GiB, limit_bytes: 10 * GiB, full: true });
		assert.equal(full.tone, 'danger');
		assert.equal(full.share, 100);
		assert.equal(full.full, 'Full: drives and copies can read and delete files, but not write new ones, until files are deleted or the limit is raised.');
		assert.equal(procyUsageView({ bytes: 0, limit_bytes: 10 * GiB, full: false }).deletion, null);
	});
	it('writes sizes in decimal units, as the server’s limits', () => {
		// The rehearsal showed a 50 MB limit as "47.7 MB".
		assert.equal(procyUsageView({ bytes: 52_500_000, limit_bytes: 50_000_000, full: true }).text, '52.5 MB of 50 MB');
		assert.equal(procyUsageView({ bytes: 1_500_000_000, limit_bytes: 0, full: false }).text, '1.5 GB');
	});
});

describe('shared storage as a location', () => {
	it('is a location named after it, at its place', () => {
		const loc = sharedLocation(settings(), [keyed]);
		assert.deepEqual(loc, { id: SHARED_LOCATION_ID, name: 'Shared storage', kind: 'gcs', bucket: 'example-archive', prefix: 'procy/shared/', access: 'key' });
		const procy = sharedLocation(settings({ place: 'procy', name: 'Team' }), [keyed]);
		assert.deepEqual(procy, { id: SHARED_LOCATION_ID, name: 'Team', kind: 'gcs', bucket: '', prefix: '', access: 'key' });
		assert.equal(sharedLocation(settings({ enabled: false }), [keyed]), null);
		assert.equal(sharedLocation(null, [keyed]), null);
	});
	it('is added once to the locations', () => {
		const list = withSharedLocation([keyed], settings());
		assert.deepEqual(list.map(l => l.id), ['shared', 'l1']);
		assert.deepEqual(withSharedLocation(list, settings()).map(l => l.id), ['shared', 'l1']);
		assert.deepEqual(withSharedLocation([keyed], null).map(l => l.id), ['l1']);
	});
	it('puts a device’s copy in its own folder', () => {
		assert.equal(defaultSharedCopyPrefix('web-01'), 'devices/web-01/');
		// Two copies of one device don't share a folder.
		assert.equal(defaultSharedCopyPrefix('web-01', 'D:\\Exports'), 'devices/web-01/Exports/');
		assert.equal(defaultSharedCopyPrefix('Front desk PC'), 'devices/Front-desk-PC/');
		assert.equal(defaultSharedCopyPrefix(''), 'devices/device/');
	});
});

describe('sessions and deleted files', () => {
	const now = new Date('2026-12-25T12:00:00Z');
	it('lists open drives by person', () => {
		const rows = sessionRows([
			{ id: 's2', username: 'zoe@example.com', computer: 'laptop-2', mount: 'S:', read_only: true, stale: true },
			{ id: 's1', username: 'ana@example.com', computer: 'desk-1', mount: '/mnt/shared', read_only: false, bytes_written: GiB },
		]);
		assert.deepEqual(rows.map(r => r.id), ['s1', 's2']);
		// read_only as the server sends it, for each session (a read-only person's drive reads "Read only").
		assert.equal(rows[1]!.access, 'Read only');
		assert.equal(rows[0]!.access, 'Read and write');
		assert.equal(rows[0]!.where, 'desk-1 · /mnt/shared');
		assert.equal(rows[1]!.stale, true);
		assert.equal(rows[0]!.stale, false);
	});
	it('lists deleted files newest first, with how long they can be restored', () => {
		const rows = deletedRows([
			{ name: 'reports/a.pdf', size: 2048, generation: 1, deleted_at: '2026-12-24T10:00:00Z', hard_delete_at: '2026-12-31T10:00:00Z' },
			{ name: 'reports/b.pdf', size: 10, generation: '2', deleted_at: '2026-12-25T10:00:00Z', hard_delete_at: '2027-01-01T10:00:00Z' },
		], now);
		assert.deepEqual(rows.map(r => r.name), ['reports/b.pdf', 'reports/a.pdf']);
		assert.equal(rows[1]!.size, '2.05 KB');
		assert.equal(rows[1]!.until, 'Can be restored for 6 more days');
		assert.equal(deletedRows([{ name: 'x', size: 0, generation: 1, deleted_at: '2026-12-18T13:00:00Z', hard_delete_at: '2026-12-25T13:00:00Z' }], now)[0]!.until, 'Can be restored until today');
	});
});

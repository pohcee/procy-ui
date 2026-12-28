import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULT_SKIP, bucketPath, cacheMaxText, bucketProblem, checkLines, cloudLinks, copyDefaults, copyFormOf, copyInput, copyProblems, copyState, copySourceText,
	copySummary, defaultCopyPrefix, deviceSupport, driveDefaults, driveFormOf, driveInput, driveProblems, driveState, emptyLocationForm,
	etaText, firstFreeLetter, locationInput, locationUses, locationProblems, locationText, normalizePrefix, normalizeShareFolder, parseDeviceFolder, parseKey,
	placePath, prefixProblem, refusalText, shareTitleOf, shareTitles, storageRows, storageTab, type CopyForm,
	locationErrorMessage, usedByKinds,
} from '../utils/storage.ts';
import type { Credential, Drive, StorageCopy, StorageDrive, StorageLocation } from '../types.ts';

const KEY = JSON.stringify({ type: 'service_account', project_id: 'example', client_email: 'procy@example.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\n…' });
const location = (over: Partial<StorageLocation> = {}): StorageLocation => ({ id: 'l1', name: 'Archive', kind: 'gcs', bucket: 'example-archive', prefix: 'procy/', access: 'key', ...over });
const copy = (over: Partial<StorageCopy> = {}): StorageCopy => ({
	id: 'c1', client_id: 'd1', location_id: 'l1', prefix: 'web-01/exports/', source_kind: 'folder', source_path: 'D:\\Exports', direction: 'upload',
	deletions: 'keep', interval_s: 300, skip: DEFAULT_SKIP, max_delete_pct: 25, paused: false, ...over,
});
const drive = (over: Partial<StorageDrive> = {}): StorageDrive => ({
	id: 'v1', client_id: 'd1', location_id: 'l1', prefix: '', mount: 'Z:', read_only: false, all_users: true, cache_max_mb: 10240,
	cache_min_free_mb: 1024, cache_age_h: 168, save_after_s: 5, fresh_s: 60, ...over,
});

describe('storage locations', () => {
	it('normalizes the folder in a bucket', () => {
		assert.equal(normalizePrefix(''), '');
		assert.equal(normalizePrefix(' / '), '');
		assert.equal(normalizePrefix('procy'), 'procy/');
		assert.equal(normalizePrefix('/a//b\\c/'), 'a/b/c/');
		assert.equal(prefixProblem('a/../b'), 'A folder name can’t be . or .. or have control characters.');
		assert.equal(prefixProblem('a/b'), null);
	});
	it('checks bucket names as Google does', () => {
		for (const ok of ['example-archive', 'abc', 'a.b.c', 'a_b-1', 'x'.repeat(63)]) assert.equal(bucketProblem(ok), null, ok);
		for (const bad of ['', 'ab', 'Archive', '-ab', 'ab-', 'a..b', 'x'.repeat(64), '192.168.1.1', 'a b']) assert.notEqual(bucketProblem(bad), null, bad);
		assert.match(bucketProblem('gs://example')!, /gs:\/\//);
		assert.match(bucketProblem('google-files')!, /google/);
		assert.match(bucketProblem('goog-x')!, /goog/);
	});
	it('reads a service account key', () => {
		assert.deepEqual(parseKey(KEY), { email: 'procy@example.iam.gserviceaccount.com', project: 'example' });
		assert.ok('problem' in parseKey('{'));
		assert.ok('problem' in parseKey(JSON.stringify({ type: 'authorized_user' })));
	});
	it('asks for a key only where one is needed', () => {
		const form = { ...emptyLocationForm(), name: 'Archive', bucket: 'example-archive' };
		assert.deepEqual(locationProblems(form), { key: 'Paste the key, or choose its file.' });
		assert.deepEqual(locationProblems(form, true), {});
		assert.deepEqual(locationProblems({ ...form, access: 'device' }), {});
		assert.deepEqual(locationProblems({ ...form, key: KEY }), {});
		assert.ok(locationProblems({ ...form, key: 'nope' }).key);
		assert.ok(locationProblems({ ...form, name: ' ' }, true).name);
	});
	it('sends the key only when one was given, and never for device access', () => {
		const form = { ...emptyLocationForm(), name: ' Archive ', bucket: 'example-archive', prefix: '/procy', key: ` ${KEY} ` };
		assert.deepEqual(locationInput(form), { name: 'Archive', bucket: 'example-archive', prefix: 'procy/', access: 'key', key: KEY, add_only: false });
		assert.equal(locationInput({ ...form, addOnly: true }).add_only, true);
		assert.equal(locationInput({ ...form, access: 'device', addOnly: true }).add_only, false);
		assert.equal('key' in locationInput({ ...form, access: 'procy' }), false);
		assert.equal('key' in locationInput({ ...form, key: '' }), false);
		assert.equal('key' in locationInput({ ...form, access: 'device' }), false);
	});
	it('writes paths as Google does', () => {
		assert.equal(bucketPath(location()), 'gs://example-archive/procy/');
		assert.equal(bucketPath(location(), 'web-01/x'), 'gs://example-archive/procy/web-01/x/');
		assert.equal(locationText(location(), 'web-01/'), 'Archive · procy/web-01/');
		assert.equal(locationText(location({ prefix: '' }), ''), 'Archive');
		assert.equal(locationText(null, ''), 'Unknown location');
		assert.equal(placePath(location(), 'web-01'), 'gs://example-archive/procy/web-01/');
		assert.equal(placePath(location({ id: 'shared', name: 'Shared storage', bucket: '', prefix: '' }), 'devices/web-01'), 'Shared storage · devices/web-01/');
	});
	it('tells what Check access found', () => {
		const all = checkLines({ read: true, write: true, delete: true, soft_delete_days: 7 });
		assert.equal(all.ok, true);
		assert.equal(all.lines[3]!.text, 'Deleted files can be recovered for 7 days');
		const none = checkLines({ read: true, write: false, delete: false, soft_delete_days: 0 });
		assert.equal(none.ok, false);
		assert.deepEqual(none.lines.map(l => l.ok), [true, false, false, null]);
		assert.equal(checkLines({ read: true, write: true, delete: true, soft_delete_days: null }).lines[3]!.ok, null);
	});
});

describe('deviceSupport', () => {
	const web = { name: 'web-01', version: '0.44.0' };
	it('lets a new client do both', () => {
		assert.deepEqual(deviceSupport({ supported: true, features: ['copy', 'drive'] }, web), { copies: true, drives: true, problem: '', drivesProblem: '' });
		// No report yet: drives aren't known to be missing.
		assert.equal(deviceSupport({ supported: true, features: [] }, web).drives, true);
	});
	it('says when procy is missing', () => {
		const support = deviceSupport({ supported: true, features: ['copy'] }, web);
		assert.equal(support.copies, true);
		assert.equal(support.drives, false);
		assert.match(support.drivesProblem, /procy program/);
	});
	it('asks for an update of an old client', () => {
		const old = deviceSupport({ supported: false, reason: 'client_too_old', client_version: '0.42.1' }, web);
		assert.equal(old.copies, false);
		assert.equal(old.problem, 'Update the Procy client on web-01 to 0.44.0 or newer to use cloud storage.');
		assert.equal(deviceSupport(null, { name: 'web-01', version: '' }).copies, false);
	});
	it('says when a new client has it turned off', () => {
		const off = deviceSupport({ supported: false, reason: 'client_too_old', client_version: '0.44.2' }, web);
		assert.equal(off.copies, false);
		assert.match(off.problem, /enabled = false/);
	});
	it('lets a device that never connected have them, with a note', () => {
		const never = deviceSupport({ supported: false, reason: 'never_connected' }, web);
		assert.equal(never.copies, true);
		assert.match(never.problem, /hasn’t connected yet/);
	});
	it('names refusals', () => {
		assert.equal(refusalText(null), '');
		assert.equal(refusalText({ refused: 'config' }), 'Not allowed by this device’s configuration');
		assert.equal(refusalText({ refused: 'unsupported', message: 'procy not found' }), 'This device can’t do this: procy not found');
		assert.equal(refusalText({ refused: 'server', message: 'no key' }), 'Couldn’t be sent to the device: no key');
	});
});

describe('copies', () => {
	const form = (over: Partial<CopyForm> = {}): CopyForm => ({ ...copyDefaults('l1'), folder: 'D:\\Exports', prefix: 'web-01/exports', ...over });
	it('has the defaults of the design', () => {
		const d = copyDefaults();
		assert.equal(d.direction, 'upload');
		assert.equal(d.deletions, 'keep');
		assert.equal(d.conflicts, 'keep_both');
		assert.equal(d.intervalS, 300);
		assert.equal(d.window, false);
		assert.equal(d.speed, '');
		assert.deepEqual(d.skip.split('\n'), ['~$*', '*.tmp', 'Thumbs.db', 'desktop.ini', '.DS_Store']);
		assert.equal(d.safety, true);
		assert.equal(d.safetyPct, '25');
	});
	it('reads folders of the device', () => {
		assert.deepEqual(parseDeviceFolder('d:/Exports//2026\\', true), { path: 'D:\\Exports\\2026' });
		assert.deepEqual(parseDeviceFolder('E:', true), { path: 'E:\\' });
		assert.deepEqual(parseDeviceFolder('/srv//exports/', false), { path: '/srv/exports' });
		assert.ok('problem' in parseDeviceFolder('srv', false));
		assert.ok('problem' in parseDeviceFolder('/srv', true));
		assert.match((parseDeviceFolder('\\\\nas\\share', true) as { problem: string }).problem, /saved shared drive/);
		// The server refuses folders that lead out of themselves.
		assert.ok('problem' in parseDeviceFolder('D:\\Exports\\..\\Windows', true));
		assert.ok('problem' in parseDeviceFolder('/srv/../etc', false));
		assert.deepEqual(parseDeviceFolder('/srv/..exports', false), { path: '/srv/..exports' });
		assert.equal(normalizeShareFolder('\\Projects\\2026\\'), 'Projects/2026');
	});
	it('suggests where a copy goes', () => {
		assert.equal(defaultCopyPrefix('web-01', 'D:\\Exports'), 'web-01/Exports/');
		assert.equal(defaultCopyPrefix('web 01', '/srv/exports/'), 'web-01/exports/');
		assert.equal(defaultCopyPrefix('web-01', 'D:\\'), 'web-01/d/');
		assert.equal(defaultCopyPrefix('', ''), 'device/');
	});
	it('checks the form', () => {
		assert.deepEqual(copyProblems(form(), true), {});
		assert.ok(copyProblems(form({ folder: '' }), true).folder);
		assert.ok(copyProblems(form({ locationId: '' }), true).location);
		assert.ok(copyProblems(form({ sourceKind: 'share' }), true).share);
		assert.deepEqual(copyProblems(form({ sourceKind: 'share', credentialId: 3, folder: '' }), true), {});
		assert.ok(copyProblems(form({ window: true, windowFrom: '25:00' }), true).window);
		assert.ok(copyProblems(form({ window: true, windowFrom: '06:00', windowTo: '06:00' }), true).window);
		assert.ok(copyProblems(form({ speed: '0' }), true).speed);
		// The server's limit is 10 Gbit/s.
		assert.equal(copyProblems(form({ speed: '10000' }), true).speed, undefined);
		assert.ok(copyProblems(form({ speed: '10001' }), true).speed);
		assert.deepEqual(copyProblems(form({ speed: '2,5' }), true), {});
		assert.ok(copyProblems(form({ safetyPct: '0' }), true).safety);
		assert.deepEqual(copyProblems(form({ safety: false, safetyPct: '0' }), true), {});
	});
	it('sends deletions only one way and conflicts only both ways', () => {
		const up = copyInput(form({ deletions: 'mirror', speed: '2.5', window: true }), true);
		assert.deepEqual(up, {
			location_id: 'l1', prefix: 'web-01/exports/', source_kind: 'folder', source_path: 'D:\\Exports', direction: 'upload', deletions: 'mirror',
			interval_s: 300, window_from: '20:00', window_to: '06:00', rate_kbps: 2500, skip: DEFAULT_SKIP, max_delete_pct: 25,
		});
		const both = copyInput(form({ direction: 'both', conflicts: 'newer', safety: false }), true);
		assert.equal(both.conflicts, 'newer');
		assert.equal('deletions' in both, false);
		assert.equal(both.max_delete_pct, 100);
		assert.equal(both.rate_kbps, 0);
		const share = copyInput(form({ sourceKind: 'share', credentialId: 7, shareFolder: '\\Projects\\' }), true);
		assert.equal(share.source_path, 'Projects');
		assert.equal(share.credential_id, 7);
	});
	it('reads a copy back into the form', () => {
		const back = copyFormOf(copy({ rate_kbps: 2500, window_from: '20:00', window_to: '06:00', max_delete_pct: 100 }));
		assert.equal(back.speed, '2.5');
		assert.equal(back.window, true);
		assert.equal(back.safety, false);
		assert.equal(back.safetyPct, '25');
		assert.deepEqual(copyInput(copyFormOf(copy()), true), {
			location_id: 'l1', prefix: 'web-01/exports/', source_kind: 'folder', source_path: 'D:\\Exports', direction: 'upload', deletions: 'keep',
			interval_s: 300, rate_kbps: 0, skip: DEFAULT_SKIP, max_delete_pct: 25,
		});
	});
	it('sums a copy up', () => {
		assert.equal(copySummary(copy()), 'Upload, deletions kept, every 5 min');
		assert.equal(copySummary(copy({ direction: 'both', conflicts: 'keep_both', interval_s: 3600, window_from: '20:00', window_to: '06:00', rate_kbps: 10_000 })),
			'Both ways, when both changed: keep both, every 1 h, only 20:00–06:00, at most 10 Mbit/s');
		assert.equal(copySourceText({ source_kind: 'share', source_path: 'Projects/2026' }, '\\\\nas\\files'), '\\\\nas\\files\\Projects\\2026');
	});
});

describe('copy states', () => {
	type Report = NonNullable<NonNullable<StorageCopy['status']>['copy']>;
	const at = (report: Partial<Report>, stale = false) => {
		const full: Report = { state: 'waiting', files: 0, bytes: 0, ...report };
		return copy({ status: { state: full.state, stale, seen_at: '2026-12-25T10:00:00Z', copy: full } });
	};
	it('tells the progress of a run', () => {
		const state = copyState(at({ state: 'copying', pending_files: 1204, pending_bytes: 38e9, bytes_per_sec: 5e6 }));
		assert.equal(state.label, 'Copying');
		assert.equal(state.tone, 'sky');
		assert.equal(state.active, true);
		assert.equal(state.detail, '1,204 files, 38 GB left, ~2 h, 5 MB/s');
	});
	it('names every state', () => {
		assert.equal(copyState(at({ state: 'up_to_date', files: 3, bytes: 2000 })).detail, '3 files, 2 KB');
		assert.equal(copyState(at({ state: 'scanning' })).active, true);
		assert.equal(copyState(at({ state: 'error', message: 'disk full' })).detail, 'disk full');
		assert.equal(copyState(at({ state: 'error' })).tone, 'danger');
		assert.equal(copyState(copy({ paused: true, status: { state: 'copying', copy: { state: 'copying', files: 0, bytes: 0 } } })).label, 'Paused');
		assert.equal(copyState(copy()).label, 'Waiting for the device');
		assert.equal(copyState(copy({ status: { state: 'pending' } })).label, 'Waiting for the device');
		assert.equal(copyState(copy({ status: { state: 'refused', refused: 'config' } })).detail, 'Not allowed by this device’s configuration');
	});
	it('says why a run is held', () => {
		const held = copyState(at({ state: 'held', held_reason: 'too_many_deletes', held_deletes: 600, files: 1000 }));
		assert.equal(held.held, true);
		assert.equal(held.tone, 'warn');
		assert.equal(held.detail, 'This run would delete 600 of 1,000 files (60%), more than the 25% allowed.');
		assert.match(copyState(at({ state: 'held', held_reason: 'source_empty' })).detail, /empty/);
		assert.match(copyState(at({ state: 'held', held_reason: 'bucket_empty' })).detail, /bucket is empty/);
		assert.match(copyState(at({ state: 'held', held_reason: 'new_index', held_deletes: 3 })).detail, /rebuilt, and this run would delete 3 files/);
		assert.match(copyState(at({ state: 'held', held_reason: 'storage_full' })).detail, /Procy storage is full, so this copy waits/);
		assert.match(copyState(at({ state: 'held', held_reason: 'source_missing' })).detail, /missing/);
	});
	it('says when the report is from before the device went offline, and doesn’t move then', () => {
		const stale = copyState(at({ state: 'copying', pending_files: 2 }, true));
		assert.equal(stale.active, false);
		assert.equal(stale.detail, '2 files');
		assert.match(stale.note, /^The device is offline; this is its last report, from /);
		assert.equal(copyState(at({ state: 'copying' })).note, '');
	});
	it('estimates the time left', () => {
		assert.equal(etaText(0, 10), '');
		assert.equal(etaText(100, 0), '');
		assert.equal(etaText(100, 10), 'less than a minute');
		assert.equal(etaText(900, 1), '~15 min');
		assert.equal(etaText(3 * 86_400, 1), '~3 days');
	});
});

describe('cloud drives', () => {
	it('picks the first free letter from Z: down', () => {
		assert.equal(firstFreeLetter([]), 'Z:');
		assert.equal(firstFreeLetter(['Z:', 'y:', '/mnt/x']), 'X:');
		assert.equal(driveDefaults(true, ['Z:']).letter, 'Y:');
		assert.equal(driveDefaults(true).mountKind, 'letter');
		assert.equal(driveDefaults(false).mountKind, 'folder');
	});
	it('has the defaults of the design', () => {
		assert.deepEqual(driveInput({ ...driveDefaults(true), locationId: 'l1' }, true), {
			location_id: 'l1', prefix: '', mount: 'Z:', read_only: false, all_users: true, cache_max_mb: 10240, cache_min_free_mb: 1024,
			cache_age_h: 168, save_after_s: 5, fresh_s: 60,
		});
	});
	it('checks the form', () => {
		const windows = { ...driveDefaults(true), locationId: 'l1' };
		assert.deepEqual(driveProblems(windows, true), {});
		assert.ok(driveProblems({ ...windows, letter: 'C:' }, true).mount);
		assert.ok(driveProblems(windows, true, ['z:']).mount);
		assert.deepEqual(driveProblems({ ...windows, mountKind: 'folder', folder: 'D:\\Cloud' }, true), {});
		const linux = { ...driveDefaults(false), locationId: 'l1' };
		assert.ok(driveProblems(linux, false).mount);
		assert.ok(driveProblems({ ...linux, folder: '/' }, false).mount);
		assert.deepEqual(driveProblems({ ...linux, folder: '/mnt/archive' }, false), {});
		assert.ok(driveProblems({ ...linux, folder: '/mnt/archive', cacheGiB: '0' }, false).cache);
		assert.ok(driveProblems({ ...linux, folder: '/mnt/archive', keepDays: '1.5' }, false).keep);
		assert.ok(driveProblems({ ...linux, folder: '/mnt/archive', saveAfterS: '' }, false).saveAfter);
	});
	it('reads a drive back into the form', () => {
		assert.deepEqual(driveInput(driveFormOf(drive({ mount: '/mnt/archive', cache_max_mb: 1536 })), false), {
			location_id: 'l1', prefix: '', mount: '/mnt/archive', read_only: false, all_users: true, cache_max_mb: 1536, cache_min_free_mb: 1024,
			cache_age_h: 168, save_after_s: 5, fresh_s: 60,
		});
	});
	it('names drive states', () => {
		type Report = NonNullable<NonNullable<StorageDrive['status']>['drive']>;
		const s = (over: Partial<Report>) => {
			const report: Report = { state: 'mounted', cache_bytes: 0, unsaved_files: 0, unsaved_bytes: 0, ...over };
			return driveState(drive({ status: { state: report.state, drive: report } }));
		};
		assert.deepEqual([s({}).label, s({}).tone, s({}).detail], ['Mounted', 'ok', 'All saved']);
		const busy = s({ unsaved_files: 2, unsaved_bytes: 2000 });
		assert.equal(busy.active, true);
		assert.equal(busy.detail, '2 files waiting to upload (2 KB)');
		assert.equal(s({ state: 'not_mounted', message: 'WinFsp is missing' }).detail, 'WinFsp is missing');
		assert.equal(s({ state: 'not_mounted' }).tone, 'danger');
	});
});

describe('Tunnels page', () => {
	it('draws one line per device and location, the worst state winning', () => {
		const status = (state: 'up_to_date' | 'copying' | 'held') => ({ state, copy: { state, files: 0, bytes: 0 } });
		const lines = cloudLinks(
			[copy({ status: status('up_to_date') }), copy({ id: 'c2', status: status('copying') }), copy({ id: 'c3', client_id: 'd2', status: status('held') })],
			[drive({ client_id: 'd3', location_id: 'l2', status: { state: 'mounted', drive: { state: 'mounted', cache_bytes: 0, unsaved_files: 0, unsaved_bytes: 0 } } })],
		);
		assert.deepEqual(lines, [
			{ device: 'd1', location: 'l1', state: 'active' },
			{ device: 'd2', location: 'l1', state: 'error' },
			{ device: 'd3', location: 'l2', state: 'idle' },
		]);
	});
	it('lists mapped drives, cloud drives and copies by device', () => {
		const mapped = { id: 'm1', client_id: 'd2', kind: 'smb' } as Drive;
		const rows = storageRows([mapped], [copy(), copy({ id: 'c2', client_id: 'd2' })], [drive()], [location()], { d1: 'web-01', d2: 'files' });
		assert.deepEqual(rows.map(r => [r.deviceName, r.kind]), [['files', 'mapped'], ['files', 'copy'], ['web-01', 'cloud_drive'], ['web-01', 'copy']]);
		const first = rows[1]!;
		assert.equal(first.kind === 'copy' && first.location?.name, 'Archive');
		assert.equal(storageRows([], [copy({ location_id: 'gone' })], [], [location()])[0]!.kind === 'copy' && (storageRows([], [copy({ location_id: 'gone' })], [], [])[0] as { location: unknown }).location, null);
	});
	it('lists open shared storage drives by computer, after the devices\' drives on it', () => {
		const sessions = [{ id: 's1', username: 'ana@example.com', computer: 'web-01', mount: 'S:', read_only: true }, { id: 's2', username: 'bo', computer: 'alpha', mount: '/mnt/shared', read_only: false }];
		const rows = storageRows([], [copy()], [], [location()], { d1: 'web-01' }, {}, sessions, 'Team files');
		assert.deepEqual(rows.map(r => [r.deviceName, r.kind]), [['alpha', 'shared'], ['web-01', 'copy'], ['web-01', 'shared']]);
		const first = rows[0]!;
		assert.equal(first.kind === 'shared' && first.name, 'Team files');
		assert.equal(first.kind === 'shared' && first.session.username, 'bo');
		assert.equal(first.device, '');
	});
	it('names a copy\'s shared drive as the device\'s tab does', () => {
		const smb = (id: number, host: string, share: string) => ({ id, client_id: 'd1', type: 'smb', username: 'backup', settings: { host, share } }) as unknown as Credential;
		const titles = shareTitles({ d1: [smb(7, 'nas', 'scans'), { ...smb(8, 'nas', ''), type: 'ssh' } as Credential] });
		assert.deepEqual(Object.keys(titles), ['d1/7']);
		assert.match(titles['d1/7']!, /nas.scans/);
		const share = copy({ source_kind: 'share', credential_id: 7, source_path: 'Scans/2026' });
		assert.equal(shareTitleOf(titles, share), titles['d1/7']);
		assert.equal(shareTitleOf(titles, copy({ credential_id: 7 })), undefined);
		const rows = storageRows([], [share, copy({ id: 'c2', source_kind: 'share', credential_id: 9, source_path: '' })], [], [location()], {}, titles);
		assert.deepEqual(rows.map(r => r.kind === 'copy' && r.source), [`${titles['d1/7']}\\Scans\\2026`, 'Shared drive']);
	});
	it('links to the tab', () => {
		assert.equal(storageTab('a b'), '/dashboard/a%20b?tab=storage');
	});
});

describe('the server\'s shapes', () => {
	it('reads a copy as the server sends it, with empty strings for what doesn\'t apply', () => {
		const both = copyFormOf(copy({ direction: 'both', deletions: '' as never, conflicts: '' as never, credential_id: 0, window_from: '', window_to: '' }));
		assert.equal(both.deletions, 'keep');
		assert.equal(both.conflicts, 'keep_both');
		assert.equal(both.credentialId, null);
		const one = copyFormOf(copy({ direction: 'upload', deletions: 'mirror', conflicts: '' as never }));
		assert.equal(one.deletions, 'mirror');
		assert.equal(one.conflicts, 'keep_both');
		assert.match(copySummary(copy({ direction: 'both', conflicts: '' as never })), /when both changed: keep both/);
	});

	it('counts what uses a location: the server\'s list for administrators, else the visible copies and drives', () => {
		const used = [{ kind: 'drive' as const, id: 'v9', client_id: 'd9', client_name: 'files-02' }];
		const uses = locationUses(
			[location({ used_by: used }), location({ id: 'l2' }), location({ id: 'l3' })],
			[copy({ location_id: 'l2', client_name: 'web-01' }), copy({ id: 'c2', location_id: 'l1' })],
			[drive({ location_id: 'l2' })],
		);
		assert.deepEqual(uses.get('l1'), used);
		assert.deepEqual(uses.get('l2'), [
			{ kind: 'copy', id: 'c1', client_id: 'd1', client_name: 'web-01' },
			{ kind: 'drive', id: 'v1', client_id: 'd1', client_name: undefined },
		]);
		assert.deepEqual(uses.get('l3'), []);
	});
});

describe('cache size', () => {
	it('is written as the drive form shows it', () => {
		assert.equal(cacheMaxText(5 * 1024), '5 GB');
		assert.equal(cacheMaxText(1536), '1.5 GB');
	});
});

describe('storage: errors of saving a location', () => {
	it('names shared storage when it keeps a location from being add-only', () => {
		const err = { data: { errors: [{ code: 'location_in_use', title: 'the storage location is used by items that an add-only location doesn\'t allow' }], used_by: [{ kind: 'shared_storage', id: 'x' }] } };
		assert.deepEqual(usedByKinds(err), ['shared_storage']);
		assert.match(locationErrorMessage(err), /Shared storage is in this location/);
		const other = { data: { errors: [{ code: 'location_overlap', title: 'an add-only storage location can\'t share its folder' }], used_by: [{ kind: 'location', id: 'l2' }] } };
		assert.equal(locationErrorMessage(other), 'an add-only storage location can\'t share its folder');
	});
});

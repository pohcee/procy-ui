import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile } from '../utils/deviceProfiles.ts';
import {
	STORAGE_PROBLEMS, defaultProfilePrefix, parseProfileStorage, parseStorageDevices, profileCopyInput, profileCopyProblems, profileDriveInput, profileDriveProblems,
	storageDeviceName, storageDeviceState, storageInput, storageLines, storageProblemText,
} from '../utils/profileStorage.ts';
import { copyDefaults, copyFormOf, driveDefaults, driveFormOf, type CopyForm, type DriveForm } from '../utils/storage.ts';

const copy = {
	id: 'c1', location_id: 'l1', source_path: 'D:\\Exports', prefix: '{device}/Exports/', direction: 'upload', deletions: 'keep', conflicts: '', interval_s: 300,
	window_from: '', window_to: '', rate_kbps: 0, skip: ['*.tmp'], max_delete_pct: 25,
};
const drive = {
	id: 'v1', location_id: 'shared', prefix: '', mount: '', read_only: true, cache_max_mb: 10240, cache_min_free_mb: 1024, cache_age_h: 168, save_after_s: 5,
	fresh_s: 60, all_users: true,
};
const storage = parseProfileStorage({ copies: [copy, { source_path: 'no id' }], drives: [drive] });
const copyForm = (over: Partial<CopyForm> = {}): CopyForm => ({ ...copyDefaults('l1'), folder: '/srv/exports', prefix: '{device}/exports/', ...over });
const driveForm = (over: Partial<DriveForm> = {}): DriveForm => ({ ...driveDefaults(true, [], 'l1'), mountKind: 'free', prefix: '{device}/', ...over });

describe('the storage of a profile', () => {
	it('is read from the answer and sent back unchanged', () => {
		const p = parseProfile({ id: 'p', storage: { copies: [copy], drives: [drive] } })!;
		assert.equal(p.storageKnown, true);
		assert.deepEqual(storageInput(p.storage), { copies: [copy], drives: [drive] });
		const older = parseProfile({ id: 'p' })!;
		assert.deepEqual([older.storage, older.storageKnown, older.storageDevices], [{ copies: [], drives: [] }, false, []]);
	});
	it('goes through the forms unchanged', () => {
		const { conflicts: _c, window_from: _f, window_to: _t, id: _i, ...rest } = copy;
		assert.deepEqual(profileCopyInput(copyFormOf(storage.copies[0]!)), { ...rest, source_kind: 'folder' });
		const { id: _d, ...plain } = drive;
		assert.deepEqual(profileDriveInput(driveFormOf(storage.drives[0]!)), plain);
	});
	it('says how each device is', () => {
		const [c, d, bad] = parseStorageDevices([
			{ kind: 'copy', item_id: 'c1', client_id: 'd1', id: 'x', prefix: 'web-01/Exports/', problem: '', status: { state: 'pending' } },
			{ kind: 'drive', item_id: 'v1', client_id: 'd1', id: 'y', mount: 'Y:', problem: 'new_one', status: { state: 'mounted', drive: { state: 'mounted', cache_bytes: 0, unsaved_files: 0, unsaved_bytes: 0 } } },
			{ kind: 'drive', item_id: 'v1', client_id: 'd2', problem: 'no_letter' },
			{ kind: 'share', item_id: 'v1', client_id: 'd2' },
		]);
		assert.equal(storageDeviceName(c!, storage), 'D:\\Exports');
		assert.equal(storageDeviceState(c!, storage)!.label, 'Waiting for the device');
		assert.deepEqual([d!.problem, storageDeviceName(d!, storage), storageDeviceState(d!, storage)!.label], ['', 'Y:', 'Mounted']);
		assert.deepEqual([bad!.problem, storageDeviceName(bad!, storage)], ['no_letter', 'First free drive letter']);
		assert.equal(storageDeviceState({ ...c!, itemId: 'gone' }, storage), null);
		for (const p of STORAGE_PROBLEMS) assert.ok(storageProblemText(p), p);
		assert.deepEqual(storageLines(storage), ['1 copied folder: D:\\Exports', '1 cloud drive']);
		assert.deepEqual(storageLines({ copies: [], drives: [] }), []);
	});
});

describe('the forms of a profile', () => {
	it('take folders of Windows and of other systems', () => {
		assert.deepEqual(profileCopyProblems(copyForm()), {});
		assert.deepEqual(profileCopyProblems(copyForm({ folder: 'd:/Exports' })), {});
		assert.equal(profileCopyInput(copyForm({ folder: 'd:/Exports/' })).source_path, 'D:\\Exports');
		for (const folder of ['', 'exports', '\\\\nas\\files', '/srv/../etc', 'D:\\a*']) assert.ok(profileCopyProblems(copyForm({ folder })).folder, folder);
	});
	it('want a folder of its own for each device that writes', () => {
		const prefix = (p: string, over: Partial<CopyForm> = {}) => profileCopyProblems(copyForm({ prefix: p, ...over })).prefix;
		for (const ok of ['{device}', 'sites/{device}/exports']) assert.equal(prefix(ok), undefined, ok);
		for (const bad of ['', 'exports', 'x-{device}/', '{device}/{device}', `{device}/${'x'.repeat(200)}`]) assert.ok(prefix(bad), bad);
		assert.equal(prefix('exports', { direction: 'download' }), undefined);
		assert.ok(prefix('exports', { direction: 'both' }));
		assert.ok(profileDriveProblems(driveForm({ prefix: '' })).prefix);
		assert.equal(profileDriveProblems(driveForm({ prefix: '', readOnly: true })).prefix, undefined);
	});
	it('take the first free letter, a letter or a folder', () => {
		assert.deepEqual(profileDriveProblems(driveForm(), ['']), {});
		assert.equal(profileDriveInput(driveForm()).mount, '');
		assert.equal(profileDriveInput(driveForm({ mountKind: 'letter', letter: 'P:' })).mount, 'P:');
		assert.ok(profileDriveProblems(driveForm({ mountKind: 'letter', letter: 'P:' }), ['p:']).mount);
		assert.equal(profileDriveInput(driveForm({ mountKind: 'folder', folder: 'c:/Cloud' })).mount, 'C:\\Cloud');
		assert.equal(profileDriveInput(driveForm({ mountKind: 'folder', folder: '/mnt/cloud' })).mount, '/mnt/cloud');
		for (const folder of ['', 'cloud', '/', 'C:\\']) assert.ok(profileDriveProblems(driveForm({ mountKind: 'folder', folder })).mount, folder);
	});
	it('suggest where a copy goes', () => {
		assert.equal(defaultProfilePrefix('l1', 'D:\\Data\\Exports'), '{device}/Exports/');
		assert.equal(defaultProfilePrefix('shared', '/srv/exports'), 'devices/{device}/exports/');
		assert.equal(defaultProfilePrefix('l1', 'D:\\'), '{device}/d/');
		assert.equal(defaultProfilePrefix('l1', ''), '{device}/');
	});
});

describe('device profiles: backups', () => {
	const entry = { id: 'e1', name: 'Nightly', location_id: 'l1', prefix: '{device}/Nightly/', source_path: 'D:\\Backups', pattern: '*', settle_s: 600, rate_kbps: 0, skip: [], keep_weekly: 4, keep_latest: 0, alert_after_h: 192 };
	it('reads and sends them only from a server that has them', () => {
		const s = parseProfileStorage({ copies: [], drives: [], backups: [entry, { name: 'no id' }] });
		assert.deepEqual(s.backups, [entry]);
		assert.deepEqual(storageInput(s).backups, [entry]);
		assert.equal('backups' in storageInput(parseProfileStorage({ copies: [], drives: [] })), false);
		assert.deepEqual(storageLines(s), ['1 backup: Nightly']);
	});
});

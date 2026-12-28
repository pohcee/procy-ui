import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { schedulesOfDevice, type DeviceScheduleContext } from '../utils/deviceSchedules.ts';
import type { Schedule } from '../types.ts';

const schedule = (id: string, over: Record<string, unknown>) => ({ id, name: id, type: 'command', schedule: '0 3 * * *', client_ids: null, group_ids: null, tags: null, ...over }) as unknown as Schedule;
const ctx = (over: Partial<DeviceScheduleContext> = {}): DeviceScheduleContext => ({ tags: [], groups: [], backups: [], ...over });
const ids = (list: Schedule[], c: DeviceScheduleContext) => schedulesOfDevice(list, 'd1', c).map(s => s.id);

describe('the schedules of a device', () => {
	it('names the device, or a group it is in', () => {
		const list = [
			schedule('named', { client_ids: ['d0', 'd1'] }), schedule('other', { client_ids: ['d2'] }),
			schedule('group', { group_ids: ['g1'] }), schedule('otherGroup', { type: 'library', group_ids: ['g2'] }),
		];
		assert.deepEqual(ids(list, ctx({ groups: [{ id: 'g1', client_ids: ['d1'] }, { id: 'g2', client_ids: ['d2'] }] })), ['named', 'group']);
	});

	it('matches tags as the server does: any by default, all with AND', () => {
		const list = [
			schedule('any', { tags: { tags: ['a', 'x'], operator: 'OR' } }), schedule('default', { tags: { tags: ['a'] } }),
			schedule('all', { tags: { tags: ['a', 'b'], operator: 'AND' } }), schedule('notAll', { tags: { tags: ['a', 'x'], operator: 'and' } }),
			schedule('case', { tags: { tags: ['A'], operator: 'OR' } }), schedule('none', { tags: { tags: [], operator: 'AND' } }),
		];
		assert.deepEqual(ids(list, ctx({ tags: ['a', 'b'] })), ['any', 'default', 'all']);
		assert.deepEqual(ids(list, ctx({ tags: null })), []);
	});

	it('runs a backup of the device, directly or through its device profile', () => {
		const list = [
			schedule('own', { type: 'backup', backup_id: 'b1' }), schedule('details', { type: 'backup', details: { backup_id: 'b1' } }),
			schedule('profile', { type: 'backup', profile_backup_id: 'e1' }), schedule('otherProfile', { type: 'backup', profile_backup_id: 'e2' }),
			schedule('otherBackup', { type: 'backup', backup_id: 'b2' }), schedule('unknown', { type: 'backup' }),
		];
		const backups = [
			{ id: 'b1', client_id: 'd1', schedules: [] }, { id: 'b2', client_id: 'd2', schedules: [{ id: 'otherBackup', name: '', schedule: '' }, { id: 'otherProfile', name: '', schedule: '' }] },
			{ id: 'b3', client_id: 'd1', schedules: [{ id: 'profile', name: '', schedule: '' }] },
		];
		assert.deepEqual(ids(list, ctx({ backups })), ['own', 'details', 'profile']);
	});
});

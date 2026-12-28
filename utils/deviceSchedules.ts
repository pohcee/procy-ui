import type { Backup, ClientGroup, Schedule } from '~/types';

/** What decides whether a schedule reaches a device: its tags, the groups, and the backups. */
export interface DeviceScheduleContext {
	tags?: string[] | null;
	groups: Pick<ClientGroup, 'id' | 'client_ids' | 'clients_ids'>[];
	backups: Pick<Backup, 'id' | 'client_id' | 'schedules'>[];
}

/**
 * The schedules that run on a device: those that name it, one of its groups or its tags (matched as the server does),
 * and those that run one of its backups, directly or for all devices of a device profile.
 */
export const schedulesOfDevice = (schedules: Schedule[], deviceId: string, { tags, groups, backups }: DeviceScheduleContext): Schedule[] => {
	const groupIds = new Set(groups.filter(g => (g.client_ids ?? g.clients_ids ?? []).includes(deviceId)).map(g => g.id));
	const own = backups.filter(b => b.client_id === deviceId);
	const backupIds = new Set(own.map(b => b.id));
	// a backup names its schedules, also the ones that reach it through its profile
	const backupSchedules = new Set(own.flatMap(b => b.schedules.map(s => s.id)));
	return schedules.filter((s) => {
		if (s.type === 'backup') return backupSchedules.has(s.id) || backupIds.has(s.backup_id || s.details?.backup_id || '');
		if (s.client_ids?.includes(deviceId) || s.group_ids?.some(id => groupIds.has(id))) return true;
		const wanted = s.tags?.tags ?? [];
		if (!wanted.length) return false;
		const has = (tag: string) => !!tags?.includes(tag);
		return s.tags?.operator?.toUpperCase() === 'AND' ? wanted.every(has) : wanted.some(has);
	});
};

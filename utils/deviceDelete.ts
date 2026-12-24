/**
 * Deleting devices: the server only deletes offline devices, and a deleted device comes
 * back when its client connects again unless its client credentials are revoked too.
 * Pure helpers (tested in tests/deviceDelete.test.ts).
 */
import { isOnline, type DeviceLike } from './deviceList.ts';
import { t, tn } from './i18n.ts';

export function splitForDeletion<T extends DeviceLike>(devices: T[]): { deletable: T[]; online: T[] } {
	return {
		deletable: devices.filter(d => !isOnline(d)),
		online: devices.filter(d => isOnline(d)),
	};
}

/** The client credentials (client auth IDs) the devices use, each once. */
export function credentialIdsOf(devices: { client_auth_id?: string }[]): string[] {
	return [...new Set(devices.map(d => d.client_auth_id).filter((id): id is string => !!id))];
}

export interface DeletionResult {
	deleted: string[];
	failed: string[];
	revoked: string[];
	/** Credentials not revoked: still bound to other devices, or not allowed. */
	credentialsKept: string[];
}

export function deletionSummary(r: DeletionResult): { type: 'success' | 'warning' | 'error'; text: string } {
	if (!r.deleted.length) {
		return { type: 'error', text: r.failed.length === 1 ? t('Could not delete the device') : t('Could not delete the devices') };
	}
	const text = r.revoked.length
		? t('Deleted {devices} and revoked {credentials}', {
				devices: tn('{n} device', '{n} devices', r.deleted.length),
				credentials: tn('{n} credential', '{n} credentials', r.revoked.length),
			})
		: tn('Deleted {n} device', 'Deleted {n} devices', r.deleted.length);
	const problems: string[] = [];
	if (r.failed.length) problems.push(tn('{n} could not be deleted', '{n} could not be deleted', r.failed.length));
	if (r.credentialsKept.length) problems.push(tn('{n} credential kept (still used by other devices or not allowed)', '{n} credentials kept (still used by other devices or not allowed)', r.credentialsKept.length));
	if (!problems.length) return { type: 'success', text };
	return { type: 'warning', text: `${text}. ${problems.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('. ')}` };
}

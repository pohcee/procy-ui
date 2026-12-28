import { HttpFactory, HttpMethod, type CallOptions } from '~/repository/factory';
import type { Backup, BackupInput, BackupRun, BackupSet } from '~/types';
import { parseBackup, parseBackupRuns, parseBackupSets, parseBackups } from '~/utils/backups';

/**
 * Backups (capability `backups`): the newest backup of a device's folder, copied to an add-only storage location when a
 * schedule says so. Everyone reads the backups of the devices they can see; administrators change them.
 */
class BackupsModule extends HttpFactory {
	async list(options?: CallOptions): Promise<Backup[]> {
		return parseBackups((await this.call<{ data: unknown }>(HttpMethod.GET, '/api/v1/backups', undefined, options))?.data);
	}

	async get(id: string, options?: CallOptions): Promise<Backup> {
		return this.one(await this.call<{ data: unknown }>(HttpMethod.GET, this.path(id), undefined, options));
	}

	async create(input: BackupInput): Promise<Backup> {
		return this.one(await this.call<{ data: unknown }>(HttpMethod.POST, '/api/v1/backups', input));
	}

	async update(id: string, input: Partial<BackupInput>): Promise<Backup> {
		return this.one(await this.call<{ data: unknown }>(HttpMethod.PUT, this.path(id), input));
	}

	/** The sets stay in the bucket. Refused (409 backup_scheduled) while a schedule runs it. */
	async remove(id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.path(id));
	}

	/** run: now; pause and resume; accept: the newest smaller set(s), after which what isn't kept is deleted. */
	async action(id: string, action: 'run' | 'pause' | 'resume' | 'accept'): Promise<Backup> {
		return this.one(await this.call<{ data: unknown }>(HttpMethod.POST, `${this.path(id)}/${action}`));
	}

	async sets(id: string, options?: CallOptions): Promise<BackupSet[]> {
		return parseBackupSets((await this.call<{ data: unknown }>(HttpMethod.GET, `${this.path(id)}/sets`, undefined, options))?.data);
	}

	async runs(id: string, options?: CallOptions): Promise<BackupRun[]> {
		return parseBackupRuns((await this.call<{ data: unknown }>(HttpMethod.GET, `${this.path(id)}/runs`, undefined, options))?.data);
	}

	private one(response: { data: unknown } | null | undefined): Backup {
		const backup = parseBackup(response?.data);
		if (!backup) throw new Error('the server answered no backup'); // i18n-ignore
		return backup;
	}

	private path(id: string) {
		return `/api/v1/backups/${encodeURIComponent(id)}`;
	}
}

export default BackupsModule;

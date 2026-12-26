import { HttpFactory, HttpMethod, type CallOptions } from '~/repository/factory';
import type {
	SharedDeletedObject, SharedStorageInput, SharedStorageRule, SharedStorageSession, SharedStorageSettings,
} from '~/types';

const unwrap = <T>(raw: unknown): T | null => {
	if (raw && typeof raw === 'object' && !Array.isArray(raw) && 'data' in raw) return (raw as { data: T }).data ?? null;
	return (raw as T) ?? null;
};
const list = <T>(raw: unknown): T[] => {
	const v = unwrap<T[]>(raw);
	return Array.isArray(v) ? v : [];
};

/**
 * Shared storage of the organization (server API /shared-storage…): its settings and folder rules (administrators
 * change them), open drives on people's computers, and recently deleted files. A server without it answers 404.
 */
class SharedStorageModule extends HttpFactory {
	private RESOURCE = '/api/v1/shared-storage';

	async settings(options?: CallOptions): Promise<SharedStorageSettings | null> {
		return unwrap<SharedStorageSettings>(await this.call<unknown>(HttpMethod.GET, this.RESOURCE, undefined, options));
	}

	/** A change of place without `confirm` is refused with 409 confirm_place_change and what it affects. */
	async save(input: SharedStorageInput): Promise<SharedStorageSettings | null> {
		return unwrap<SharedStorageSettings>(await this.call<unknown>(HttpMethod.PUT, this.RESOURCE, input));
	}

	async rules(options?: CallOptions): Promise<SharedStorageRule[]> {
		return list<SharedStorageRule>(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/rules`, undefined, options));
	}

	/** Replaces all rules; 422 too_many_rules names a user who would get more than 10. */
	async saveRules(rules: SharedStorageRule[]): Promise<SharedStorageRule[]> {
		return list<SharedStorageRule>(await this.call<unknown>(HttpMethod.PUT, `${this.RESOURCE}/rules`, rules));
	}

	/** Administrators get everyone's open drives, others their own. */
	async sessions(options?: CallOptions): Promise<SharedStorageSession[]> {
		return list<SharedStorageSession>(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/sessions`, undefined, options));
	}

	/** Ends an open drive: no more access for it; procy unmounts at its next refresh (within 15 minutes). */
	async disconnect(id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.RESOURCE}/sessions/${encodeURIComponent(id)}`);
	}

	/** Deleted and overwritten files that can still be restored, in a folder ('' = all). */
	async deleted(folder = '', options?: CallOptions): Promise<SharedDeletedObject[]> {
		const q = folder ? `?folder=${encodeURIComponent(folder)}` : '';
		return list<SharedDeletedObject>(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/deleted${q}`, undefined, options));
	}

	async restore(name: string, generation: number | string): Promise<void> {
		await this.call(HttpMethod.POST, `${this.RESOURCE}/deleted/restore`, { name, generation });
	}
}

export default SharedStorageModule;

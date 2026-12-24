import { HttpFactory, HttpMethod } from '~/repository/factory';
import { parsePassphraseRule } from '~/utils/sshKeys';
import type { AddedSshKey, SshKey, SshKeyChange, SshKeyInput, SshKeyOverview, SshKeySummary } from '~/types';

/** Personal SSH keys (capability `ssh_keys`). No answer carries a private key. */
class SshKeysModule extends HttpFactory {
	private RESOURCE = '/api/v1/me/ssh-keys';

	/** The user's own, the default first. */
	async list(): Promise<SshKey[]> {
		return (await this.overview()).keys;
	}

	/**
	 * Also how many keys in the user's other organizations a password change in this session deletes, and whether new
	 * keys need a passphrase.
	 */
	async overview(): Promise<SshKeyOverview> {
		const response = await this.call<{ data: SshKey[] | null; meta?: { ends_with_password_change_elsewhere?: number } }>(HttpMethod.GET, this.RESOURCE);
		return {
			keys: response.data ?? [],
			endElsewhere: response.meta?.ends_with_password_change_elsewhere ?? 0,
			passphrase: parsePassphraseRule(response.meta),
		};
	}

	async create(input: SshKeyInput): Promise<AddedSshKey> {
		const response = await this.call<{ data: AddedSshKey }>(HttpMethod.POST, this.RESOURCE, input);
		return response.data;
	}

	async update(id: number, change: SshKeyChange): Promise<SshKey> {
		const response = await this.call<{ data: SshKey }>(HttpMethod.PUT, `${this.RESOURCE}/${id}`, change);
		return response.data;
	}

	async delete(id: number): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.RESOURCE}/${id}`);
	}

	// ---- Somebody else's (administrators): to see and remove only ----

	async listOf(username: string): Promise<SshKeySummary[]> {
		const response = await this.call<{ data: SshKeySummary[] | null }>(HttpMethod.GET, `/api/v1/users/${encodeURIComponent(username)}/ssh-keys`);
		return response.data ?? [];
	}

	async deleteOf(username: string, id: number): Promise<void> {
		await this.call(HttpMethod.DELETE, `/api/v1/users/${encodeURIComponent(username)}/ssh-keys/${id}`);
	}
}

export default SshKeysModule;

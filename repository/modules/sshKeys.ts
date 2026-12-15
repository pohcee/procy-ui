import { HttpFactory, HttpMethod } from '~/repository/factory';
import type { AddedSshKey, SshKey, SshKeyChange, SshKeyInput, SshKeySummary } from '~/types';

/** Personal SSH keys (capability `ssh_keys`). No answer carries a private key. */
class SshKeysModule extends HttpFactory {
	private RESOURCE = '/api/v1/me/ssh-keys';

	/** The user's own, the default first. */
	async list(): Promise<SshKey[]> {
		const response = await this.call<{ data: SshKey[] | null }>(HttpMethod.GET, this.RESOURCE);
		return response.data ?? [];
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

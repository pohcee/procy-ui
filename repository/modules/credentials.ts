import { HttpFactory, HttpMethod } from '~/repository/factory';
import type { ConvertLegacyResult, Credential, CredentialInput, SshUsername } from '~/types';

/** Saved sign-ins of a device (capability `credentials`). Lists never carry a secret. */
class CredentialsModule extends HttpFactory {
	private base(clientId: string) {
		return `/api/v1/clients/${encodeURIComponent(clientId)}`;
	}

	/** Those the user may use, the default first (permission `tunnels` or `vault`). */
	async list(clientId: string): Promise<Credential[]> {
		const response = await this.call<{ data: Credential[] | null }>(HttpMethod.GET, `${this.base(clientId)}/credentials`);
		return response.data ?? [];
	}

	async create(clientId: string, input: CredentialInput): Promise<Credential> {
		const response = await this.call<{ data: Credential }>(HttpMethod.POST, `${this.base(clientId)}/credentials`, input);
		return response.data;
	}

	async update(clientId: string, id: number, input: CredentialInput): Promise<Credential> {
		const response = await this.call<{ data: Credential }>(HttpMethod.PUT, `${this.base(clientId)}/credentials/${id}`, input);
		return response.data;
	}

	async delete(clientId: string, id: number): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.base(clientId)}/credentials/${id}`);
	}

	/** The saved password (permission `vault`, written to the audit log). Keys are never shown. */
	async reveal(clientId: string, id: number): Promise<string> {
		const response = await this.call<{ data: { password: string } }>(HttpMethod.POST, `${this.base(clientId)}/credentials/${id}/reveal`);
		return response.data.password;
	}

	/** The username SSH signs in with: the default credential's, else the device's ssh-user entry. */
	async sshUsername(clientId: string): Promise<SshUsername> {
		const response = await this.call<{ data: SshUsername }>(HttpMethod.GET, `${this.base(clientId)}/ssh-username`);
		return response.data;
	}

	/** Moves a device's ssh-user and ssh-pass entries to a credential; a dry run only says what would happen. */
	async convertLegacy(clientId: string, dryRun: boolean): Promise<ConvertLegacyResult> {
		const response = await this.call<{ data: ConvertLegacyResult }>(
			HttpMethod.POST,
			'/api/v1/credentials/convert-legacy',
			{ client_id: clientId, dry_run: dryRun },
		);
		return response.data;
	}
}

export default CredentialsModule;

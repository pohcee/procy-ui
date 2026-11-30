import { HttpFactory } from '~/repository/factory';
import type { APITokenPayload, APITokenResponse, APITokensResponse, UserPayload, User, UserListResponse, UserSessionResponse } from '~/types';

class UsersModule extends HttpFactory {
	private RESOURCE = '/api/v1/users';

	public async getAll(): Promise<User[]> {
		const response = await this.call<UserListResponse>(
			'GET',
			`${this.RESOURCE}?page[limit]=20&page[offset]=0`,
			undefined,
		);
		return response.data;
	}

	public async getSessions(username: string): Promise<UserSessionResponse> {
		return this.call<UserSessionResponse>(
			'GET',
			`${this.RESOURCE}/${username}/sessions`,
			undefined,
		);
	}

	public async deleteSessionForUser(username: string, session_id: number): Promise<never> {
		return this.call(
			'DELETE',
			`${this.RESOURCE}/${username}/sessions/${session_id}`,
			undefined,
		);
	}

	public async deleteSessions(username: string): Promise<never> {
		return this.call(
			'DELETE',
			`${this.RESOURCE}/${username}/sessions`,
			undefined,
		);
	}

	public async create(user: UserPayload): Promise<User> {
		return this.call(
			'POST',
			`${this.RESOURCE}`,
			{
				...user,
			},
		);
	}

	public async update(user: Partial<UserPayload>, user_id: string): Promise<User> {
		return this.call(
			'PUT',
			`${this.RESOURCE}/${user_id}`,
			{
				...user,
			},
		);
	}

	/** Unpins the user's Google account (its next Google sign-in links one again). */
	// ---- A service account's API tokens (administrators; Postgres servers) ----

	public async tokens(username: string): Promise<APITokensResponse> {
		return this.call<APITokensResponse>('GET', `${this.RESOURCE}/${encodeURIComponent(username)}/tokens`, undefined);
	}

	public async createToken(username: string, payload: APITokenPayload): Promise<APITokenResponse> {
		return this.call<APITokenResponse>('POST', `${this.RESOURCE}/${encodeURIComponent(username)}/tokens`, payload);
	}

	public async updateToken(username: string, payload: APITokenPayload): Promise<APITokenResponse> {
		return this.call<APITokenResponse>('PUT', `${this.RESOURCE}/${encodeURIComponent(username)}/tokens/${encodeURIComponent(payload.prefix ?? '')}`, payload);
	}

	public async deleteToken(username: string, prefix: string): Promise<void> {
		await this.call('DELETE', `${this.RESOURCE}/${encodeURIComponent(username)}/tokens/${encodeURIComponent(prefix)}`, undefined);
	}

	public async unlinkOidc(username: string): Promise<void> {
		await this.call('DELETE', `${this.RESOURCE}/${encodeURIComponent(username)}/oidc-identity`, undefined);
	}

	public async delete(user_id: string): Promise<void> {
		return this.call(
			'DELETE',
			`${this.RESOURCE}/${user_id}`,
			undefined,
		);
	}
}
export default UsersModule;

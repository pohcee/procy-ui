import { HttpFactory, HttpMethod, type CallOptions } from '~/repository/factory';
import { httpStatusOf } from '~/utils/apiStatus';
import { parseOidcIdentities, type OidcIdentity } from '~/utils/oidc';
import type { APITokenPayload, APITokenResponse, APITokensResponse, IpResponse, Profile, ProfileResponse, TotP } from '~/types';

class ProfileModule extends HttpFactory {
	private RESOURCE = '/api/v1/me';

	async get(options?: CallOptions): Promise<Profile> {
		const response = await this.call<ProfileResponse>(
			'GET',
			`${this.RESOURCE}`,
			undefined,
			options,
		);
		return response.data;
	}

	async updateProfile(payload: { username?: string; two_fa_send_to?: string; password?: string; old_password?: string }): Promise<void> {
		await this.call(
			HttpMethod.PUT,
			`${this.RESOURCE}`,
			payload,
		);
	}

	/**
	 * GET /me/oidc-identities: the sign-in identities linked to this login, one per provider; null on an older server
	 * (404/405), which has only `oidc_linked`.
	 */
	async oidcIdentities(): Promise<OidcIdentity[] | null> {
		try {
			return parseOidcIdentities(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/oidc-identities`, undefined));
		}
		catch (e) {
			const status = httpStatusOf(e);
			if (status === 404 || status === 405) return null;
			throw e;
		}
	}

	/**
	 * POST /me/oidc-connect { provider, return_to }: starts connecting another provider to this account; answered with
	 * { data: { url } }, a path of the API to send the browser to (connectStartHref) in this tab. Its answer sets a
	 * browser-binding cookie, which …/pending and …/finish need: all three send cookies (`credentials: 'include'`), also
	 * when the API is on another origin. 403 `reauth_required`: the session isn't a recent sign-in on the website.
	 */
	async oidcConnect(provider: string, returnTo: string): Promise<unknown> {
		return this.call<unknown>(HttpMethod.POST, `${this.RESOURCE}/oidc-connect`, { provider, return_to: returnTo }, { credentials: 'include' });
	}

	/**
	 * POST /me/oidc-connect/pending { code }: which provider account the connection would add, answered with { data: {
	 * provider, provider_label, provider_type, account, display_name, email, tenant } }. Connects nothing: only
	 * …/finish does, after the person agreed.
	 */
	async oidcConnectPending(code: string): Promise<unknown> {
		return this.call<unknown>(HttpMethod.POST, `${this.RESOURCE}/oidc-connect/pending`, { code }, { credentials: 'include' });
	}

	/** POST /me/oidc-connect/finish { code }: links the identity the provider confirmed; answered with { data: identity }. */
	async oidcConnectFinish(code: string): Promise<unknown> {
		return this.call<unknown>(HttpMethod.POST, `${this.RESOURCE}/oidc-connect/finish`, { code }, { credentials: 'include' });
	}

	/** PUT /me/sign-in { method }: how the user signs in (`oidc` needs a linked identity of a provider). */
	async setSignIn(method: 'both' | 'password' | 'oidc'): Promise<void> {
		await this.call(HttpMethod.PUT, `${this.RESOURCE}/sign-in`, { method });
	}

	/**
	 * DELETE /me/password: the account then signs in with a provider only, in every organization. Needs a session that
	 * signed in with a provider (403) and a linked provider account (409); 404/405 on older servers.
	 */
	async removePassword(): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.RESOURCE}/password`, undefined);
	}

	async getTotP(): Promise<TotP> {
		return this.call<TotP>(
			HttpMethod.GET,
			`${this.RESOURCE}/totp-secret`,
			undefined,
		);
	}

	async createTotP(): Promise<TotP> {
		return this.call<TotP>(
			HttpMethod.POST,
			`${this.RESOURCE}/totp-secret`,
			undefined,
		);
	}

	async deleteTotP(): Promise<void> {
		await this.call(
			HttpMethod.DELETE,
			`${this.RESOURCE}/totp-secret`,
			undefined,
		);
	}

	async apiTokens(): Promise<APITokensResponse> {
		return this.call<APITokensResponse>(
			'GET',
			`${this.RESOURCE}/tokens`,
			undefined,
		);
	}

	async create(payload: APITokenPayload): Promise<APITokenResponse> {
		return this.call<APITokenResponse>(
			HttpMethod.POST,
			`${this.RESOURCE}/tokens`,
			payload,
		);
	}

	async update(payload: APITokenPayload): Promise<APITokenResponse> {
		return this.call<APITokenResponse>(
			HttpMethod.PUT,
			`${this.RESOURCE}/tokens/${payload.prefix}`,
			payload,
		);
	}

	async delete(tokenPrefix: string): Promise<never> {
		return this.call(
			HttpMethod.DELETE,
			`${this.RESOURCE}/tokens/${tokenPrefix}`,
			undefined,
		);
	}

	async ip(): Promise<IpResponse> {
		return this.call<IpResponse>(
			HttpMethod.GET,
			`${this.RESOURCE}/ip`,
			undefined,
		);
	}
}

export default ProfileModule;

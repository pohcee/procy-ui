import type { FetchOptions } from 'ofetch';
import { HttpFactory } from '~/repository/factory';
import type { ApiLoginResponse, AuthProviderResponse, ILoginInput } from '~/types';

/**
 * The organization picked at login, for users of several organizations: the query parameter `organization` of
 * /login. (/verify-2fa takes the organization from its token and ignores the parameter.)
 */
const orgParam = (credentials: ILoginInput) => (credentials.organization ? `&organization=${encodeURIComponent(credentials.organization)}` : '');

class AuthModule extends HttpFactory {
	private RESOURCE = '/api/v1/login';

	async login(credentials: ILoginInput): Promise<ApiLoginResponse> {
		const query = `?token-lifetime=${credentials.remember_me}${orgParam(credentials)}`;
		if (credentials.new_password) {
			// An expired password is replaced with POST /login { username, password, new_password }.
			return this.call<ApiLoginResponse>('POST', `${this.RESOURCE}${query}`, {
				username: credentials.username,
				password: credentials.password,
				new_password: credentials.new_password,
			}, { headers: { 'Content-Type': 'application/json' } });
		}
		const token = btoa(`${credentials.username}:${credentials.password}`);
		const fetchOptions: FetchOptions<'json'> = {
			headers: {
				'Authorization': `Basic ${token}`,
				'Content-Type': 'application/json',
			},
			// Although it is a GET, each one sends a 2FA code or counts as a bad attempt.
			retry: false,
		};
		return this.call<ApiLoginResponse>(
			'GET',
			`${this.RESOURCE}${query}`,
			undefined,
			fetchOptions,
		);
	}

	async provider(): Promise<AuthProviderResponse> {
		return this.call<AuthProviderResponse>(
			'GET',
			'/api/v1/auth/provider',
			undefined,
		);
	}

	/**
	 * Exchanges the one-time sign-in code of a sign-in with a provider (POST /oidc/token): answered like POST /login. A user
	 * of several organizations sends the same code again with the one picked.
	 */
	async oidcToken(code: string, organization?: string, lifetime?: string | null): Promise<unknown> {
		const query = lifetime ? `?token-lifetime=${encodeURIComponent(lifetime)}` : '';
		// credentials: the browser-binding cookie of the sign-in (set by the API on /api/v1/oidc) must go along,
		// also when the API is on another origin
		return this.call<unknown>('POST', `/api/v1/oidc/token${query}`, organization ? { code, organization } : { code }, {
			headers: { 'Content-Type': 'application/json' },
			credentials: 'include',
		});
	}

	/**
	 * Confirms the email address of a sign-in or signup with a provider that didn't vouch for it (POST /oidc/confirm
	 * { token, code }): answered with { data: { location } }. The browser-binding cookie must go along, as for
	 * POST /oidc/token.
	 */
	async oidcConfirm(token: string, code: string): Promise<unknown> {
		return this.call<unknown>('POST', '/api/v1/oidc/confirm', { token, code }, {
			headers: { 'Content-Type': 'application/json' },
			credentials: 'include',
		});
	}

	/**
	 * Who a confirmation token's sign-in is (POST /oidc/confirm/info { token }): answered with { data: { provider,
	 * provider_label, provider_type, account, display_name, tenant, email, needs_email, expires_at } }, or 410
	 * `confirmation_expired`. The code page shows only this, never the fragment's text. The browser-binding cookie
	 * must go along, as for POST /oidc/confirm.
	 */
	async oidcConfirmInfo(token: string): Promise<unknown> {
		return this.call<unknown>('POST', '/api/v1/oidc/confirm/info', { token }, {
			headers: { 'Content-Type': 'application/json' },
			credentials: 'include',
		});
	}

	/**
	 * The provider sent no email address: sends a code to the address the person typed (POST /oidc/confirm/email
	 * { token, email }), answered with { data: { email } }. The address is confirmed only by the code.
	 */
	async oidcConfirmEmail(token: string, email: string): Promise<unknown> {
		return this.call<unknown>('POST', '/api/v1/oidc/confirm/email', { token, email }, {
			headers: { 'Content-Type': 'application/json' },
			credentials: 'include',
		});
	}

	async logout(token: string): Promise<void> {
		const fetchOptions: FetchOptions<'json'> = {
			headers: {
				'Authorization': `Bearer ${token}`,
				'Content-Type': 'application/json',
			},
		};
		return this.call<undefined>(
			'DELETE',
			'/api/v1/logout',
			undefined,
			fetchOptions,
		);
	}

	async verify2fa(credentials: ILoginInput, token: string, twofaToken: string): Promise<ApiLoginResponse> {
		const fetchOptions: FetchOptions<'json'> = {
			headers: {
				'Authorization': `Bearer ${token}`,
				'Content-Type': 'application/json',
			},
		};
		return this.call<ApiLoginResponse>(
			'POST',
			`/api/v1/verify-2fa?token-lifetime=${credentials.remember_me}${orgParam(credentials)}`,
			{
				username: credentials.username,
				token: twofaToken,
			},
			fetchOptions,
		);
	}
}

export default AuthModule;

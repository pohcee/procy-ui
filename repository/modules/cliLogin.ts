import { HttpFactory } from '~/repository/factory';
import { parseCliLogin, type CliLoginRequest } from '~/utils/cliLogin';

const enc = encodeURIComponent;

/**
 * `procy login` sign-in requests (pohcee/procy#27), answered by a signed-in user on /cli-login. Session only: an
 * API token gets 403.
 *   GET  /cli-login/{user_code}          → { user_code, client_name, ip, user_agent, created_at, expires_at, state }
 *   POST /cli-login/{user_code}/approve  signs the CLI in as this login, in the session's organization
 *   POST /cli-login/{user_code}/deny
 */
class CliLoginModule extends HttpFactory {
	/** The request, or null when the answer isn't one. Unknown or expired codes are errors (404) from the server. */
	async get(userCode: string): Promise<CliLoginRequest | null> {
		return parseCliLogin(await this.call<unknown>('GET', `/api/v1/cli-login/${enc(userCode)}`));
	}

	async approve(userCode: string): Promise<void> {
		await this.call('POST', `/api/v1/cli-login/${enc(userCode)}/approve`);
	}

	async deny(userCode: string): Promise<void> {
		await this.call('POST', `/api/v1/cli-login/${enc(userCode)}/deny`);
	}
}

export default CliLoginModule;

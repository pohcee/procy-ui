/**
 * The password step of the Install client dialog. Pairing needs the credential's password, which the UI knows only
 * right after creating the credential (or on a standalone server, which lists passwords). A server on Postgres
 * stores it only as a hash, so for an existing credential the dialog offers a new one instead
 * (POST /api/v1/clients-auth/{id}/password; see the server's OpenAPI paths/clients-auth_{client_auth_id}_password.yaml).
 * Pure helpers, tested in tests/installPassword.test.ts.
 */
import { apiErrorCode } from './billing.ts';
import { apiErrorMessage } from './apiError.ts';
import { t } from './i18n.ts';

/** 'pair' requests the pairing code with the known password; 'offer-new-password' asks for a new password first. */
export type InstallPasswordStep = 'pair' | 'offer-new-password';

/** What the dialog does with a credential whose password is password (empty or missing: not known). */
export const installPasswordStep = (password?: string | null): InstallPasswordStep =>
	password ? 'pair' : 'offer-new-password';

/** The new password of a POST /clients-auth/{id}/password response ({ data: { id, password } }). */
export const newPasswordOf = (response: unknown): string => {
	const password = (response as { data?: { password?: unknown } } | null)?.data?.password;
	if (typeof password !== 'string' || password === '') {
		throw new Error('The server did not return a new password.');
	}
	return password;
};

/** Why a new password could not be set, for the dialog. */
export const newPasswordErrorMessage = (err: unknown): string => {
	const e = err as { status?: number; statusCode?: number } | null;
	const code = apiErrorCode(err);
	if (code === 'ERR_CODE_CLIENT_AUTH_NOT_FOUND' || e?.status === 404 || e?.statusCode === 404) {
		return t('This device credential no longer exists.');
	}
	if (code === 'ERR_CODE_CLIENT_AUTH_PASSWORD_NOT_SUPPORTED' || code === 'ERR_CODE_CLIENT_AUTH_RO'
		|| code === 'ERR_CODE_CLIENT_AUTH_SINGLE') {
		return t('This server does not allow changing client passwords.');
	}
	return t('Could not generate a new password: {error}', { error: apiErrorMessage(err) });
};

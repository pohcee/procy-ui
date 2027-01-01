/**
 * `procy login` (pohcee/procy#27): the CLI asks the server for a sign-in request and shows a short code; the user
 * opens /cli-login?code=ABCD-EFGH here, signed in, and approves or denies it. Server routes (session only):
 *   GET  /api/v1/cli-login/{user_code}         → { user_code, client_name, ip, user_agent, created_at, expires_at, state, same_ip }
 *   POST /api/v1/cli-login/{user_code}/approve
 *   POST /api/v1/cli-login/{user_code}/deny
 * Pure functions, tested in tests/cliLogin.test.ts.
 */

import { isAccessRequestPath } from './accessRequests.ts';
import { isConnectPath } from './connectSession.ts';
import { CONNECT_APPLICATION_PATH, isConnectApplicationPath, keepApplicationRequest } from './directApplication.ts';
import { t } from './i18n.ts';

export const CLI_LOGIN_PATH = '/cli-login';

/** Code length without the dash. */
const CODE_LEN = 8;

export type CliLoginState = 'pending' | 'approved' | 'denied' | 'expired';

export interface CliLoginRequest {
	userCode: string;
	clientName: string;
	ip: string;
	userAgent: string;
	createdAt: string;
	expiresAt: string;
	state: CliLoginState;
	/**
	 * The CLI asked from the same IP address as this browser. Only an explicit true counts: otherwise the code may
	 * have been sent by someone else (device-code phishing), so the user must type the code from their terminal.
	 */
	sameIp: boolean;
}

const STATES: readonly CliLoginState[] = ['pending', 'approved', 'denied', 'expired'];

/** The letters and digits of a typed or pasted code, upper case, at most 8. */
const codeChars = (raw: unknown): string =>
	(typeof raw === 'string' ? raw : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);

/** A complete code as the server shows it ("ABCD-EFGH"), else null (too short, not a string). */
export const normalizeUserCode = (raw: unknown): string | null => {
	const v = Array.isArray(raw) ? raw[0] : raw;
	const chars = (typeof v === 'string' ? v : '').toUpperCase().replace(/[^A-Z0-9]/g, '');
	if (chars.length !== CODE_LEN) return null;
	return `${chars.slice(0, 4)}-${chars.slice(4)}`;
};

/** The code field while typing: upper case, letters and digits only, the dash after the first four. */
export const formatCodeInput = (raw: string): string => {
	const chars = codeChars(raw);
	return chars.length > 4 ? `${chars.slice(0, 4)}-${chars.slice(4)}` : chars;
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The sign-in request of GET /cli-login/{code} (`{...}` or `{ data: {...} }`), or null when it isn't one. */
export const parseCliLogin = (raw: unknown): CliLoginRequest | null => {
	const outer = raw && typeof raw === 'object' ? raw as Record<string, unknown> : null;
	const o = outer && outer.data && typeof outer.data === 'object' ? outer.data as Record<string, unknown> : outer;
	if (!o) return null;
	const userCode = str(o.user_code);
	if (!userCode) return null;
	const state = STATES.includes(o.state as CliLoginState) ? o.state as CliLoginState : 'pending';
	return {
		userCode,
		clientName: str(o.client_name),
		ip: str(o.ip),
		userAgent: str(o.user_agent),
		createdAt: str(o.created_at),
		expiresAt: str(o.expires_at),
		state,
		sameIp: o.same_ip === true,
	};
};

/** Whether the user must type the code from their terminal before approving (not from the same IP address). */
export const needsTypedCode = (req: Pick<CliLoginRequest, 'sameIp'>): boolean => req.sameIp !== true;

/** Whether a typed code is the request's code (any case, dash or spaces optional). */
export const typedCodeMatches = (typed: string, userCode: string): boolean => {
	const code = normalizeUserCode(typed);
	return code !== null && code === normalizeUserCode(userCode);
};

/** Whether a request has expired by its `expires_at` (the server's state may not say so yet). */
export const isExpired = (req: Pick<CliLoginRequest, 'state' | 'expiresAt'>, now = Date.now()): boolean => {
	if (req.state === 'expired') return true;
	const at = Date.parse(req.expiresAt);
	return !Number.isNaN(at) && at <= now;
};

/** Why a request can no longer be answered (approved, denied, expired), or null while it is pending. */
export const closedMessage = (req: Pick<CliLoginRequest, 'state' | 'expiresAt'>, now = Date.now()): { title: string; text: string } | null => {
	if (req.state === 'approved') {
		return { title: t('Already approved'), text: t('This sign-in request was already approved. To sign in again, run procy login again.') };
	}
	if (req.state === 'denied') {
		return { title: t('Already denied'), text: t('This sign-in request was denied. To sign in, run procy login again.') };
	}
	if (isExpired(req, now)) {
		return { title: t('This code has expired'), text: t('Sign-in codes are valid for a few minutes. Run procy login again for a new code.') };
	}
	return null;
};

/** A clear message for a failed request (load, approve or deny) by HTTP status. */
export const cliLoginErrorMessage = (status: number | undefined, serverMessage = ''): string => {
	if (status === 404) return t('There is no sign-in request with this code. Check the code the CLI shows, or run procy login again for a new one.');
	if (status === 410) return t('This code has expired. Run procy login again for a new code.');
	if (status === 409) return serverMessage || t('This sign-in request was already answered. Run procy login again to sign in.');
	if (status === 429) return t('Too many attempts. Wait a few minutes, then try again.');
	if (status === 403) return serverMessage || t('This session can’t approve CLI sign-ins. Sign in to the web interface again, then retry.');
	if (status === 400) return serverMessage || t('This code isn’t valid. Check the code the CLI shows.');
	if (status === undefined) return t('Couldn’t reach the server. Check your connection and try again.');
	return serverMessage || t('Something went wrong. Please try again.');
};

/** Whether a path is the CLI sign-in page (any case, trailing slash, query or fragment). */
export const isCliLoginPath = (path: string): boolean =>
	(path.split(/[?#]/)[0] || '').replace(/\/+$/, '').toLowerCase() === CLI_LOGIN_PATH;

/**
 * Where a signed-out visitor of `fullPath` signs in: the CLI sign-in page comes back to itself with its code
 * (`/auth?next=/cli-login?code=…`, which sign-in with a provider passes on as `return_to`), and so does a terminal
 * (`/connect/<device>`), and an access request that an email links to (`/access-requests/<id>`); any other page,
 * the sign-in page. What an application asks for is too long for an address that goes through the provider: it waits in
 * this tab (pages/connect-application.vue).
 */
export const signInPathFor = (fullPath: string): string => {
	if (isConnectApplicationPath(fullPath)) {
		keepApplicationRequest(new URLSearchParams(fullPath.split('?')[1]?.split('#')[0]).get('request'));
		return `/auth?${new URLSearchParams({ next: CONNECT_APPLICATION_PATH }).toString()}`;
	}
	if (!isCliLoginPath(fullPath) && !isConnectPath(fullPath) && !isAccessRequestPath(fullPath)) return '/auth';
	return `/auth?${new URLSearchParams({ next: fullPath }).toString()}`;
};

/** A timestamp for the page ("12 Dec 2026, 14:03:12"), or the raw value when it isn't one. */
export const formatRequestTime = (iso: string, locale?: string): string => {
	const at = Date.parse(iso);
	if (Number.isNaN(at)) return iso;
	return new Date(at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'medium' });
};

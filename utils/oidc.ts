/**
 * Sign in with Google, Microsoft or another OpenID Connect provider (OpenID Connect, see the server's docs/…/oidc.md): the provider info of GET /auth/provider,
 * the browser navigation to the server's login URL, the fragment the server's callback sends to /auth/oidc, the
 * exchange of its one-time sign-in code (POST /oidc/token, answered like POST /login) and the per-user and
 * per-organization sign-in policy. Pure functions, tested in tests/oidc.test.ts and tests/signInProviders.test.ts.
 *
 * Servers before the list of providers describe one provider (`oidc.button_label`, `oidc.login_url`) and say
 * "Google" everywhere: the UI then shows that one button and the same texts as before.
 */
import { intlLocale, language, t } from './i18n.ts';
import { loginNeedsOrgChoice, type OrgRef } from './membership.ts';
import { safeNext, signupOrgParam, validateSignup } from './signup.ts';

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? v as Record<string, unknown> : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

// ---- Provider and login link ----

export const DEFAULT_OIDC_LOGIN_URL = '/api/v1/oidc/login';
export const DEFAULT_OIDC_BUTTON_LABEL = 'Sign in with Google'; // i18n-ignore: shown through shownButtonLabel

export interface OidcProvider {
	buttonLabel: string;
	/** A path on the API server (`/api/v1/oidc/login`). */
	loginUrl: string;
}

/** The `oidc` part of GET /auth/provider ({ data: { oidc } }), or null when sign-in with a provider is off; the first provider of newer servers. */
export const parseOidcProvider = (raw: unknown): OidcProvider | null => {
	const root = obj(raw);
	const o = obj(obj(root?.data)?.oidc) ?? obj(root?.oidc);
	if (!o || o.enabled !== true) return null;
	const label = str(o.button_label).trim();
	const url = str(o.login_url).trim();
	// Only a path of the API server: never navigate to another host named by the response.
	const loginUrl = url.startsWith('/') && !url.startsWith('//') && !url.includes('\\') ? url : DEFAULT_OIDC_LOGIN_URL;
	return { buttonLabel: label || DEFAULT_OIDC_BUTTON_LABEL, loginUrl };
};

export type OidcProviderType = 'google' | 'microsoft' | 'generic';

/** One sign-in provider of GET /auth/provider → oidc.providers. */
export interface OidcProviderEntry {
	/** The provider's id (`[a-z0-9-]{1,32}`); '' for the one provider of an older server. */
	id: string;
	type: OidcProviderType;
	buttonLabel: string;
	/** A path on the API server (`/api/v1/oidc/login?provider=<id>`). */
	loginUrl: string;
}

/** Used when no provider is known (the list didn't load). */
export const SSO_FALLBACK_NAME = 'single sign-on';

const PROVIDER_ID = /^[a-z0-9-]{1,32}$/;

/** A provider id as the server writes it, else ''. Never trusted beyond looking a provider up in the list. */
export const providerIdParam = (v: unknown): string => {
	const s = str(v).trim();
	return PROVIDER_ID.test(s) ? s : '';
};

/** Only a path of the API server: never navigate to another host named by a response. */
const apiPathOr = (v: unknown, fallback: string): string => {
	const u = str(v).trim();
	return u.startsWith('/') && !u.startsWith('//') && !u.includes('\\') ? u : fallback;
};

/** Kept in English in the parsed entries; shownButtonLabel translates them where they are shown. */
const DEFAULT_BUTTON_LABELS: Record<OidcProviderType, string> = {
	google: DEFAULT_OIDC_BUTTON_LABEL,
	microsoft: 'Sign in with Microsoft', // i18n-ignore: shown through shownButtonLabel
	generic: 'Sign in with single sign-on', // i18n-ignore: shown through shownButtonLabel
};

/** A button's label as shown: our own default labels in the current language, a server's label as it is. */
export const shownButtonLabel = (label: string): string => {
	if (label === DEFAULT_BUTTON_LABELS.google) return t('Sign in with Google');
	if (label === DEFAULT_BUTTON_LABELS.microsoft) return t('Sign in with Microsoft');
	if (label === DEFAULT_BUTTON_LABELS.generic) return t('Sign in with single sign-on');
	return label;
};

/** A provider's name in a sentence: "single sign-on" (SSO_FALLBACK_NAME, which stays English for comparisons) in the current language. */
export const shownProviderName = (name: string): string => (name === SSO_FALLBACK_NAME ? t('single sign-on') : name);

const providerType = (v: unknown): OidcProviderType => (v === 'google' || v === 'microsoft' ? v : 'generic');

/**
 * The sign-in providers of GET /auth/provider, in the server's order (the first is the default one). An older
 * server sends no `providers`: its one provider becomes a single entry with id '' and type google, which shows
 * exactly the button and texts of before. Empty when sign-in with a provider is off.
 */
export const parseOidcProviders = (raw: unknown): OidcProviderEntry[] => {
	const root = obj(raw);
	const o = obj(obj(root?.data)?.oidc) ?? obj(root?.oidc);
	if (!o || o.enabled !== true) return [];
	const list = Array.isArray(o.providers) ? o.providers : [];
	const out: OidcProviderEntry[] = [];
	for (const item of list) {
		const p = obj(item);
		const id = providerIdParam(p?.id);
		if (!p || !id || out.some(x => x.id === id)) continue;
		const type = providerType(p.type);
		out.push({
			id,
			type,
			buttonLabel: str(p.button_label).trim() || DEFAULT_BUTTON_LABELS[type],
			loginUrl: apiPathOr(p.login_url, `${DEFAULT_OIDC_LOGIN_URL}?provider=${id}`),
		});
	}
	if (out.length > 0) return out;
	const legacy = parseOidcProvider(raw);
	return legacy ? [{ id: '', type: 'google', buttonLabel: legacy.buttonLabel, loginUrl: legacy.loginUrl }] : [];
};

/** A short label: "Sign in with Okta" → "Okta". */
export const shortProviderLabel = (label: string): string =>
	label.trim().replace(/^(sign in|sign up|log in|login|continue)\s+with\s+/i, '').trim();

/** The provider's name in texts: "Google", "Microsoft", or a generic provider's label ("Okta"). */
export const providerName = (p: OidcProviderEntry | null | undefined): string => {
	if (!p) return SSO_FALLBACK_NAME;
	if (p.type === 'google') return 'Google';
	if (p.type === 'microsoft') return 'Microsoft';
	return shortProviderLabel(p.buttonLabel) || SSO_FALLBACK_NAME;
};

/**
 * The provider with this id; with no id (older servers and sessions name none), the first one (the server's default);
 * else null. An id that isn't in the list never stands for the first provider: it reads "single sign-on".
 */
export const providerById = (list: readonly OidcProviderEntry[], id: string | null | undefined): OidcProviderEntry | null =>
	(id ? list.find(p => p.id === id) : list[0]) ?? null;

/** The name of the provider with this id (no id: the first one's), else "single sign-on". */
export const providerNameFor = (list: readonly OidcProviderEntry[], id: string | null | undefined): string =>
	providerName(providerById(list, id));

/** "A", "A or B", "A, B or C" (in another language, its own way of listing). */
export const joinOr = (names: readonly string[]): string => {
	if (names.length <= 1) return names[0] ?? '';
	if (language() !== 'en') return new Intl.ListFormat(intlLocale(), { type: 'disjunction' }).format(names);
	return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
};

const uniqueNames = (list: readonly OidcProviderEntry[]): string[] => [...new Set(list.map(providerName))];

/** Every provider's name joined with "or" ("Google or Microsoft"), else "single sign-on" (in the current language: shown only, never compared; see ssoNamed). */
export const ssoNames = (list: readonly OidcProviderEntry[]): string => shownProviderName(joinOr(uniqueNames(list)) || SSO_FALLBACK_NAME);

/** Whether ssoNames names providers (else it is the "single sign-on" fallback). */
export const ssoNamed = (list: readonly OidcProviderEntry[]): boolean => uniqueNames(list).length > 0;

/** The one provider's name when only one is configured, else "single sign-on" (for sign-in method labels). */
export const ssoName = (list: readonly OidcProviderEntry[]): string => {
	const names = uniqueNames(list);
	return names.length === 1 ? names[0]! : SSO_FALLBACK_NAME;
};

/** The sign-in form's note when a password sign-in was refused because the account signs in with a provider. */
export const oidcRequiredMessage = (list: readonly OidcProviderEntry[]): string =>
	list.length > 1
		? t('This account signs in with {names}. Use one of the buttons above.', { names: ssoNames(list) })
		: t('This account signs in with {names}. Use the button above.', { names: ssoNames(list) });

/** "Sign in with Google or Microsoft": what the providers' buttons do, together. */
export const signInWithText = (list: readonly OidcProviderEntry[]): string => {
	return ssoNamed(list) ? t('Sign in with {names}', { names: ssoNames(list) }) : t('Sign in with single sign-on');
};

/** Where the app goes after signing in when nothing else is asked for. */
export const DEFAULT_RETURN_TO = '/dashboard';

/**
 * A `return_to` path that is safe to navigate to: relative, starting with a single "/" (no scheme, host, `//`
 * or backslash), not the sign-in pages themselves; else the default.
 */
export const safeReturnTo = (value: unknown): string => {
	const v = safeNext(value);
	if (!v || /^\/auth\/oidc\/?(\?|#|$)/i.test(v)) return DEFAULT_RETURN_TO;
	return v;
};

/**
 * The full-page URL that starts a sign-in: the API base (`apiBaseUrl()`, joined like the API client's
 * baseURL, so a base with a path such as /rport/ keeps it) + the provider's login URL + `?return_to=`.
 */
export const oidcLoginHref = (apiBase: URL | string, loginUrl: string, returnTo: unknown): string => {
	const url = apiUrl(apiBase, loginUrl);
	url.searchParams.set('return_to', safeReturnTo(returnTo));
	return url.toString();
};

/** The API base joined with a path of the API server (which may carry a query, such as `?provider=`). */
const apiUrl = (apiBase: URL | string, path: string): URL => {
	const base = new URL(String(apiBase));
	return new URL(`${base.pathname.replace(/\/+$/, '')}${path.startsWith('/') ? '' : '/'}${path}`, base.origin);
};

// ---- Microsoft: an administrator must approve Procy in the organization's tenant ----

export const ADMIN_CONSENT_PATH = '/api/v1/oidc/admin-consent';

/**
 * The Microsoft provider an approval link is for: the one the fragment names, or the only Microsoft provider
 * when the fragment names none. Only providers of GET /auth/provider, never anything else from the fragment.
 */
export const adminConsentProvider = (list: readonly OidcProviderEntry[], fragmentProvider: string): OidcProviderEntry | null => {
	const microsoft = list.filter(p => p.type === 'microsoft' && p.id);
	if (fragmentProvider) return microsoft.find(p => p.id === fragmentProvider) ?? null;
	return microsoft.length === 1 ? microsoft[0]! : null;
};

/**
 * The link a person forwards to their IT administrator: the server's admin consent route for this Microsoft
 * provider (it redirects to Microsoft). Null for any other provider.
 */
export const adminConsentHref = (apiBase: URL | string, provider: OidcProviderEntry | null, signup = false): string | null => {
	if (!provider || provider.type !== 'microsoft' || !providerIdParam(provider.id)) return null;
	const url = apiUrl(apiBase, ADMIN_CONSENT_PATH);
	url.searchParams.set('provider', provider.id);
	// from the signup page: the approval returns there, where the person continues
	if (signup) url.searchParams.set('signup', '1');
	return url.toString();
};

// ---- The callback's fragment (/auth/oidc#…) ----

/**
 * The provider didn't vouch for the email address (`#confirm=<token>`): the server sends a code to it, or the person
 * types an address first. Only the token is read: anyone can craft this fragment, so the provider, the account and
 * the address the page shows (and whether it asks for an address) come from POST /oidc/confirm/info. The token goes
 * only into the bodies of POST /oidc/confirm/info, /oidc/confirm/email and /oidc/confirm. `organizationName`: what
 * a signup's form is filled with again on "Start again" ('' else), never shown as confirmed.
 */
export interface OidcConfirmFragment {
	kind: 'confirm';
	token: string;
	organizationName: string;
}

const confirmFragment = (params: URLSearchParams): OidcConfirmFragment | null => {
	const token = params.get('confirm')?.trim();
	if (!token) return null;
	return { kind: 'confirm', token, organizationName: signupOrgParam(params.get('organization_name')) };
};

/** Where a connection started from the profile goes back to by default. */
export const CONNECT_RETURN_TO = '/profile';

/**
 * `provider`: the provider's id ('' from an older server, or when malformed); only for looking it up in the list. A
 * confirmation has none: its provider comes from the server.
 */
export type OidcFragment
	= | { kind: 'code'; code: string; returnTo: string; provider: string }
		| { kind: 'error'; reason: string; description: string; provider: string }
		| { kind: 'admin_consent'; granted: boolean; provider: string }
		| OidcConfirmFragment
		/** Back from connecting another provider to the signed-in account: never a sign-in. */
		| { kind: 'connect'; code: string; provider: string; returnTo: string }
		/** A connection that failed (`#error=…&connect=1`). */
		| { kind: 'connect_error'; reason: string; description: string; provider: string }
		| { kind: 'none' };

/**
 * Reads `#code=…&return_to=…`, `#error=…&error_description=…` (`&connect=1` for a connection),
 * `#admin_consent=granted|failed`, `#confirm=<token>` or `#connect=<code>&return_to=…`, each with `&provider=<id>`
 * from newer servers (the leading "#" optional). A connection is only shown for review: nothing here finishes it.
 */
export const parseOidcFragment = (hash: string): OidcFragment => {
	const params = new URLSearchParams((hash ?? '').replace(/^#/, ''));
	const provider = providerIdParam(params.get('provider'));
	const error = params.get('error')?.trim();
	if (error) {
		const description = (params.get('error_description') ?? '').trim();
		return { kind: params.get('connect') === '1' ? 'connect_error' : 'error', reason: error, description, provider };
	}
	const code = params.get('code')?.trim();
	if (code) return { kind: 'code', code, returnTo: safeReturnTo(params.get('return_to')), provider };
	const confirm = confirmFragment(params);
	if (confirm) return confirm;
	const connect = params.get('connect')?.trim();
	if (connect) {
		const rt = safeNext(params.get('return_to'));
		return { kind: 'connect', code: connect, provider, returnTo: rt ? safeReturnTo(rt) : CONNECT_RETURN_TO };
	}
	const consent = params.get('admin_consent');
	if (consent !== null) return { kind: 'admin_consent', granted: consent.trim() === 'granted', provider };
	return { kind: 'none' };
};

/**
 * Messages of the reasons only Microsoft sends, shared by sign-in and signup (`signup`: the way out is signing up with
 * an email address, else signing in with a password). `n` is the provider's name as shown.
 */
const microsoftMessages = (n: string, signup: boolean): Record<string, string> => ({
	unverified_domain: signup
		? t('{provider} didn’t confirm that your organization verified the domain of your email address, so it can’t be used here. Ask your IT administrator to verify the domain in Microsoft Entra or to give your account a verified email address, or sign up with your email address.', { provider: n })
		: t('{provider} didn’t confirm that your organization verified the domain of your email address, so it can’t be used here. Ask your IT administrator to verify the domain in Microsoft Entra or to give your account a verified email address, or sign in with your password.', { provider: n }),
	personal_account: t('Personal {provider} accounts aren’t accepted. Use your work or school account.', { provider: n }),
	admin_consent_required: t('Your organization’s administrator must approve Procy in Microsoft Entra before you can use {provider} here.', { provider: n }),
	operator_provider: t('Platform operators can’t sign in with {provider}. Use the sign-in allowed for operators.', { provider: n }),
	wrong_tenant: signup
		? t('This server accepts {provider} accounts of one organization only, and yours is another one. Use an account of that organization, or sign up with your email address.', { provider: n })
		: t('This server accepts {provider} accounts of one organization only, and yours is another one. Use an account of that organization, or sign in with your password.', { provider: n }),
	unknown_provider: t('This sign-in option isn’t offered here any more. Reload the page and try again.'),
});

/** Messages of the email confirmation and account connection reasons, shared by sign-in and signup. */
const confirmMessages = (n: string, signup: boolean): Record<string, string> => ({
	email_confirmation_unavailable: signup
		? t('{provider} didn’t confirm your email address, and this server can’t send email to confirm it. Ask an administrator of this server.', { provider: n })
		: t('{provider} didn’t confirm your email address, and this server can’t send email to confirm it. Sign in with your password, or ask an administrator.', { provider: n }),
	confirmation_limited: t('Too many confirmation codes were asked for. Please try again later.'),
	confirmation_failed: t('The code wasn’t confirmed. Please start again.'),
	other_provider: t('This account already signs in another way. Sign in that way, then add your {provider} account under Ways to sign in in your profile.', { provider: n }),
	reauth_required: t('For your security, sign in again before connecting an account.'),
	connect_mismatch: t('This account connection was started in another browser session. Start it again from your profile.'),
	email_required: signup
		? t('{provider} didn’t send an email address for this account, and this server can’t send email to confirm one. Ask an administrator of this server.', { provider: n })
		: t('{provider} didn’t send an email address for this account, and this server can’t send email to confirm one. Sign in with your password, or ask an administrator.', { provider: n }),
	invalid_email: t('The email address wasn’t accepted. Please start again and use your work address.'),
});

/**
 * Only these show the server's description: `other_provider` names the account's current way of signing in,
 * `email_required` says why no address could be confirmed.
 */
const SHOWN_DESCRIPTION = new Set(['other_provider', 'email_required']);

const withDescription = (reason: string, message: string, description: string): string => {
	if (!SHOWN_DESCRIPTION.has(reason)) return message;
	const d = description.replace(/\s+/g, ' ').trim().slice(0, 300);
	return d ? `${message} ${d}` : message;
};

/** `name`: the provider's name (SSO_FALLBACK_NAME for none). */
const errorMessages = (name: string): Record<string, string> => {
	const n = shownProviderName(name);
	return {
		access_denied: t('Signing in with {provider} was canceled.', { provider: n }),
		invalid_state: t('This sign-in attempt expired or was started in another browser. Please try again.'),
		email_unverified: t('The email address of your {provider} account is not verified. Verify it with {provider}, then try again.', { provider: n }),
		domain_not_allowed: t('Accounts of this email domain can’t sign in to this server with {provider}.', { provider: n }),
		unknown_account: t('There is no account for the email address of your {provider} account. Ask an administrator to add you, or sign in with your password.', { provider: n }),
		account_mismatch: t('This account is linked to a different {provider} account. Sign in with that one, or ask an administrator to unlink it.', { provider: n }),
		oidc_not_allowed: t('Signing in with {provider} isn’t allowed for this account. Sign in with your password.', { provider: n }),
		ambiguous_account: t('Several accounts match the email address of your {provider} account. Ask an administrator.', { provider: n }),
		// Only Google sends this one.
		unmanaged_email: t('Google doesn’t manage the email address of this Google account, so it can’t be linked. Use a Gmail or Google Workspace account, or sign in with your password.'),
		server_error: t('The server couldn’t complete signing in with {provider}. Please try again later.', { provider: n }),
		...microsoftMessages(n, false),
		...confirmMessages(n, false),
	};
};

/** A sign-in with the provider failed for no known reason. */
export const oidcFailedMessage = (providerLabel: string): string =>
	t('Signing in with {provider} failed. Please try again.', { provider: shownProviderName(providerLabel) });

/**
 * A readable message for the `error` reason of the callback, else a generic one; `providerLabel` is the name of
 * the provider (providerNameFor). The free-text description of the fragment is never shown (anyone can craft a
 * link to this page with any text in it), except for `other_provider`, as plain text.
 */
export const oidcErrorMessage = (reason: string, description = '', providerLabel = SSO_FALLBACK_NAME): string => {
	const m = errorMessages(providerLabel)[reason];
	return m ? withDescription(reason, m, description) : oidcFailedMessage(providerLabel);
};

const connectErrorMessages = (name: string): Record<string, string> => {
	const n = shownProviderName(name);
	return {
		access_denied: t('Connecting your {provider} account was canceled.', { provider: n }),
		invalid_state: t('This account connection expired or was started in another browser. Start it again from your profile.'),
		account_mismatch: t('This {provider} account already opens another Procy user, or this user has a {provider} account already. Nothing was changed.', { provider: n }),
		already_linked: t('Your account already has a {provider} account connected.', { provider: n }),
		connect_expired: t('The account connection took too long and expired. Start it again from your profile.'),
		server_error: t('The server couldn’t connect your {provider} account. Please try again later.', { provider: n }),
	};
};

/** Connecting a provider's account failed for no known reason. */
const connectFailedMessage = (providerLabel: string): string =>
	t('Connecting your {provider} account didn’t work. Please try again from your profile.', { provider: shownProviderName(providerLabel) });

/** A readable message for a failed connection (`#error=…&connect=1`); the description is never shown. */
export const oidcConnectErrorMessage = (reason: string, _description = '', providerLabel = SSO_FALLBACK_NAME): string =>
	connectErrorMessages(providerLabel)[reason]
	|| (reason !== 'other_provider' ? errorMessages(providerLabel)[reason] : '')
	|| connectFailedMessage(providerLabel);

// ---- Signing up with a provider (GET /oidc/signup?organization=, ending at /auth/signup/google#…) ----

/** The full-page URL that starts a signup with a provider: the API base + the signup URL + `?organization=`. */
export const googleSignupHref = (apiBase: URL | string, signupUrl: string, organization: string): string => {
	const base = new URL(String(apiBase));
	const path = `${base.pathname.replace(/\/+$/, '')}${signupUrl.startsWith('/') ? '' : '/'}${signupUrl}`;
	const url = new URL(path, base.origin);
	url.searchParams.set('organization', organization.trim());
	return url.toString();
};

/** `provider`: the provider's id ('' from an older server); only for looking it up in the list. */
export type GoogleSignupFragment
	= | { kind: 'awaiting_approval'; organizationName: string; email: string; provider: string }
		| { kind: 'completed'; organization: string; organizationName: string; email: string; provider: string }
		/** `organizationName`: what the person typed, to fill the form again. */
		| { kind: 'error'; reason: string; description: string; provider: string; organizationName: string }
		| OidcConfirmFragment
		/** A Microsoft administrator's approval, started from the signup page. */
		| { kind: 'admin_consent'; granted: boolean; provider: string; organizationName: string }
		| { kind: 'none' };

/**
 * Reads the fragment the server's callback sends a Google signup to: `status=awaiting_approval&organization_name=&email=`,
 * `status=completed&organization=&organization_name=&email=`, `confirm=<token>` or `error=…&error_description=…`
 * (the "#" optional).
 */
export const parseGoogleSignupFragment = (hash: string): GoogleSignupFragment => {
	const params = new URLSearchParams((hash ?? '').replace(/^#/, ''));
	const get = (k: string) => (params.get(k) ?? '').trim();
	const provider = providerIdParam(get('provider'));
	const error = get('error');
	const organizationName = signupOrgParam(get('organization_name'));
	if (error) return { kind: 'error', reason: error, description: get('error_description'), provider, organizationName };
	const confirm = confirmFragment(params);
	if (confirm) return confirm;
	if (params.has('admin_consent')) return { kind: 'admin_consent', granted: get('admin_consent') === 'granted', provider, organizationName };
	const status = get('status');
	if (status === 'awaiting_approval') return { kind: 'awaiting_approval', organizationName: get('organization_name'), email: get('email'), provider };
	if (status === 'completed') {
		return { kind: 'completed', organization: get('organization'), organizationName: get('organization_name') || get('organization'), email: get('email'), provider };
	}
	return { kind: 'none' };
};

const signupErrorMessages = (name: string): Record<string, string> => {
	const n = shownProviderName(name);
	return {
		access_denied: t('Signing in with {provider} was canceled, so nothing was created. You can try again or sign up with your email address.', { provider: n }),
		invalid_state: t('This signup attempt expired or was started in another browser. Please start again.'),
		email_unverified: t('The email address of your {provider} account is not verified. Verify it with {provider}, or sign up with your email address.', { provider: n }),
		domain_not_allowed: t('Accounts of this email domain can’t sign up here with {provider}. Sign up with your email address instead.', { provider: n }),
		// Only Google sends this one.
		unmanaged_email: t('Google doesn’t manage the email address of this Google account. Use a Gmail or Google Workspace account, or sign up with your email address.'),
		account_exists: t('This address has an account already. Sign in instead.'),
		rate_limited: t('Too many signups from here today. Try again tomorrow.'),
		invalid: t('The organization name wasn’t accepted. Choose another name and try again.'),
		domain_refused: t('Signups from this email domain aren’t accepted. Use another address, or write to support.'),
		server_error: t('The server couldn’t finish the signup. Please try again later.'),
		...microsoftMessages(n, true),
		...confirmMessages(n, true),
	};
};

/**
 * A readable message for the reason of a failed signup with a provider (`providerLabel`: its name; the free-text
 * description is never shown, except for `other_provider`).
 */
export const googleSignupErrorMessage = (reason: string, description = '', providerLabel = 'Google'): string => {
	const m = signupErrorMessages(providerLabel)[reason];
	return m ? withDescription(reason, m, description) : t('The signup with {provider} didn’t work. Please try again, or sign up with your email address.', { provider: shownProviderName(providerLabel) });
};

// ---- Confirming the email address with a code (POST /oidc/confirm) ----

// The texts of the code page name the account that asks: utils/oidcAccount.ts.

/** Whether a typed address looks like one (the server checks it). */
export const typedEmailReady = (v: string): boolean => !validateSignup({ email: v ?? '', organization: 'x' }).email;

/** The code as typed, without spaces or dashes. */
export const normalizeConfirmCode = (v: string): string => (v ?? '').replace(/[\s-]/g, '');

/** Whether the typed code can be sent: 4 to 12 digits. */
export const confirmCodeReady = (v: string): boolean => /^\d{4,12}$/.test(normalizeConfirmCode(v));

/** `value` as an absolute URL of the same origin as `current` (scheme, host and port), else null. */
export const sameOriginUrl = (value: unknown, current: string): string | null => {
	const v = str(value).trim();
	if (!v) return null;
	try {
		const here = new URL(current);
		const url = new URL(v, here);
		if (url.origin !== here.origin || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;
		return url.toString();
	}
	catch {
		return null;
	}
};

/** POST /oidc/confirm → { data: { location } }: where to go (same origin as `current` only), else null. */
export const confirmLocation = (raw: unknown, current: string): string | null => {
	const data = obj(obj(raw)?.data) ?? obj(raw);
	return sameOriginUrl(data?.location, current);
};

/** The first error of an API error answer (ofetch's error `.data`). */
export const firstApiError = (e: unknown): { code: string; title: string; detail: string } => {
	const errors = obj(obj(e)?.data)?.errors;
	const first = obj(Array.isArray(errors) ? errors[0] : null);
	return { code: str(first?.code), title: str(first?.title), detail: str(first?.detail) };
};

/** retry: a wrong code, try again; restart: start the sign-in or signup again; failed: anything else. */
export type ConfirmFailure = { kind: 'retry' | 'restart' | 'failed'; message: string };

/** What a refused POST /oidc/confirm means; `title` of a wrong code says how many attempts are left. */
export const confirmFailure = (status: number | undefined, code: string, title: string): ConfirmFailure => {
	if (status === 400 && code === 'invalid_code') return { kind: 'retry', message: title.trim() ? t('That code isn’t right. {detail}', { detail: title.trim() }) : t('That code isn’t right.') };
	if (status === 410) return { kind: 'restart', message: t('The code expired. Start again to get a new one.') };
	if (status === 429) return { kind: 'restart', message: t('Too many tries. Start again later to get a new code.') };
	return { kind: 'failed', message: t('The address couldn’t be confirmed. Please try again later.') };
};

/** What a refused POST /oidc/confirm/email means. */
export const confirmEmailFailure = (status: number | undefined, code: string, title: string): ConfirmFailure => {
	if (status === 400 && code === 'invalid_email') return { kind: 'retry', message: title.trim() ? t('That address can’t be used. {detail}', { detail: title.trim() }) : t('That address can’t be used.') };
	if (status === 410 || status === 429) return confirmFailure(status, code, '');
	return { kind: 'failed', message: t('The code couldn’t be sent. Please try again later.') };
};

// ---- Connecting another provider to the signed-in account (POST /me/oidc-connect, …/finish) ----

/** The configured providers (of newer servers: with an id) the account has no identity of yet. */
export const connectableProviders = (list: readonly OidcProviderEntry[], identities: readonly OidcIdentity[]): OidcProviderEntry[] =>
	list.filter(p => p.id && !identities.some(i => i.provider === p.id));

/** POST /me/oidc-connect → { data: { url } }, a path of the API: the absolute URL to go to, else null. */
export const connectStartHref = (apiBase: URL | string, raw: unknown): string | null => {
	const data = obj(obj(raw)?.data) ?? obj(raw);
	const path = apiPathOr(data?.url, '');
	return path ? apiUrl(apiBase, path).toString() : null;
};

/** POST /me/oidc-connect, …/pending or …/finish refused for a session that isn't a recent sign-in on this website. */
export const reauthConnectMessage = (): string => t('For your security, sign in again on this website, then connect the account from your profile.');

export type ConnectStartFailure = { kind: 'unsupported' } | { kind: 'reauth'; message: string } | { kind: 'failed'; message: string };

/** A refused POST /me/oidc-connect; 404/405 without an error code: an older server, which can't connect. */
export const connectStartFailure = (status: number | undefined, code: string, providerLabel: string): ConnectStartFailure => {
	if ((status === 404 || status === 405) && !code) return { kind: 'unsupported' };
	// Also for a session of `procy login` or from before an upgrade: only a recent sign-in on the website connects.
	const n = shownProviderName(providerLabel);
	if (status === 403 && code === 'reauth_required') return { kind: 'reauth', message: reauthConnectMessage() };
	if (status === 409 && code === 'already_linked') return { kind: 'failed', message: t('Your account already has a {provider} account connected.', { provider: n }) };
	if (status === 404) return { kind: 'failed', message: t('{provider} isn’t offered here any more. Reload the page.', { provider: n }) };
	return { kind: 'failed', message: t('Connecting your {provider} account didn’t work. Please try again later.', { provider: n }) };
};

/** POST /me/oidc-connect/finish → { data: identity }. */
export const parseConnectedIdentity = (raw: unknown): OidcIdentity | null => {
	const data = obj(obj(raw)?.data);
	return data ? parseOidcIdentities([data])[0] ?? null : null;
};

export const connectedMessage = (providerLabel: string, email: string): string =>
	email
		? t('Connected {provider} ({email})', { provider: shownProviderName(providerLabel), email })
		: t('Connected {provider}', { provider: shownProviderName(providerLabel) });

/** A refused POST /me/oidc-connect/finish. */
export const connectFinishErrorMessage = (status: number | undefined, code: string, providerLabel: string): string => {
	if (status === 403 && code === 'connect_mismatch') return oidcConnectErrorMessage('connect_mismatch', '', providerLabel);
	if (status === 410) return oidcConnectErrorMessage('connect_expired', '', providerLabel);
	if (status === 409 && code === 'account_mismatch') return oidcConnectErrorMessage('account_mismatch', '', providerLabel);
	return connectFailedMessage(providerLabel);
};

// ---- Exchanging the sign-in code (POST /oidc/token) ----

export type OidcTokenOutcome
	= | { kind: 'signed-in'; token: string }
		| { kind: 'choose-org'; organizations: OrgRef[] }
		| { kind: 'failed'; message: string };

/**
 * What a POST /oidc/token answer means; it answers like POST /login ({ data: { token, organizations? } }). An
 * account of several organizations that named none gets a list to pick from (then the same code is sent again
 * with `organization`). There is no 2FA step after a sign-in with a provider.
 */
export const oidcTokenOutcome = (raw: unknown, organizationSent = false): OidcTokenOutcome => {
	const data = obj(obj(raw)?.data) ?? obj(raw);
	const token = str(data?.token);
	if (!organizationSent && !token) {
		const orgs = loginNeedsOrgChoice(data);
		if (orgs) return { kind: 'choose-org', organizations: orgs };
	}
	if (token) return { kind: 'signed-in', token };
	return { kind: 'failed', message: t('The server didn’t start a session. Please try again.') };
};

/** The message for a refused POST /oidc/token: 401 is an expired or used code, 403 the server's reason. */
export const oidcTokenErrorMessage = (status: number | undefined, serverMessage: string): string => {
	if (status === 401) return t('The sign-in link expired. Please sign in again.');
	if (status === 403) return serverMessage || t('This way of signing in isn’t allowed for this account here.');
	return serverMessage || t('An error occurred. Please try again later.');
};

/** POST /login (or /verify-2fa) refused a password sign-in: this account signs in with a provider. */
export const isOidcRequiredError = (status: number | undefined, code: unknown): boolean =>
	status === 403 && code === 'oidc_required';

/** The note of a refused password sign-in when the providers aren't known. */
export const oidcRequiredFallbackMessage = (): string => t('This account signs in with single sign-on.');

/** The "remember me" choice survives the round trip to the provider in the tab's session storage. */
export const OIDC_LIFETIME_KEY = 'orp2_oidc_lifetime';

/** A session lifetime in seconds (a positive integer as text), else null. */
export const lifetimeParam = (value: unknown): string | null =>
	typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) ? value : null;

// ---- Sign-in policy ----

/** `service`: a service account, which never signs in and uses API tokens its administrators manage. */
export type SignInMethod = 'both' | 'password' | 'oidc' | 'service';
export const SIGN_IN_METHODS: SignInMethod[] = ['both', 'password', 'oidc', 'service'];
/** The methods a person picks for themselves (PUT /me/sign-in): an administrator makes a service account. */
export type OwnSignInMethod = Exclude<SignInMethod, 'service'>;
export const OWN_SIGN_IN_METHODS: OwnSignInMethod[] = ['both', 'password', 'oidc'];

/** A `sign_in` value of the API, or null when absent or unknown (standalone servers omit it). */
export const parseSignIn = (v: unknown): SignInMethod | null =>
	(SIGN_IN_METHODS as unknown[]).includes(v) ? v as SignInMethod : null;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A sign-in method's label; `sso` names the providers (ssoName: "Google" when only Google is configured, else
 * "single sign-on").
 */
export const signInLabel = (method: unknown, sso = 'Google'): string => {
	switch (parseSignIn(method)) {
		case 'both': return sso === SSO_FALLBACK_NAME ? t('Password and single sign-on') : t('Password and {provider}', { provider: sso });
		case 'password': return t('Password only');
		case 'oidc': return sso === SSO_FALLBACK_NAME ? t('Single sign-on only') : t('{provider} only', { provider: capitalize(sso) });
		case 'service': return t('Service account (API tokens)');
		default: return '';
	}
};

/** How the current session signed in (GET /me → auth_method); `providerLabel`: the name of its provider. */
export const authMethodLabel = (method: unknown, providerLabel = 'Google'): string =>
	method === 'oidc' ? shownProviderName(providerLabel) : method === 'password' ? t('Password') : '';

/** The platform operators' organization: its members sign in with a provider only. */
export const SYSTEM_ORG = '_system';

export const isSystemOrg = (orgId: string | null | undefined, operator = false): boolean => operator || orgId === SYSTEM_ORG;

/** Whether a password belongs to the account at all (the password fields are shown). */
export const passwordAllowed = (opts: { signIn?: SignInMethod | null; systemOrg?: boolean; orgRequiresOidc?: boolean }): boolean =>
	!opts.systemOrg && !opts.orgRequiresOidc && opts.signIn !== 'oidc' && opts.signIn !== 'service';

/**
 * Whether the profile offers to remove the account's password (DELETE /me/password): only where there is one and a
 * provider account is linked; `sign-in-first` when this session signed in with the password, which the server refuses.
 */
export type RemovePasswordOffer = 'none' | 'sign-in-first' | 'ready';

export const removePasswordOffer = (opts: { hasPassword?: boolean; linked?: boolean; authMethod?: string }): RemovePasswordOffer => {
	if (opts.hasPassword !== true) return 'none';
	if (opts.authMethod === 'oidc') return 'ready';
	return opts.linked ? 'sign-in-first' : 'none';
};

/** Whether a member is a service account (its `sign_in`). */
export const isServiceAccount = (signIn: unknown): boolean => signIn === 'service';

/** A service account's name: any login without spaces, at most 200 characters. Null when acceptable. */
export const serviceAccountNameError = (name: string): string | null => {
	const v = name.trim();
	if (!v) return t('Enter a name, such as ci-rollout.');
	if (/\s/.test(v)) return t('A name has no spaces.');
	if (v.length > 200) return t('At most 200 characters.');
	return null;
};

/** GET /organization/sign-in → { require_oidc, oidc_enabled, providers } ({ data: … } or bare), or null. */
export interface OrgSignIn {
	requireOidc: boolean;
	oidcEnabled: boolean;
	/** The configured providers' labels ("Google", "Microsoft"); [] from older servers. */
	providers: string[];
}

export const parseOrgSignIn = (raw: unknown): OrgSignIn | null => {
	const o = obj(obj(raw)?.data) ?? obj(raw);
	if (!o || typeof o.require_oidc !== 'boolean') return null;
	const providers = Array.isArray(o.providers) ? o.providers.map(str).map(shortProviderLabel).filter(Boolean) : [];
	return { requireOidc: o.require_oidc, oidcEnabled: o.oidc_enabled === true, providers };
};

/**
 * The names an organization's "require sign-in with a provider" setting is about: the labels of GET
 * /organization/sign-in, else (older servers) those of the sign-in providers ("Google").
 */
const orgProviderNames = (orgLabels: readonly string[]): string => joinOr([...new Set(orgLabels.map(shortProviderLabel).filter(Boolean))]);

/** Shown only (translated "single sign-on" when nothing is known): compare with requiredProvidersNamed. */
export const requiredProviderNames = (orgLabels: readonly string[], list: readonly OidcProviderEntry[]): string =>
	orgProviderNames(orgLabels) || ssoNames(list);

/** Whether requiredProviderNames names providers (else it is the "single sign-on" fallback). */
export const requiredProvidersNamed = (orgLabels: readonly string[], list: readonly OidcProviderEntry[]): boolean =>
	!!orgProviderNames(orgLabels) || ssoNamed(list);

/** "Require Google or Microsoft sign-in" (or "Require single sign-on" when nothing is known). */
export const requireOidcTitle = (orgLabels: readonly string[], list: readonly OidcProviderEntry[]): string =>
	requiredProvidersNamed(orgLabels, list) ? t('Require {names} sign-in', { names: requiredProviderNames(orgLabels, list) }) : t('Require single sign-on');

// ---- Linked sign-in identities (GET /users/{id}/oidc-identities, GET /me/oidc-identities) ----

export interface OidcIdentity {
	/** The provider's id; '' when that provider is no longer configured. */
	provider: string;
	providerLabel: string;
	email: string;
	linkedAt: string;
	lastLoginAt: string;
}

export const parseOidcIdentities = (raw: unknown): OidcIdentity[] => {
	const r = obj(raw);
	const list = Array.isArray(raw) ? raw : Array.isArray(r?.data) ? r.data as unknown[] : [];
	return list.flatMap((item) => {
		const o = obj(item);
		if (!o) return [];
		// provider '' (a provider no longer configured): still listed, by its label; it can't be unlinked on its own.
		const provider = providerIdParam(o.provider);
		return [{
			provider,
			providerLabel: shortProviderLabel(str(o.provider_label)) || provider || SSO_FALLBACK_NAME,
			email: str(o.email),
			linkedAt: str(o.linked_at),
			lastLoginAt: str(o.last_login_at),
		}];
	});
};

/** "A", "A and B", "A, B and C" (in another language, its own way of listing). */
const joinAnd = (names: readonly string[]): string => {
	if (names.length <= 1) return names[0] ?? '';
	if (language() !== 'en') return new Intl.ListFormat(intlLocale(), { type: 'conjunction' }).format(names);
	return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

/**
 * Which providers a member has linked ("Google and Microsoft linked"), from their identities; one organization can
 * have members of different providers, so never one name for everyone. None: "Single sign-on (not linked yet)".
 */
export const linkedProvidersLabel = (identities: readonly OidcIdentity[]): string => {
	const names = [...new Set(identities.map(i => i.providerLabel).filter(Boolean))];
	return names.length ? t('{names} linked', { names: joinAnd(names.map(shownProviderName)) }) : t('Single sign-on (not linked yet)');
};

/**
 * The same label from the provider ids GET /users sends per member (`oidc_providers`, newer servers): no request
 * per member. Ids the list doesn't know are left out.
 */
export const linkedProviderIdsLabel = (list: readonly OidcProviderEntry[], ids: readonly string[]): string => {
	const names = [...new Set(ids.map(id => list.find(p => p.id === id)).filter(p => !!p).map(p => providerName(p)))];
	return names.length ? t('{names} linked', { names: joinAnd(names.map(shownProviderName)) }) : t('Sign-in linked');
};

/** "Google or Microsoft sign-in", or "single sign-on" when no provider is known (`names`: ssoNames). */
export const ssoSignInPhrase = (names: string): string =>
	(names === SSO_FALLBACK_NAME || names === shownProviderName(SSO_FALLBACK_NAME) ? shownProviderName(SSO_FALLBACK_NAME) : t('{names} sign-in', { names }));

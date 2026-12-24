/**
 * The provider account behind an emailed confirmation code (POST /oidc/confirm/info) and behind a connection started
 * from the profile (POST /me/oidc-connect/pending), and what the pages say about it. Both come back to this site with
 * a fragment anyone can craft, so the pages show only what the server answers about the token or code, and a
 * connection is finished only by the person's click (POST /me/oidc-connect/finish). The values are the provider's:
 * shown as plain text (never HTML), on one line. Tested in tests/oidcAccount.test.ts.
 */
import { httpStatusOf } from './apiStatus.ts';
import { t } from './i18n.ts';
import {
	connectFinishErrorMessage, firstApiError, parseConnectedIdentity, reauthConnectMessage, shownProviderName, SSO_FALLBACK_NAME,
	type ConfirmFailure, type OidcIdentity, type OidcProviderType,
} from './oidc.ts';

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? v as Record<string, unknown> : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** At most this many characters of one value of the provider. */
const MAX_SHOWN = 200;

/**
 * A value of the provider as one line of plain text: without control and bidirectional formatting characters (which
 * could make one name look like another), with runs of white space as one space, cut at MAX_SHOWN characters.
 */
export const shownText = (v: unknown): string => {
	const s = str(v)
		.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return s.length > MAX_SHOWN ? `${s.slice(0, MAX_SHOWN)}…` : s;
};

/** At most this many characters of the name an account gives itself (the server's oidc.MaxDisplayName). */
const MAX_NAME = 64;

/**
 * The name an account gives itself, as the pages quote it: plain text, no double quote of its own (so it can't close
 * the quotes and pass for an address or a tenant), at most MAX_NAME characters, the last one "…" when cut.
 */
export const shownName = (v: unknown): string => {
	const chars = [...shownText(v).replace(/"/g, '\'')];
	return chars.length > MAX_NAME ? `${chars.slice(0, MAX_NAME - 1).join('').trimEnd()}…` : chars.join('');
};

const TYPE_NAMES: Record<OidcProviderType, string> = { google: 'Google', microsoft: 'Microsoft', generic: SSO_FALLBACK_NAME };

/** The provider account a server answer describes. `account`, `displayName`, `tenant`, `email` may be ''. */
export interface ProviderAccount {
	provider: string;
	providerLabel: string;
	providerType: OidcProviderType;
	/** The account's sign-in name or address at the provider. */
	account: string;
	displayName: string;
	/** Microsoft's tenant id. */
	tenant: string;
	email: string;
}

export interface ConfirmInfo extends ProviderAccount {
	/** The person types an address first (POST /oidc/confirm/email). */
	needsEmail: boolean;
	expiresAt: string;
}

const providerAccount = (data: Record<string, unknown>): ProviderAccount => {
	const t = str(data.provider_type);
	const providerType: OidcProviderType = t === 'google' || t === 'microsoft' ? t : 'generic';
	return {
		provider: shownText(data.provider),
		providerLabel: shownText(data.provider_label) || TYPE_NAMES[providerType],
		providerType,
		account: shownText(data.account),
		displayName: shownText(data.display_name),
		tenant: shownText(data.tenant),
		email: shownText(data.email),
	};
};

/** POST /oidc/confirm/info → { data: { provider, provider_label, provider_type, account, display_name, tenant, email, needs_email, expires_at } }. */
export const parseConfirmInfo = (raw: unknown): ConfirmInfo | null => {
	const data = obj(obj(raw)?.data);
	if (!data) return null;
	return { ...providerAccount(data), needsEmail: data.needs_email === true, expiresAt: str(data.expires_at) };
};

/** POST /me/oidc-connect/pending → { data: { provider, provider_label, provider_type, account, display_name, email, tenant } }. */
export const parsePendingConnect = (raw: unknown): ProviderAccount | null => {
	const data = obj(obj(raw)?.data);
	return data ? providerAccount(data) : null;
};

/** Whether the page asks for an address first: the server says so, or knows none. */
export const confirmStep = (info: ConfirmInfo): 'email' | 'code' => (info.needsEmail || !info.email ? 'email' : 'code');

const article = (word: string): string => (/^[aeiou]/i.test(word) ? 'an' : 'a');

/** The phrase with the account's tenant, when there is one. */
const withTenant = (phrase: string, a: ProviderAccount): string => {
	const tenant = shownText(a.tenant);
	if (!tenant) return phrase;
	return a.providerType === 'microsoft'
		? t('{account}, Microsoft tenant {tenant}', { account: phrase, tenant })
		: t('{account}, tenant {tenant}', { account: phrase, tenant });
};

/**
 * "Microsoft account ann@contoso.com (named "Ann Lee"), Microsoft tenant …", or "a Microsoft account without an email
 * address" when the provider named no account. `name`: what names the account ('' for none). The name the account
 * gives itself is quoted and short (shownName), apart from the address and the tenant.
 */
const phraseFor = (a: ProviderAccount, name: string): string => {
	const label = shownProviderName(shownText(a.providerLabel) || TYPE_NAMES[a.providerType] || SSO_FALLBACK_NAME);
	const shownAccount = shownText(name);
	const dn = shownName(a.displayName);
	const account = shownAccount
		? t('{provider} account {account}', { provider: label, account: shownAccount })
		: article(label) === 'an'
			? t('an {provider} account without an email address', { provider: label })
			: t('a {provider} account without an email address', { provider: label });
	const who = dn ? t('{account} (named "{name}")', { account, name: dn }) : account;
	return withTenant(who, a);
};

/** The account behind a confirmation code, by its sign-in name. */
export const accountPhrase = (a: ProviderAccount): string => phraseFor(a, a.account);

const capitalized = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The sentences have no comma after the account unless there is a tenant: the sentence's comma goes with it, so each
 * sentence has a text with that comma ("{who}, asked…") and one without.
 */
const hasTenant = (a: ProviderAccount): boolean => !!shownText(a.tenant);

/** What the code page says before its input, only from POST /oidc/confirm/info. */
export const confirmStatement = (info: ConfirmInfo): string => {
	const who = capitalized(accountPhrase(info));
	if (confirmStep(info) === 'email') {
		const provider = shownProviderName(shownText(info.providerLabel) || TYPE_NAMES[info.providerType]);
		return hasTenant(info)
			? t('{who}, asked to sign in here, but {provider} sent no email address for it. Enter your work address and we’ll send a code to it. Enter the code only if that account is yours: the code lets that account sign in as you.', { who, provider })
			: t('{who} asked to sign in here, but {provider} sent no email address for it. Enter your work address and we’ll send a code to it. Enter the code only if that account is yours: the code lets that account sign in as you.', { who, provider });
	}
	const email = shownText(info.email);
	return hasTenant(info)
		? t('{who}, asked to sign in here as {email}. We sent a code to that address. Enter the code only if that account is yours: the code lets that account sign in as you.', { who, email })
		: t('{who} asked to sign in here as {email}. We sent a code to that address. Enter the code only if that account is yours: the code lets that account sign in as you.', { who, email });
};

/** "Add Microsoft account ann@contoso.com (Ann Lee), Microsoft tenant …, as a way to sign in as ann?" */
export const connectQuestion = (a: ProviderAccount, username: string): string => {
	const user = shownText(username);
	const account = phraseFor(a, a.account || a.email);
	if (hasTenant(a)) {
		return user
			? t('Add {account}, as a way to sign in as {user}?', { account, user })
			: t('Add {account}, as a way to sign in as this Procy user?', { account });
	}
	return user
		? t('Add {account} as a way to sign in as {user}?', { account, user })
		: t('Add {account} as a way to sign in as this Procy user?', { account });
};

/**
 * The provider account's address when it isn't the signed-in user's login ('' when it is, or either is unknown):
 * someone with two users, one per address, must see that the account would open this one, not the other.
 */
export const connectAddressMismatch = (a: ProviderAccount, username: string): string => {
	const address = shownText(a.email || a.account);
	const user = shownText(username);
	if (!address || !user || address.toLowerCase() === user.toLowerCase()) return '';
	return address;
};

export type ConfirmInfoResult = { kind: 'ready'; info: ConfirmInfo } | { kind: 'failed'; failure: ConfirmFailure };

/** A refused POST /oidc/confirm/info: only starting again helps. The server's text is never shown. */
export const confirmInfoFailure = (status: number | undefined, _code: string): ConfirmFailure => (status === 410
	? { kind: 'restart', message: t('This sign-in expired. Start again.') }
	: { kind: 'restart', message: t('This sign-in can’t be confirmed now. Start again.') });

/** Asks the server who the token's sign-in is (`api`: the auth module). */
export const loadConfirmInfo = async (api: { oidcConfirmInfo(token: string): Promise<unknown> }, token: string): Promise<ConfirmInfoResult> => {
	try {
		const info = parseConfirmInfo(await api.oidcConfirmInfo(token));
		return info ? { kind: 'ready', info } : { kind: 'failed', failure: confirmInfoFailure(undefined, '') };
	}
	catch (e: unknown) {
		return { kind: 'failed', failure: confirmInfoFailure(httpStatusOf(e), firstApiError(e).code) };
	}
};

/** `signIn`: only signing in again (on this website) helps. */
export type ConnectFailure = { message: string; signIn: boolean };

/** A refused POST /me/oidc-connect/pending or …/finish. The server's text is never shown. */
export const connectFailure = (status: number | undefined, code: string, providerLabel: string): ConnectFailure => {
	if (status === 403 && code === 'reauth_required') return { message: reauthConnectMessage(), signIn: true };
	if (status === 401) return { message: t('Sign in, then connect the account from your profile.'), signIn: true };
	return { message: connectFinishErrorMessage(status, code, providerLabel), signIn: false };
};

export type PendingConnectResult = { kind: 'ready'; account: ProviderAccount } | { kind: 'failed'; failure: ConnectFailure };

/**
 * Asks the server which account the connection would add (`api`: the profile module). Never finishes it:
 * finishConnect does, on the person's click.
 */
export const loadPendingConnect = async (
	api: { oidcConnectPending(code: string): Promise<unknown> },
	code: string,
	providerLabel: string,
): Promise<PendingConnectResult> => {
	try {
		const account = parsePendingConnect(await api.oidcConnectPending(code));
		return account ? { kind: 'ready', account } : { kind: 'failed', failure: connectFailure(undefined, '', providerLabel) };
	}
	catch (e: unknown) {
		return { kind: 'failed', failure: connectFailure(httpStatusOf(e), firstApiError(e).code, providerLabel) };
	}
};

export type FinishConnectResult = { kind: 'done'; identity: OidcIdentity | null } | { kind: 'failed'; failure: ConnectFailure };

/** The person clicked "Connect": POST /me/oidc-connect/finish. */
export const finishConnect = async (
	api: { oidcConnectFinish(code: string): Promise<unknown> },
	code: string,
	providerLabel: string,
): Promise<FinishConnectResult> => {
	try {
		return { kind: 'done', identity: parseConnectedIdentity(await api.oidcConnectFinish(code)) };
	}
	catch (e: unknown) {
		return { kind: 'failed', failure: connectFailure(httpStatusOf(e), firstApiError(e).code, providerLabel) };
	}
};

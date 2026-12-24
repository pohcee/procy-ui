/**
 * Organization membership (a login that belongs to several organizations, Postgres servers): the org list of a
 * login response and of GET /me/organizations, invitations, members and the session lifetime kept across a
 * switch. Shapes follow the server's OpenAPI (api-doc/openapi/paths/me_*.yaml, organization_*.yaml). Pure
 * functions, tested in tests/membership.test.ts. What only platform operators see (the operator API, the operators'
 * organization) stays English, like the operator console.
 */
import { t } from './i18n.ts';

export interface OrgRef {
	id: string;
	name: string;
	/** The organization of the current session (GET /me/organizations may mark it). */
	current?: boolean;
}

const toOrgRef = (raw: unknown): OrgRef | null => {
	if (!raw || typeof raw !== 'object') return null;
	const { id, name, current } = raw as { id?: unknown; name?: unknown; current?: unknown };
	if (typeof id !== 'string' || !id) return null;
	return { id, name: typeof name === 'string' && name ? name : id, ...(current === true ? { current: true } : {}) };
};

/** A list of organizations from any of the assumed shapes (`[...]`, `{ data: [...] }`), invalid entries dropped. */
export const parseOrgList = (raw: unknown): OrgRef[] => {
	const list = Array.isArray(raw) ? raw : Array.isArray((raw as { data?: unknown })?.data) ? (raw as { data: unknown[] }).data : [];
	const seen = new Set<string>();
	return list.map(toOrgRef).filter((o): o is OrgRef => {
		if (!o || seen.has(o.id)) return false;
		seen.add(o.id);
		return true;
	});
};

/**
 * Whether a login response asks the user to pick an organization: it lists two or more `organizations` and
 * gives no session token. The login is then repeated with the query parameter `organization=<id>`.
 */
export const loginNeedsOrgChoice = (data: unknown): OrgRef[] | null => {
	if (!data || typeof data !== 'object') return null;
	const d = data as { token?: unknown; organizations?: unknown };
	const orgs = parseOrgList(d.organizations);
	if (orgs.length < 2) return null;
	if (typeof d.token === 'string' && d.token) return null;
	return orgs;
};

/** The switcher is shown only to users of more than one organization. */
export const showOrgSwitcher = (orgs: OrgRef[] | null | undefined): boolean => (orgs?.length ?? 0) > 1;

/** The platform operators' organization: not a customer organization, shown apart in the switcher. */
export const OPERATORS_ORG = '_system';

/**
 * The switcher's two groups: customer organizations (by name) and the platform operators' organization, which
 * is listed apart since switching to it opens the operator console, not an organization's devices.
 */
export const groupOrgs = (orgs: OrgRef[] | null | undefined): { orgs: OrgRef[]; platform: OrgRef | null } => {
	const list = orgs ?? [];
	return {
		orgs: list.filter(o => o.id !== OPERATORS_ORG).sort((a, b) => a.name.localeCompare(b.name)),
		platform: list.find(o => o.id === OPERATORS_ORG) ?? null,
	};
};

/** The current organization of the list: the one marked current, else the one with `currentId`. */
export const currentOrg = (orgs: OrgRef[], currentId?: string | null): OrgRef | null =>
	orgs.find(o => o.current) ?? (currentId ? orgs.find(o => o.id === currentId) ?? null : null);

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : []);
const listOf = (raw: unknown): unknown[] => (Array.isArray(raw) ? raw : Array.isArray((raw as { data?: unknown })?.data) ? (raw as { data: unknown[] }).data : []);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? v as Record<string, unknown> : null);

/** A pending invitation of the signed-in login into an organization (GET /me/invitations). */
export interface MyInvitation {
	/** Organization ID */
	id: string;
	name: string;
	invitedBy: string;
	createdAt: string;
}

export const parseMyInvitations = (raw: unknown): MyInvitation[] => {
	const seen = new Set<string>();
	return listOf(raw).flatMap((r) => {
		const o = obj(r);
		const id = str(o?.id);
		if (!o || !id || seen.has(id)) return [];
		seen.add(id);
		return [{ id, name: str(o.name) || id, invitedBy: str(o.invited_by), createdAt: str(o.created_at) }];
	});
};

/** An organization's pending invitation of an existing account (GET /organization/invitations). */
export interface PendingInvitation {
	username: string;
	groups: string[];
	invitedBy: string;
	createdAt: string;
}

export const parsePendingInvitations = (raw: unknown): PendingInvitation[] => listOf(raw).flatMap((r) => {
	const o = obj(r);
	const username = str(o?.username);
	return o && username ? [{ username, groups: strList(o.groups), invitedBy: str(o.invited_by), createdAt: str(o.created_at) }] : [];
});

/** A member of an organization as operators see it (GET /operator/organizations/{id}/members). */
export interface OrgMember {
	username: string;
	groups: string[];
	/** How many organizations the login belongs to, this one included. */
	organizations: number;
	/** How the member signs in there (`both`, `password`, `oidc`), when the server says (Postgres with [oidc]). */
	sign_in?: string;
}

export const parseMembers = (raw: unknown): OrgMember[] => listOf(raw).flatMap((r) => {
	const o = obj(r);
	const username = str(o?.username);
	if (!o || !username) return [];
	const n = typeof o.organizations === 'number' && Number.isFinite(o.organizations) && o.organizations >= 1 ? Math.floor(o.organizations) : 1;
	const signIn = str(o.sign_in);
	return [{ username, groups: strList(o.groups), organizations: n, ...(signIn ? { sign_in: signIn } : {}) }];
}).sort((a, b) => a.username.localeCompare(b.username));

/**
 * Whether the organization's other administrators are emailed about an addition or invitation of the operator API
 * (the server's `access_notice`): `queued` (to `recipients` of them), `no_mail` (the server can't send email),
 * `no_recipients` (no other administrator with an email address) or `unknown`. The audit log records it either way.
 */
export interface AccessNotice {
	email: 'queued' | 'no_mail' | 'no_recipients' | 'unknown';
	recipients: number;
}

const accessNoticeOf = (raw: unknown): AccessNotice | undefined => {
	const o = obj(raw);
	if (!o) return undefined;
	const e = str(o.email);
	const email = e === 'queued' || e === 'no_mail' || e === 'no_recipients' ? e : 'unknown';
	const n = typeof o.recipients === 'number' && Number.isFinite(o.recipients) && o.recipients > 0 ? Math.floor(o.recipients) : 0;
	return { email, recipients: n };
};

/**
 * The hint at a member's mark: administrators are said to be emailed only when the server made a notice for some
 * (`operator_notice`): not for a new organization's first administrator, nor for members from before the notices.
 */
export const operatorMemberHint = (u: { operator?: boolean; added_by_operator?: boolean; operator_notice?: boolean }): string =>
	u.operator_notice === true
		? t('The audit log shows when and by whom. Administrators are emailed about it when the server can send email. Remove them if you did not expect it.')
		: t('The audit log shows when and by whom, if it happened since the server tells administrators about it. Remove them if you did not expect it.');

/** The member list's mark at a member of a server with operators ("" for none). */
export const operatorMemberMark = (u: { operator?: boolean; added_by_operator?: boolean }): string => {
	if (u.operator === true) return t('Platform operator');
	if (u.added_by_operator === true) return t('Added by an operator');
	return '';
};

/** The most characters of an operator's reason (the server's operatoraccess.MaxReason). */
export const MAX_REASON = 500;

/** An operator's reason for adding someone: optional, one line of at most MAX_REASON characters. Null when acceptable. */
export const reasonError = (reason: string): string | null => {
	if ([...reason.trim()].length > MAX_REASON) return `At most ${MAX_REASON} characters.`;
	return null;
};

/** What inviting a login did (POST /organization/members → OrganizationInvited; operators: POST …/admins). */
export type InviteOutcome = (
	/** A new account, a member at once, with a generated password shown only this once. */
	| { kind: 'new-account'; username: string; organization: string; password: string }
	/** A new account without a password, a member at once: it signs in with a provider as its email address. */
	| { kind: 'no-password'; username: string; organization: string }
	/** An existing account that is a member at once (an operator adding itself). */
	| { kind: 'joined'; username: string; organization: string }
	/** An existing account: a member once its owner accepts. */
	| { kind: 'pending'; username: string; organization: string }
) & {
	/** The server emailed the login about it (left out when it didn't). */
	notified?: boolean;
	/** The operator API: whether the organization's administrators are emailed about it. */
	accessNotice?: AccessNotice;
};

export const inviteOutcome = (raw: unknown, fallbackUsername = ''): InviteOutcome => {
	const o = obj(obj(raw)?.data) ?? obj(raw) ?? {};
	const username = str(o.username) || fallbackUsername;
	const organization = str(o.organization);
	const password = str(o.password);
	const accessNotice = accessNoticeOf(o.access_notice);
	const extra = { ...(o.notified === true ? { notified: true } : {}), ...(accessNotice ? { accessNotice } : {}) };
	if (o.new_account === true && password) return { kind: 'new-account', username, organization, password, ...extra };
	if (o.new_account === true && o.no_password === true) return { kind: 'no-password', username, organization, ...extra };
	if (o.joined === true) return { kind: 'joined', username, organization, ...(accessNotice ? { accessNotice } : {}) };
	return { kind: 'pending', username, organization, ...extra };
};

/** What the operator is told about the email to the organization's administrators ("" without a notice). */
const adminsNote = (o: InviteOutcome): string => {
	const n = o.accessNotice;
	if (!n) return '';
	const what = o.kind === 'joined' ? 'that you joined' : o.kind === 'pending' ? `that you invited ${o.username}` : `that you added ${o.username}`;
	switch (n.email) {
		case 'queued': return `The organization's ${n.recipients} other administrator${n.recipients === 1 ? ' is' : 's are'} emailed ${what}.`;
		case 'no_mail': return `This server can't send email, so its administrators aren't emailed ${what}. The organization's audit log shows it.`;
		case 'no_recipients': return `The organization has no other administrator with an email address, so nobody is emailed ${what}. Its audit log shows it.`;
		default: return 'The organization\'s audit log shows it.';
	}
};

/** What the dialog says about the email after adding or inviting someone ("" when there is nothing to say). */
export const inviteEmailNote = (o: InviteOutcome): string => {
	const admins = adminsNote(o);
	if (o.kind === 'joined') return admins;
	let login: string;
	if (!o.notified) login = t('No email was sent: let them know yourself.');
	else if (o.kind === 'pending') login = t('We emailed {user} a link to accept the invitation.', { user: o.username });
	else if (o.kind === 'new-account') login = t('We emailed {user} how to sign in. The email doesn\'t hold the password: give it to them yourself.', { user: o.username });
	else login = t('We emailed {user} how to sign in.', { user: o.username });
	return admins ? `${login} ${admins}` : login;
};

/** Whether an outcome made the login a member right away (it counts in the organization's members). */
export const isMemberNow = (o: InviteOutcome): boolean => o.kind !== 'pending';

/** An administrator to add: an email address, since sign-in with a provider finds the account by it. Null when acceptable. */
export const adminEmailError = (login: string): string | null => {
	const v = login.trim();
	if (!v) return 'Enter their email address.';
	if (/\s/.test(v)) return 'An email address has no spaces.';
	if (!/^[^@]+@[^@]+\.[^@]+$/.test(v)) return 'Enter an email address, like name@example.com.';
	if (v.length > 200) return 'At most 200 characters.';
	return null;
};

/** The 2FA fields of GET /status (`two_fa_enabled` is also true for an authenticator app, which has no address). */
export interface TwoFaStatus {
	two_fa_enabled?: boolean;
	two_fa_delivery_method?: string;
}

/**
 * Whether the server sends 2FA codes to an address (email or phone), so a "2FA delivery" address matters.
 * An authenticator app (TOTP) needs none. Null when the status doesn't say (not loaded, older server).
 */
export const sendsTwoFaCodes = (s: TwoFaStatus | null | undefined): boolean | null => {
	if (typeof s?.two_fa_enabled !== 'boolean') return null;
	return s.two_fa_enabled && s.two_fa_delivery_method !== 'totp_authenticator_app';
};

/**
 * Whether the "Add an administrator" dialog offers a 2FA delivery address. It only applies to a new account
 * with a password when the server sends codes, so not in an organization that requires sign-in with a provider (its
 * new accounts get no password) nor when the server sends none. Unknown (`twoFaOn` null) still offers it.
 */
export const showAdminTwoFa = ({ requireOidc, twoFaOn }: { requireOidc?: boolean; twoFaOn: boolean | null }): boolean =>
	requireOidc !== true && twoFaOn !== false;

/** A login to invite: normally an email address; no spaces, at most 200 characters. Null when acceptable. */
export const inviteLoginError = (login: string): string | null => {
	const v = login.trim();
	if (!v) return t('Enter the email address or login to invite.');
	if (/\s/.test(v)) return t('A login has no spaces.');
	if (v.length > 200) return t('At most 200 characters.');
	return null;
};

/**
 * Whether an error is the server refusing an administrator's change of a member's account (password, 2FA
 * address, TOTP secret or login name) because the login belongs to other organizations too (403).
 */
export const isSharedAccountRefusal = (status: number | undefined, message: string): boolean =>
	status === 403 && /other organizations/i.test(message);

/** The most a session may live (the server's `token-lifetime` maximum, 90 days). */
export const MAX_TOKEN_LIFETIME = 7776000;

/**
 * The `token-lifetime` (seconds) to ask for when switching organizations: the one chosen at sign-in, so a
 * switch doesn't shorten a "remember me" session to the server's 10-minute default. Null when unknown/invalid.
 */
export const switchLifetime = (stored: string | null | undefined): number | null => {
	if (!stored || !/^\d+$/.test(stored)) return null;
	const n = Number(stored);
	return n > 0 && n <= MAX_TOKEN_LIFETIME ? n : null;
};

// ---- Platform operators (the system organization's members) ----

/** What a platform operator can do, said before adding one. */
export const OPERATOR_POWERS = 'An operator manages every organization on this server: they can create, suspend and change '
	+ 'organizations, add administrators to any of them, and see their members, devices and activity.';

/** Whether removing `username` leaves another operator (every member of the system organization is one). */
export const canRemoveOperator = (operators: readonly { username: string; groups?: string[] | null }[], username: string): boolean =>
	operators.some(u => u.username !== username && (u.groups ?? []).includes('Administrators'));

/** The status line after adding an operator: what happens next for them. */
export const operatorAddedText = (o: InviteOutcome, sso: string, pendingListed: boolean): string => {
	switch (o.kind) {
		case 'pending':
			return `${o.username} already has an account. They become an operator when they accept the invitation, which they see `
				+ `after signing in.${pendingListed ? ' Until then it is listed under pending invitations, where you can resend or revoke it.' : ''}`;
		case 'no-password':
			return `${o.username} is an operator now and signs in with ${sso} using this address. There is no password.`;
		case 'joined':
			return `${o.username} is an operator now.`;
		default:
			return `${o.username} is an operator now.`;
	}
};

/** What the operators are told about telling others: the operators aren't emailed, the audit log has it. */
export const OPERATOR_AUDIT_NOTE = 'The other operators aren’t emailed; the operators’ audit log records who added whom.';

/** The same where the server emails the other operators (capability `operator_change_emails`). */
export const OPERATOR_EMAILED_NOTE = 'The other operators are emailed about it, and the operators’ audit log records who added whom.';

/** What the add dialog says about the other operators, on a server that emails them or not. */
export const operatorAuditNote = (emailed: boolean): string => emailed ? OPERATOR_EMAILED_NOTE : OPERATOR_AUDIT_NOTE;

/** What the remove dialog adds on a server that emails the other operators ("" otherwise). */
export const operatorRemovedNote = (emailed: boolean, username: string): string =>
	emailed ? `${username} and the other operators are emailed about it.` : '';

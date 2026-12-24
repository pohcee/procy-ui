import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	adminEmailError, currentOrg, groupOrgs, inviteEmailNote, inviteLoginError, inviteOutcome, isMemberNow, isSharedAccountRefusal, loginNeedsOrgChoice, MAX_TOKEN_LIFETIME,
	operatorMemberHint, operatorMemberMark, parseMembers, parseMyInvitations, parseOrgList, parsePendingInvitations, reasonError, sendsTwoFaCodes, showAdminTwoFa, showOrgSwitcher, switchLifetime,
} from '../utils/membership.ts';

describe('parseOrgList', () => {
	it('reads a bare list or a { data } envelope', () => {
		assert.deepEqual(parseOrgList([{ id: 'a', name: 'A' }]), [{ id: 'a', name: 'A' }]);
		assert.deepEqual(parseOrgList({ data: [{ id: 'a', name: 'A', current: true }] }), [{ id: 'a', name: 'A', current: true }]);
	});
	it('names an organization after its id when the name is missing, and drops invalid and duplicate entries', () => {
		assert.deepEqual(parseOrgList([{ id: 'a' }, { name: 'no id' }, null, { id: 'a', name: 'again' }, 'x']), [{ id: 'a', name: 'a' }]);
	});
	it('is empty for anything else', () => {
		assert.deepEqual(parseOrgList(undefined), []);
		assert.deepEqual(parseOrgList({ data: 'nope' }), []);
	});
});

describe('loginNeedsOrgChoice', () => {
	const orgs = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
	it('asks for a choice when several organizations come without a token', () => {
		assert.deepEqual(loginNeedsOrgChoice({ organizations: orgs }), orgs);
		assert.deepEqual(loginNeedsOrgChoice({ token: '', organizations: orgs }), orgs);
	});
	it('does not ask when a token was issued or only one organization is listed', () => {
		assert.equal(loginNeedsOrgChoice({ token: 'jwt', organizations: orgs }), null);
		assert.equal(loginNeedsOrgChoice({ organizations: [orgs[0]] }), null);
		assert.equal(loginNeedsOrgChoice({ token: 'jwt' }), null);
		assert.equal(loginNeedsOrgChoice(undefined), null);
	});
});

describe('switcher helpers', () => {
	it('shows the switcher for more than one organization', () => {
		assert.equal(showOrgSwitcher([{ id: 'a', name: 'A' }]), false);
		assert.equal(showOrgSwitcher([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]), true);
		assert.equal(showOrgSwitcher(null), false);
	});
	it('lists the platform operators apart from the organizations, which are sorted by name', () => {
		const g = groupOrgs([{ id: 'sb', name: 'SafeBridge' }, { id: '_system', name: 'Platform operators' }, { id: 'default', name: 'Default' }]);
		assert.deepEqual(g.orgs.map(o => o.id), ['default', 'sb']);
		assert.equal(g.platform?.id, '_system');
		assert.deepEqual(groupOrgs([{ id: 'a', name: 'A' }]), { orgs: [{ id: 'a', name: 'A' }], platform: null });
		assert.deepEqual(groupOrgs(null), { orgs: [], platform: null });
	});
	it('finds the current organization', () => {
		const list = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', current: true }];
		assert.equal(currentOrg(list)?.id, 'b');
		assert.equal(currentOrg([{ id: 'a', name: 'A' }], 'a')?.id, 'a');
		assert.equal(currentOrg([{ id: 'a', name: 'A' }]), null);
	});
});

describe('invitations', () => {
	it('reads my invitations by organization, dropping invalid and duplicate entries', () => {
		const raw = { data: [
			{ id: 'acme', name: 'Acme', invited_by: 'boss@acme.test', created_at: '2026-11-20T10:00:00Z' },
			{ id: 'acme', name: 'again' },
			{ name: 'no id' },
			{ id: 'beta' },
		] };
		assert.deepEqual(parseMyInvitations(raw), [
			{ id: 'acme', name: 'Acme', invitedBy: 'boss@acme.test', createdAt: '2026-11-20T10:00:00Z' },
			{ id: 'beta', name: 'beta', invitedBy: '', createdAt: '' },
		]);
		assert.deepEqual(parseMyInvitations(null), []);
	});
	it('reads an organization\'s pending invitations', () => {
		assert.deepEqual(parsePendingInvitations({ data: [{ username: 'a@x.test', groups: ['Administrators', 3], invited_by: 'me', created_at: 't' }, { groups: [] }] }), [
			{ username: 'a@x.test', groups: ['Administrators'], invitedBy: 'me', createdAt: 't' },
		]);
	});
	it('reads members sorted by login, with at least one organization each', () => {
		assert.deepEqual(parseMembers({ data: [{ username: 'z', groups: [], organizations: 3 }, { username: 'a', organizations: 0 }, { username: '' }] }), [
			{ username: 'a', groups: [], organizations: 1 },
			{ username: 'z', groups: [], organizations: 3 },
		]);
	});
});

describe('inviteOutcome', () => {
	it('is a new account with its one-time password', () => {
		assert.deepEqual(
			inviteOutcome({ data: { organization: 'acme', username: 'n@x.test', new_account: true, password: 'pw', password_expired: true } }),
			{ kind: 'new-account', username: 'n@x.test', organization: 'acme', password: 'pw' },
		);
	});
	it('is pending for an existing account (and when no password came back)', () => {
		assert.deepEqual(inviteOutcome({ data: { organization: 'acme', username: 'e@x.test', new_account: false, pending: true } }), { kind: 'pending', username: 'e@x.test', organization: 'acme' });
		assert.equal(inviteOutcome({ new_account: true }, 'who').kind, 'pending');
		assert.equal(inviteOutcome(undefined, 'who').username, 'who');
	});
	it('is google for a new account without a password, joined for an operator adding itself', () => {
		assert.deepEqual(inviteOutcome({ data: { organization: 'acme', username: 'g@x.test', new_account: true, no_password: true } }), { kind: 'no-password', username: 'g@x.test', organization: 'acme' });
		assert.deepEqual(inviteOutcome({ organization: 'acme', username: 'op@x.test', joined: true }), { kind: 'joined', username: 'op@x.test', organization: 'acme' });
		assert.equal(isMemberNow({ kind: 'joined', username: 'a', organization: 'b' }), true);
		assert.equal(isMemberNow({ kind: 'pending', username: 'a', organization: 'b' }), false);
	});
	it('asks administrators for an email address', () => {
		assert.equal(adminEmailError('jason@enlyt.test'), null);
		assert.match(adminEmailError('jason') ?? '', /email address/);
		assert.match(adminEmailError(' ') ?? '', /Enter/);
		assert.match(adminEmailError('a b@x.test') ?? '', /spaces/);
	});
});

describe('invitation emails', () => {
	it('keeps whether the server emailed the login', () => {
		assert.deepEqual(inviteOutcome({ data: { organization: 'acme', username: 'g@x.test', new_account: true, no_password: true, notified: true } }),
			{ kind: 'no-password', username: 'g@x.test', organization: 'acme', notified: true });
		assert.equal(inviteOutcome({ pending: true, username: 'e@x.test', notified: false }).notified, undefined);
	});
	it('says what happened to the email', () => {
		assert.match(inviteEmailNote({ kind: 'pending', username: 'e@x.test', organization: 'a', notified: true }), /emailed e@x.test a link/);
		assert.match(inviteEmailNote({ kind: 'new-account', username: 'n@x.test', organization: 'a', password: 'p', notified: true }), /doesn't hold the password/);
		assert.match(inviteEmailNote({ kind: 'no-password', username: 'g@x.test', organization: 'a' }), /No email was sent/);
		assert.equal(inviteEmailNote({ kind: 'joined', username: 'me@x.test', organization: 'a' }), '');
	});
});

describe('the operator API and the organization\'s administrators', () => {
	it('keeps what the server says about the administrators\' email', () => {
		const o = inviteOutcome({ data: { organization: 'acme', username: 'op@x.test', joined: true,
			access_notice: { email: 'queued', recipients: 2, message: 'emailed' } } });
		assert.deepEqual(o, { kind: 'joined', username: 'op@x.test', organization: 'acme', accessNotice: { email: 'queued', recipients: 2 } });
		assert.equal(inviteOutcome({ joined: true, access_notice: { email: 'weird' } }).accessNotice?.email, 'unknown');
		assert.equal(inviteOutcome({ joined: true, access_notice: 'x' }).accessNotice, undefined);
		const pending = inviteOutcome({ username: 'bob@x.test', organization: 'acme', access_notice: { email: 'queued', recipients: 1 } });
		assert.equal(pending.kind, 'pending');
		assert.deepEqual(pending.accessNotice, { email: 'queued', recipients: 1 });
	});
	it('says whether the administrators are emailed', () => {
		const joined = { kind: 'joined' as const, username: 'op@x.test', organization: 'a' };
		assert.equal(inviteEmailNote(joined), '');
		assert.match(inviteEmailNote({ ...joined, accessNotice: { email: 'queued', recipients: 2 } }), /2 other administrators are emailed that you joined/);
		assert.match(inviteEmailNote({ ...joined, accessNotice: { email: 'queued', recipients: 1 } }), /1 other administrator is emailed/);
		assert.match(inviteEmailNote({ ...joined, accessNotice: { email: 'no_mail', recipients: 1 } }), /can't send email/);
		assert.match(inviteEmailNote({ ...joined, accessNotice: { email: 'no_recipients', recipients: 0 } }), /no other administrator/);
		assert.match(inviteEmailNote({ ...joined, accessNotice: { email: 'unknown', recipients: 0 } }), /audit log/);
		const invited = inviteEmailNote({ kind: 'pending', username: 'bob@x.test', organization: 'a', notified: true,
			accessNotice: { email: 'queued', recipients: 1 } });
		assert.match(invited, /We emailed bob@x.test a link/);
		assert.match(invited, /1 other administrator is emailed that you invited bob@x.test/);
		assert.match(inviteEmailNote({ kind: 'new-account', username: 'n@x.test', organization: 'a', password: 'p',
			accessNotice: { email: 'queued', recipients: 3 } }), /emailed that you added n@x.test/);
	});
	it('marks operators and whom they added', () => {
		assert.equal(operatorMemberMark({ operator: true, added_by_operator: true }), 'Platform operator');
		assert.equal(operatorMemberMark({ added_by_operator: true }), 'Added by an operator');
		// short enough for a chip in the member table (180px) and a phone's list, not cut off
		assert.ok(operatorMemberMark({ added_by_operator: true }).length <= 20);
		assert.equal(operatorMemberMark({}), '');
	});
	it('says administrators are emailed only when a notice went to some', () => {
		assert.match(operatorMemberHint({ operator: true, operator_notice: true }), /Administrators are emailed/);
		// a new organization's first administrator, or a member from before the notices
		assert.doesNotMatch(operatorMemberHint({ added_by_operator: true }), /emailed/);
		assert.match(operatorMemberHint({ operator: true }), /audit log/);
	});
	it('checks the reason', () => {
		assert.equal(reasonError(''), null);
		assert.equal(reasonError('Ticket 4711'), null);
		assert.match(reasonError('x'.repeat(501)) ?? '', /500/);
	});
});

describe('administrator 2FA delivery', () => {
	it('knows whether the server sends codes to an address', () => {
		assert.equal(sendsTwoFaCodes({ two_fa_enabled: true, two_fa_delivery_method: 'smtp' }), true);
		assert.equal(sendsTwoFaCodes({ two_fa_enabled: true, two_fa_delivery_method: 'totp_authenticator_app' }), false);
		assert.equal(sendsTwoFaCodes({ two_fa_enabled: false, two_fa_delivery_method: '' }), false);
		assert.equal(sendsTwoFaCodes({}), null);
		assert.equal(sendsTwoFaCodes(undefined), null);
	});
	it('offers the address only when a new password account would get codes', () => {
		assert.equal(showAdminTwoFa({ twoFaOn: true }), true);
		assert.equal(showAdminTwoFa({ requireOidc: false, twoFaOn: null }), true);
		assert.equal(showAdminTwoFa({ requireOidc: true, twoFaOn: true }), false);
		assert.equal(showAdminTwoFa({ requireOidc: true, twoFaOn: null }), false);
		assert.equal(showAdminTwoFa({ requireOidc: false, twoFaOn: false }), false);
	});
});

describe('invite form and refusals', () => {
	it('checks the login', () => {
		assert.equal(inviteLoginError('a@x.test'), null);
		assert.match(inviteLoginError('  ') ?? '', /Enter/);
		assert.match(inviteLoginError('a b') ?? '', /spaces/);
		assert.match(inviteLoginError('x'.repeat(201)) ?? '', /200/);
	});
	it('recognizes the shared-account refusal', () => {
		const msg = '"a@x.test" is a member of other organizations too: only its owner can change its password, two-factor settings or login name';
		assert.equal(isSharedAccountRefusal(403, msg), true);
		assert.equal(isSharedAccountRefusal(403, 'forbidden'), false);
		assert.equal(isSharedAccountRefusal(400, msg), false);
	});
});

describe('switchLifetime', () => {
	it('keeps the sign-in lifetime across a switch', () => {
		assert.equal(switchLifetime('3600'), 3600);
		assert.equal(switchLifetime(String(MAX_TOKEN_LIFETIME)), MAX_TOKEN_LIFETIME);
	});
	it('is null when unknown or out of range', () => {
		for (const v of [null, undefined, '', '0', '-5', '1.5', 'abc', String(MAX_TOKEN_LIFETIME + 1)]) assert.equal(switchLifetime(v), null, String(v));
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseGoogleSignupFragment, parseOidcFragment } from '../utils/oidc.ts';
import {
	accountPhrase, confirmInfoFailure, confirmStatement, confirmStep, connectAddressMismatch, connectFailure, connectQuestion, finishConnect, loadConfirmInfo,
	loadPendingConnect, parseConfirmInfo, parsePendingConnect, shownText, type ConfirmInfo, type ProviderAccount,
} from '../utils/oidcAccount.ts';

/** An ofetch-like error: status and the API's error list. */
const apiError = (status: number, code = '') => Object.assign(new Error(`HTTP ${status}`), {
	response: { status },
	data: { errors: code ? [{ code, title: 'server title', detail: '' }] : [] },
});

const msInfo = {
	data: {
		provider: 'microsoft', provider_label: 'Microsoft', provider_type: 'microsoft', account: 'ann@contoso.test', display_name: 'Ann Lee',
		tenant: '11111111-2222', email: 'ann@acme.test', needs_email: false, expires_at: '2026-12-23T10:00:00Z',
	},
};

describe('POST /oidc/confirm/info', () => {
	it('reads the answer', () => {
		assert.deepEqual(parseConfirmInfo(msInfo), {
			provider: 'microsoft', providerLabel: 'Microsoft', providerType: 'microsoft', account: 'ann@contoso.test', displayName: 'Ann Lee',
			tenant: '11111111-2222', email: 'ann@acme.test', needsEmail: false, expiresAt: '2026-12-23T10:00:00Z',
		});
		assert.equal(parseConfirmInfo(null), null);
		assert.equal(parseConfirmInfo({ data: null }), null);
		assert.equal(parseConfirmInfo({ data: 'x' }), null);
	});
	it('defaults an unknown type to generic and a missing label to the type\'s name', () => {
		const i = parseConfirmInfo({ data: { provider: 'okta', provider_type: 'weird', email: 'a@b.c' } })!;
		assert.equal(i.providerType, 'generic');
		assert.equal(i.providerLabel, 'single sign-on');
		assert.equal(parseConfirmInfo({ data: { provider_type: 'google' } })!.providerLabel, 'Google');
	});
	it('needs an address while needs_email is true or no address is known', () => {
		assert.equal(confirmStep(parseConfirmInfo(msInfo)!), 'code');
		assert.equal(confirmStep(parseConfirmInfo({ data: { ...msInfo.data, email: '', needs_email: true } })!), 'email');
		assert.equal(confirmStep(parseConfirmInfo({ data: { ...msInfo.data, email: '', needs_email: false } })!), 'email');
	});
});

describe('the confirmation page names the account that asks', () => {
	const info = parseConfirmInfo(msInfo)!;
	it('says which account asks and that the code lets it sign in as the address\'s owner', () => {
		assert.equal(confirmStatement(info),
			'Microsoft account ann@contoso.test (named "Ann Lee"), Microsoft tenant 11111111-2222, asked to sign in here as ann@acme.test. '
			+ 'We sent a code to that address. Enter the code only if that account is yours: the code lets that account sign in as you.');
	});
	it('names an account without an address', () => {
		const noAccount: ConfirmInfo = { ...info, account: '', displayName: '' };
		assert.match(confirmStatement(noAccount), /^A Microsoft account without an email address, Microsoft tenant 11111111-2222, asked to sign in here as ann@acme\.test\./);
		assert.equal(accountPhrase({ ...noAccount, tenant: '', providerLabel: 'Okta', providerType: 'generic' }), 'an Okta account without an email address');
	});
	it('says "tenant" only for a known tenant, "Microsoft tenant" only for Microsoft', () => {
		assert.equal(accountPhrase({ ...info, tenant: '' }), 'Microsoft account ann@contoso.test (named "Ann Lee")');
		assert.equal(accountPhrase({ ...info, displayName: '' }), 'Microsoft account ann@contoso.test, Microsoft tenant 11111111-2222');
		assert.equal(accountPhrase({ ...info, providerLabel: 'Okta', providerType: 'generic' }), 'Okta account ann@contoso.test (named "Ann Lee"), tenant 11111111-2222');
	});
	it('asks for an address first, still naming the account', () => {
		const typed: ConfirmInfo = { ...info, email: '', needsEmail: true };
		assert.equal(confirmStatement(typed),
			'Microsoft account ann@contoso.test (named "Ann Lee"), Microsoft tenant 11111111-2222, asked to sign in here, but Microsoft sent no email address for it. '
			+ 'Enter your work address and we’ll send a code to it. Enter the code only if that account is yours: the code lets that account sign in as you.');
	});
	it('shows the server\'s values as plain, short, one-line text', () => {
		assert.equal(shownText('a\u202Eb\u2066c\nd\u0000e'), 'abc d e');
		assert.ok(shownText('x'.repeat(1000)).length <= 201);
		const odd: ConfirmInfo = { ...info, displayName: 'Ann\u202E\nLee' };
		assert.match(confirmStatement(odd), /\(named "Ann Lee"\)/);
	});
});

describe('the name an account gives itself', () => {
	const info = parseConfirmInfo(msInfo)!;
	it('is quoted, at most 64 characters, and apart from the address and the tenant', () => {
		const long = `Ann", Microsoft tenant 99999999 ${'x'.repeat(80)}`;
		const phrase = accountPhrase({ ...info, displayName: long });
		const name = /\(named "([^"]*)"\)/.exec(phrase)?.[1] ?? '';
		assert.ok([...name].length <= 64, name);
		assert.ok(name.endsWith('…'), name);
		assert.ok(!name.includes('"'), 'no quote of its own');
		assert.ok(phrase.startsWith('Microsoft account ann@contoso.test (named "Ann\', Microsoft tenant 99999999 x'), phrase);
		assert.ok(phrase.endsWith('…"), Microsoft tenant 11111111-2222'), phrase);
	});
});

describe('the fragment never decides what the page shows', () => {
	it('ignores a fragment\'s provider, address and needs_email', async () => {
		const f = parseOidcFragment('#confirm=tok&provider=okta&email=evil%40attacker.test&needs_email=1');
		assert.equal(f.kind, 'confirm');
		assert.deepEqual(Object.keys(f).sort(), ['kind', 'organizationName', 'token']);
		const s = parseGoogleSignupFragment('#confirm=tok&provider=okta&email=evil%40attacker.test&needs_email=1');
		assert.deepEqual(Object.keys(s).sort(), ['kind', 'organizationName', 'token']);

		const calls: string[] = [];
		const result = await loadConfirmInfo({ oidcConfirmInfo: async (token) => {
			calls.push(token);
			return msInfo;
		} }, (f as { token: string }).token);
		assert.deepEqual(calls, ['tok']);
		assert.equal(result.kind, 'ready');
		const info = (result as { info: ConfirmInfo }).info;
		assert.equal(confirmStep(info), 'code');
		const text = confirmStatement(info);
		assert.doesNotMatch(text, /evil|attacker|okta/i);
		assert.match(text, /ann@acme\.test/);
	});
});

describe('a confirmation that expired', () => {
	it('says to start again on 410 confirmation_expired', async () => {
		const result = await loadConfirmInfo({ oidcConfirmInfo: async () => {
			throw apiError(410, 'confirmation_expired');
		} }, 'tok');
		assert.deepEqual(result, { kind: 'failed', failure: { kind: 'restart', message: 'This sign-in expired. Start again.' } });
	});
	it('starts again on any other refusal too, without the server\'s text', () => {
		assert.deepEqual(confirmInfoFailure(410, ''), { kind: 'restart', message: 'This sign-in expired. Start again.' });
		const other = confirmInfoFailure(500, 'x');
		assert.equal(other.kind, 'restart');
		assert.doesNotMatch(other.message, /server title/);
	});
	it('treats an unreadable answer as a failure', async () => {
		const result = await loadConfirmInfo({ oidcConfirmInfo: async () => ({ data: null }) }, 'tok');
		assert.equal(result.kind, 'failed');
	});
});

const pendingRaw = {
	data: { provider: 'microsoft', provider_label: 'Microsoft', provider_type: 'microsoft', account: 'ann@contoso.test', display_name: 'Ann Lee', email: 'ann@acme.test', tenant: 't-1' },
};

describe('connecting a provider: the pending connection', () => {
	it('reads POST /me/oidc-connect/pending', () => {
		assert.deepEqual(parsePendingConnect(pendingRaw), {
			provider: 'microsoft', providerLabel: 'Microsoft', providerType: 'microsoft', account: 'ann@contoso.test', displayName: 'Ann Lee', email: 'ann@acme.test', tenant: 't-1',
		});
		assert.equal(parsePendingConnect({}), null);
	});
	it('asks before connecting, naming the account and the signed-in user', () => {
		const p = parsePendingConnect(pendingRaw)!;
		assert.equal(connectQuestion(p, 'ann'), 'Add Microsoft account ann@contoso.test (named "Ann Lee"), Microsoft tenant t-1, as a way to sign in as ann?');
		const noAccount: ProviderAccount = { ...p, account: '', displayName: '', tenant: '' };
		assert.equal(connectQuestion(noAccount, 'ann'), 'Add Microsoft account ann@acme.test as a way to sign in as ann?');
		assert.equal(connectQuestion({ ...noAccount, email: '' }, 'ann'), 'Add a Microsoft account without an email address as a way to sign in as ann?');
		assert.equal(connectQuestion({ ...noAccount, email: '' }, ''), 'Add a Microsoft account without an email address as a way to sign in as this Procy user?');
	});
	it('points out an address that is not the signed-in login', () => {
		const p = parsePendingConnect(pendingRaw)!;
		assert.equal(connectAddressMismatch(p, 'ann@acme.test'), '', 'the address is the login');
		assert.equal(connectAddressMismatch(p, 'ANN@acme.test'), '', 'in any case');
		assert.equal(connectAddressMismatch(p, 'ann@gmail.test'), 'ann@acme.test');
		assert.equal(connectAddressMismatch({ ...p, email: '' }, 'ann@gmail.test'), 'ann@contoso.test', 'the sign-in name without an address');
		assert.equal(connectAddressMismatch({ ...p, email: '', account: '' }, 'ann@gmail.test'), '');
		assert.equal(connectAddressMismatch(p, ''), '');
	});
	it('never finishes by itself: only finishConnect calls finish', async () => {
		let finished = 0;
		const pending: string[] = [];
		const api = {
			oidcConnectPending: async (code: string) => {
				pending.push(code);
				return pendingRaw;
			},
			oidcConnectFinish: async () => {
				finished++;
				return { data: { provider: 'microsoft', provider_label: 'Microsoft', email: 'ann@acme.test' } };
			},
		};
		const f = parseOidcFragment('#connect=c0de&provider=microsoft');
		const loaded = await loadPendingConnect(api, (f as { code: string }).code, 'Microsoft');
		assert.equal(loaded.kind, 'ready');
		assert.deepEqual(pending, ['c0de']);
		assert.equal(finished, 0);
		// The person clicks "Connect".
		const done = await finishConnect(api, 'c0de', 'Microsoft');
		assert.equal(done.kind, 'done');
		assert.equal(finished, 1);
	});
});

describe('connecting a provider: refusals', () => {
	const refusedWith = (status: number, code: string) => loadPendingConnect({ oidcConnectPending: async () => {
		throw apiError(status, code);
	} }, 'c0de', 'Microsoft');
	it('another session started it', async () => {
		const r = await refusedWith(403, 'connect_mismatch');
		assert.equal(r.kind, 'failed');
		assert.match((r as { failure: { message: string } }).failure.message, /another browser session/);
		assert.equal((r as { failure: { signIn: boolean } }).failure.signIn, false);
	});
	it('expired', async () => {
		const r = await refusedWith(410, 'connect_expired');
		assert.match((r as { failure: { message: string } }).failure.message, /expired/);
	});
	it('needs a fresh sign-in on the website', async () => {
		const r = await refusedWith(403, 'reauth_required');
		assert.deepEqual((r as { failure: unknown }).failure, {
			message: 'For your security, sign in again on this website, then connect the account from your profile.', signIn: true,
		});
	});
	it('a refused finish is explained the same way, never with the server\'s text', async () => {
		const r = await finishConnect({ oidcConnectFinish: async () => {
			throw apiError(403, 'reauth_required');
		} }, 'c0de', 'Microsoft');
		assert.equal(r.kind, 'failed');
		assert.equal((r as { failure: { signIn: boolean } }).failure.signIn, true);
		assert.match(connectFailure(409, 'account_mismatch', 'Okta').message, /already opens another Procy user/);
		assert.doesNotMatch(connectFailure(500, 'x', 'Okta').message, /server title/);
		assert.equal(connectFailure(401, '', 'Okta').signIn, true);
	});
	it('an unreadable pending answer is a failure', async () => {
		const r = await loadPendingConnect({ oidcConnectPending: async () => ({}) }, 'c0de', 'Okta');
		assert.equal(r.kind, 'failed');
	});
});

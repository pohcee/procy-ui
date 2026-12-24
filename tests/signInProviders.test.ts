import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	adminConsentHref, adminConsentProvider, authMethodLabel, googleSignupErrorMessage, googleSignupHref, joinOr, oidcErrorMessage,
	oidcLoginHref, oidcRequiredMessage, parseGoogleSignupFragment, parseOidcFragment, parseOidcIdentities, parseOidcProviders,
	parseOrgSignIn, providerById, providerName, providerNameFor, requireOidcTitle, signInLabel, SSO_FALLBACK_NAME, ssoName,
	ssoNames, linkedProvidersLabel, linkedProviderIdsLabel, type OidcProviderEntry,
} from '../utils/oidc.ts';
import { parseSignupConfig, signupProviderHelp, signupProviders, signupFacts, parseSignups } from '../utils/signup.ts';
import { signInMethodLabel } from '../utils/operatorConsole.ts';

const google: OidcProviderEntry = { id: 'google', type: 'google', buttonLabel: 'Sign in with Google', loginUrl: '/api/v1/oidc/login?provider=google' };
const microsoft: OidcProviderEntry = { id: 'microsoft', type: 'microsoft', buttonLabel: 'Sign in with Microsoft', loginUrl: '/api/v1/oidc/login?provider=microsoft' };
const okta: OidcProviderEntry = { id: 'okta', type: 'generic', buttonLabel: 'Sign in with Okta', loginUrl: '/api/v1/oidc/login?provider=okta' };

/** GET /auth/provider of a server of the previous release: no `providers`. */
const OLD_SERVER = { data: { auth_provider: 'built-in', oidc: { enabled: true, button_label: 'Sign in with Google', login_url: '/api/v1/oidc/login' } } };
const NEW_SERVER = {
	data: {
		auth_provider: 'built-in',
		oidc: {
			enabled: true, button_label: 'Sign in with Google', login_url: '/api/v1/oidc/login?provider=google',
			providers: [
				{ id: 'google', type: 'google', button_label: 'Sign in with Google', login_url: '/api/v1/oidc/login?provider=google' },
				{ id: 'microsoft', type: 'microsoft', button_label: 'Sign in with Microsoft', login_url: '/api/v1/oidc/login?provider=microsoft' },
			],
		},
	},
};

describe('parseOidcProviders', () => {
	it('reads the list of a new server', () => {
		assert.deepEqual(parseOidcProviders(NEW_SERVER), [google, microsoft]);
	});
	it('makes one legacy entry of an old server, exactly today\'s button', () => {
		assert.deepEqual(parseOidcProviders(OLD_SERVER), [{ id: '', type: 'google', buttonLabel: 'Sign in with Google', loginUrl: '/api/v1/oidc/login' }]);
		assert.deepEqual(parseOidcProviders({ oidc: { enabled: true, button_label: 'Sign in with Acme' } }), [
			{ id: '', type: 'google', buttonLabel: 'Sign in with Acme', loginUrl: '/api/v1/oidc/login' },
		]);
		// an empty list is no list
		assert.equal(parseOidcProviders({ oidc: { enabled: true, providers: [] } }).length, 1);
	});
	it('is empty when sign-in with a provider is off', () => {
		assert.deepEqual(parseOidcProviders({ data: { auth_provider: 'built-in' } }), []);
		assert.deepEqual(parseOidcProviders({ data: { oidc: { enabled: false, providers: NEW_SERVER.data.oidc.providers } } }), []);
		assert.deepEqual(parseOidcProviders(null), []);
	});
	it('skips bad ids and duplicates, treats an unknown type as generic, defaults the label', () => {
		const out = parseOidcProviders({ oidc: { enabled: true, providers: [
			{ id: 'Bad Id', type: 'google' }, { id: 'okta', type: 'saml' }, { id: 'okta', type: 'generic' }, { id: 'ms', type: 'microsoft' }, 'x',
		] } });
		assert.deepEqual(out, [
			{ id: 'okta', type: 'generic', buttonLabel: 'Sign in with single sign-on', loginUrl: '/api/v1/oidc/login?provider=okta' },
			{ id: 'ms', type: 'microsoft', buttonLabel: 'Sign in with Microsoft', loginUrl: '/api/v1/oidc/login?provider=ms' },
		]);
	});
	it('never takes another host as a login URL', () => {
		const out = parseOidcProviders({ oidc: { enabled: true, providers: [
			{ id: 'a', type: 'google', login_url: 'https://evil.example/x' }, { id: 'b', type: 'google', login_url: '//evil.example' }, { id: 'c', type: 'google', login_url: '/\\evil' },
		] } });
		assert.deepEqual(out.map(p => p.loginUrl), ['/api/v1/oidc/login?provider=a', '/api/v1/oidc/login?provider=b', '/api/v1/oidc/login?provider=c']);
	});
});

describe('provider names', () => {
	it('names each type', () => {
		assert.equal(providerName(google), 'Google');
		assert.equal(providerName(microsoft), 'Microsoft');
		assert.equal(providerName(okta), 'Okta');
		assert.equal(providerName({ ...okta, buttonLabel: 'Continue with Acme SSO' }), 'Acme SSO');
		assert.equal(providerName({ ...okta, buttonLabel: 'Corporate login' }), 'Corporate login');
		assert.equal(providerName(null), SSO_FALLBACK_NAME);
	});
	it('finds a provider by id, else the first one', () => {
		assert.equal(providerById([google, microsoft], 'microsoft'), microsoft);
		assert.equal(providerById([google, microsoft], 'nope'), null, 'an unknown id is not Google');
		assert.equal(providerById([google, microsoft], ''), google);
		assert.equal(providerById([], 'google'), null);
		assert.equal(providerNameFor([google, microsoft], 'microsoft'), 'Microsoft');
		assert.equal(providerNameFor([google, microsoft], undefined), 'Google');
		assert.equal(providerNameFor([], 'microsoft'), 'single sign-on');
		assert.equal(providerNameFor([google, microsoft], 'okta'), 'single sign-on');
	});
	it('joins names with "or"', () => {
		assert.equal(joinOr([]), '');
		assert.equal(joinOr(['Google']), 'Google');
		assert.equal(joinOr(['Google', 'Microsoft']), 'Google or Microsoft');
		assert.equal(joinOr(['Google', 'Microsoft', 'Okta']), 'Google, Microsoft or Okta');
		assert.equal(ssoNames([google, microsoft]), 'Google or Microsoft');
		assert.equal(ssoNames([google]), 'Google');
		assert.equal(ssoNames([]), 'single sign-on');
	});
	it('one name: the provider when only one is configured, else "single sign-on"', () => {
		assert.equal(ssoName([google]), 'Google');
		assert.equal(ssoName([google, microsoft]), 'single sign-on');
		assert.equal(ssoName([]), 'single sign-on');
		assert.equal(ssoName(parseOidcProviders(OLD_SERVER)), 'Google');
	});
});

describe('login and admin consent links', () => {
	it('keeps the provider parameter of the login URL', () => {
		assert.equal(oidcLoginHref('https://ui.example.com/', microsoft.loginUrl, '/tunnels'), 'https://ui.example.com/api/v1/oidc/login?provider=microsoft&return_to=%2Ftunnels');
		assert.equal(oidcLoginHref(new URL('https://api.example.net/rport/'), microsoft.loginUrl, undefined), 'https://api.example.net/rport/api/v1/oidc/login?provider=microsoft&return_to=%2Fdashboard');
	});
	it('builds the admin consent link only for a Microsoft provider of the list', () => {
		assert.equal(adminConsentHref('https://ui.example.com/', microsoft), 'https://ui.example.com/api/v1/oidc/admin-consent?provider=microsoft');
		assert.equal(adminConsentHref(new URL('https://api.example.net/rport/'), microsoft), 'https://api.example.net/rport/api/v1/oidc/admin-consent?provider=microsoft');
		assert.equal(adminConsentHref('https://ui.example.com/', microsoft, true), 'https://ui.example.com/api/v1/oidc/admin-consent?provider=microsoft&signup=1',
			'from the signup page: the approval returns there');
		assert.equal(adminConsentHref('https://ui.example.com/', google), null);
		assert.equal(adminConsentHref('https://ui.example.com/', null), null);
	});
	it('picks the Microsoft provider named by the fragment, or the only one', () => {
		assert.equal(adminConsentProvider([google, microsoft], 'microsoft'), microsoft);
		assert.equal(adminConsentProvider([google, microsoft], ''), microsoft);
		assert.equal(adminConsentProvider([google, microsoft], 'google'), null);
		assert.equal(adminConsentProvider([google, microsoft], 'evil'), null);
		assert.equal(adminConsentProvider([google], ''), null);
	});
});

describe('parseOidcFragment with providers', () => {
	it('carries the provider id of a new server', () => {
		assert.deepEqual(parseOidcFragment('#code=abc&return_to=%2Ftunnels&provider=microsoft'), { kind: 'code', code: 'abc', returnTo: '/tunnels', provider: 'microsoft' });
		assert.deepEqual(parseOidcFragment('#error=personal_account&provider=microsoft'), { kind: 'error', reason: 'personal_account', description: '', provider: 'microsoft' });
	});
	it('has no provider from an old server, and drops a malformed one', () => {
		assert.equal((parseOidcFragment('#code=abc') as { provider: string }).provider, '');
		assert.equal((parseOidcFragment('#error=x&provider=%3Cscript%3E') as { provider: string }).provider, '');
	});
	it('reads the end of an administrator\'s approval', () => {
		assert.deepEqual(parseOidcFragment('#admin_consent=granted&provider=microsoft'), { kind: 'admin_consent', granted: true, provider: 'microsoft' });
		assert.deepEqual(parseOidcFragment('#admin_consent=failed&provider=microsoft'), { kind: 'admin_consent', granted: false, provider: 'microsoft' });
		assert.deepEqual(parseOidcFragment('#admin_consent=whatever'), { kind: 'admin_consent', granted: false, provider: '' });
	});
});

describe('error messages name the provider', () => {
	it('uses the provider\'s name', () => {
		assert.match(oidcErrorMessage('account_mismatch', '', 'Microsoft'), /different Microsoft account/);
		assert.doesNotMatch(oidcErrorMessage('account_mismatch', '', 'Microsoft'), /Google/);
		assert.match(oidcErrorMessage('access_denied', '', 'Google'), /Google/);
		assert.match(oidcErrorMessage('weird', 'crafted', 'Microsoft'), /Microsoft.*failed/);
		assert.match(oidcErrorMessage('weird'), /single sign-on/);
	});
	it('explains the Microsoft reasons, never with the description', () => {
		assert.match(oidcErrorMessage('unverified_domain', 'x', 'Microsoft'), /IT administrator/);
		assert.match(oidcErrorMessage('unverified_domain', 'x', 'Microsoft'), /Microsoft Entra/);
		assert.match(oidcErrorMessage('personal_account', 'x', 'Microsoft'), /work or school account/);
		assert.match(oidcErrorMessage('admin_consent_required', 'x', 'Microsoft'), /administrator/);
		assert.match(oidcErrorMessage('operator_provider', 'x', 'Microsoft'), /operators/i);
		assert.match(oidcErrorMessage('wrong_tenant', 'x', 'Microsoft'), /one organization/);
		assert.match(oidcErrorMessage('unknown_provider', 'x', 'Microsoft'), /Reload/);
		for (const r of ['unverified_domain', 'personal_account', 'admin_consent_required', 'operator_provider', 'wrong_tenant', 'unknown_provider']) {
			assert.doesNotMatch(oidcErrorMessage(r, 'Call 555-0100'), /555/, r);
			assert.doesNotMatch(googleSignupErrorMessage(r, 'Call 555-0100'), /555/, r);
			assert.notEqual(googleSignupErrorMessage(r, '', 'Microsoft'), googleSignupErrorMessage('nope', '', 'Microsoft'), r);
		}
	});
	it('names the provider in signup messages', () => {
		assert.match(googleSignupErrorMessage('access_denied', '', 'Microsoft'), /Microsoft/);
		assert.doesNotMatch(googleSignupErrorMessage('access_denied', '', 'Microsoft'), /Google/);
		assert.match(googleSignupErrorMessage('nope', '', 'Microsoft'), /Microsoft/);
	});
	it('says how to sign in when a password is refused', () => {
		assert.equal(oidcRequiredMessage([google]), 'This account signs in with Google. Use the button above.');
		assert.equal(oidcRequiredMessage([google, microsoft]), 'This account signs in with Google or Microsoft. Use one of the buttons above.');
	});
});

describe('signup fragment with providers', () => {
	it('carries the provider id', () => {
		assert.deepEqual(parseGoogleSignupFragment('#status=completed&organization=acme&email=a%40b.c&provider=microsoft'), {
			kind: 'completed', organization: 'acme', organizationName: 'acme', email: 'a@b.c', provider: 'microsoft',
		});
		assert.equal((parseGoogleSignupFragment('#error=personal_account&provider=microsoft') as { provider: string }).provider, 'microsoft');
		assert.equal((parseGoogleSignupFragment('#status=awaiting_approval') as { provider: string }).provider, '');
	});
	it('keeps the provider parameter of a signup URL', () => {
		assert.equal(googleSignupHref('https://ui.example.com/', '/api/v1/oidc/signup?provider=microsoft', 'Acme'), 'https://ui.example.com/api/v1/oidc/signup?provider=microsoft&organization=Acme');
	});
});

describe('signup provider help', () => {
	const g = { id: 'google', type: 'google' as const, buttonLabel: 'Continue with Google', signupUrl: '/s' };
	const m = { id: 'microsoft', type: 'microsoft' as const, buttonLabel: 'Continue with Microsoft', signupUrl: '/s' };
	it('says Google confirms the address, as before', () => {
		assert.deepEqual(signupProviderHelp('Google', [g]), ['Google confirms your email address, so no link is mailed.']);
	});
	it('says a code may be mailed and what Microsoft needs, in one grammatical sentence for both', () => {
		const lines = signupProviderHelp('Google or Microsoft', [g, m]);
		assert.match(lines[0]!, /^Google or Microsoft confirms your email address, so usually nothing is mailed\. If it can’t, we email you a code\.$/);
		assert.match(lines[1]!, /personal accounts aren’t accepted/);
		assert.match(lines[1]!, /administrator may have to approve Procy first/);
		assert.equal(signupProviderHelp('Microsoft', [m]).length, 2);
		assert.equal(signupProviderHelp('Okta', [{ ...m, id: 'okta', type: 'generic' }]).length, 1, 'no Microsoft note without Microsoft');
		assert.deepEqual(signupProviderHelp('', []), []);
	});
});

describe('signup providers', () => {
	const base = { enabled: true, google_signup: true, google_signup_url: '/api/v1/oidc/signup', google_button_label: 'Continue with Google' };
	it('falls back to the legacy single button of an old server', () => {
		assert.deepEqual(signupProviders(parseSignupConfig({ data: base })), [
			{ id: '', type: 'google', buttonLabel: 'Continue with Google', signupUrl: '/api/v1/oidc/signup' },
		]);
		assert.deepEqual(signupProviders(parseSignupConfig({ data: { ...base, google_signup: false } })), []);
		assert.deepEqual(signupProviders(null), []);
	});
	it('reads one button per provider of a new server', () => {
		const cfg = parseSignupConfig({ data: { ...base, oidc_signup_providers: [
			{ id: 'google', type: 'google', button_label: 'Continue with Google', signup_url: '/api/v1/oidc/signup?provider=google' },
			{ id: 'microsoft', type: 'microsoft', button_label: 'Continue with Microsoft', signup_url: 'https://evil.example/' },
			{ id: 'BAD', type: 'google' },
		] } });
		assert.deepEqual(signupProviders(cfg), [
			{ id: 'google', type: 'google', buttonLabel: 'Continue with Google', signupUrl: '/api/v1/oidc/signup?provider=google' },
			{ id: 'microsoft', type: 'microsoft', buttonLabel: 'Continue with Microsoft', signupUrl: '/api/v1/oidc/signup?provider=microsoft' },
		]);
	});
	it('labels signups by provider in the operators\' queue', () => {
		const rows = parseSignups({ data: [
			{ id: '1', email: 'a@b.c', method: 'google' }, { id: '2', email: 'a@b.c', method: 'microsoft' }, { id: '3', email: 'a@b.c', method: 'oidc' }, { id: '4', email: 'a@b.c' },
		] });
		assert.deepEqual(rows.map(r => r.method), ['google', 'microsoft', 'oidc', 'email']);
		const via = (i: number) => signupFacts(rows[i]!).filter(f => f.text.startsWith('via ')).map(f => f.text);
		assert.deepEqual([via(0), via(1), via(2), via(3)], [['via Google'], ['via Microsoft'], ['via single sign-on'], []]);
	});
});

describe('sign-in method labels from the configured providers', () => {
	it('names the one provider, else "single sign-on"', () => {
		assert.equal(signInLabel('both', 'Google'), 'Password and Google');
		assert.equal(signInLabel('oidc', 'Google'), 'Google only');
		assert.equal(signInLabel('both', ssoName([google, microsoft])), 'Password and single sign-on');
		assert.equal(signInLabel('oidc', ssoName([google, microsoft])), 'Single sign-on only');
		assert.equal(signInLabel('password', 'Google'), 'Password only');
	});
	it('labels how the session signed in', () => {
		assert.equal(authMethodLabel('oidc', 'Microsoft'), 'Microsoft');
		assert.equal(authMethodLabel('password', 'Microsoft'), 'Password');
	});
	it('labels a member in the operator console', () => {
		const m = { signIn: 'both' as const, hasPassword: true, oidcLinked: true };
		assert.equal(signInMethodLabel(m, false, 'single sign-on'), 'Password or single sign-on');
		assert.equal(signInMethodLabel({ ...m, signIn: 'oidc' }, false, 'Microsoft'), 'Microsoft');
		assert.equal(signInMethodLabel(m), 'Password or Google', 'old callers: Google');
	});
});

describe('organization sign-in providers', () => {
	it('reads the labels of a new server, none from an old one', () => {
		assert.deepEqual(parseOrgSignIn({ data: { require_oidc: false, oidc_enabled: true, providers: ['Google', 'Microsoft', 3] } }), {
			requireOidc: false, oidcEnabled: true, providers: ['Google', 'Microsoft'],
		});
		assert.deepEqual(parseOrgSignIn({ data: { require_oidc: false, oidc_enabled: true } })?.providers, []);
	});
	it('builds the title from the labels, else from the sign-in providers', () => {
		assert.equal(requireOidcTitle(['Google', 'Microsoft'], [google]), 'Require Google or Microsoft sign-in');
		assert.equal(requireOidcTitle(['Sign in with Okta'], []), 'Require Okta sign-in');
		assert.equal(requireOidcTitle([], parseOidcProviders(OLD_SERVER)), 'Require Google sign-in', 'old server: as today');
		assert.equal(requireOidcTitle([], []), 'Require single sign-on');
	});
});

describe('linked identities', () => {
	it('reads GET …/oidc-identities', () => {
		assert.deepEqual(parseOidcIdentities({ data: [
			{ provider: 'google', provider_label: 'Google', email: 'a@b.c', linked_at: '2026-12-01T00:00:00Z', last_login_at: null },
			{ provider: 'microsoft', email: 'a@b.c' },
			{ provider: '', provider_label: 'Okta', email: 'old@b.c' },
			{ provider: '', email: 'unknown@b.c' },
			'x',
		] }), [
			{ provider: 'google', providerLabel: 'Google', email: 'a@b.c', linkedAt: '2026-12-01T00:00:00Z', lastLoginAt: '' },
			{ provider: 'microsoft', providerLabel: 'microsoft', email: 'a@b.c', linkedAt: '', lastLoginAt: '' },
			// a provider no longer configured: still shown, by its label
			{ provider: '', providerLabel: 'Okta', email: 'old@b.c', linkedAt: '', lastLoginAt: '' },
			{ provider: '', providerLabel: 'single sign-on', email: 'unknown@b.c', linkedAt: '', lastLoginAt: '' },
		]);
		assert.deepEqual(parseOidcIdentities([]), []);
		assert.deepEqual(parseOidcIdentities(null), []);
	});
});

describe('members of one organization with different providers', () => {
	const id = (provider: string, providerLabel: string) => ({ provider, providerLabel, email: 'a@b.c', linkedAt: '', lastLoginAt: '' });
	it('says which providers a member has linked, never Google for everyone', () => {
		assert.equal(linkedProvidersLabel([id('microsoft', 'Microsoft')]), 'Microsoft linked');
		assert.equal(linkedProvidersLabel([id('google', 'Google')]), 'Google linked');
		assert.equal(linkedProvidersLabel([id('google', 'Google'), id('microsoft', 'Microsoft')]), 'Google and Microsoft linked');
		assert.equal(linkedProvidersLabel([id('google', 'Google'), id('microsoft', 'Microsoft'), id('', 'Okta')]), 'Google, Microsoft and Okta linked');
		assert.equal(linkedProvidersLabel([]), 'Single sign-on (not linked yet)');
	});
	it('reads the provider ids of the users list', () => {
		assert.equal(linkedProviderIdsLabel([google, microsoft], ['microsoft']), 'Microsoft linked');
		assert.equal(linkedProviderIdsLabel([google, microsoft], ['google', 'microsoft']), 'Google and Microsoft linked');
		assert.equal(linkedProviderIdsLabel([google, microsoft], ['removed']), 'Sign-in linked');
		assert.equal(linkedProviderIdsLabel([], ['google']), 'Sign-in linked', 'providers not loaded yet');
	});
	it('labels the method neutrally when several providers are configured', () => {
		const sso = ssoName([google, microsoft]);
		assert.equal(signInLabel('both', sso), 'Password and single sign-on');
		assert.equal(signInLabel('oidc', sso), 'Single sign-on only');
		assert.doesNotMatch(signInLabel('both', sso), /Google/);
		assert.equal(signInMethodLabel({ signIn: 'oidc', hasPassword: false, oidcLinked: true }, false, sso), 'Single sign-on');
		assert.equal(signInMethodLabel({ signIn: 'both', hasPassword: true, oidcLinked: false }, false, sso), 'Password');
		assert.equal(signInMethodLabel({ signIn: 'both', hasPassword: true, oidcLinked: null }, true, sso), 'Single sign-on');
	});
	it('reads the short names of GET /organization/sign-in', () => {
		assert.equal(requireOidcTitle(parseOrgSignIn({ require_oidc: true, providers: ['Google', 'Microsoft'] })!.providers, []), 'Require Google or Microsoft sign-in');
	});
});

describe('ssoSignInPhrase', () => {
	it('names the providers, else plain single sign-on', async () => {
		const { ssoSignInPhrase } = await import('../utils/oidc.ts');
		assert.equal(ssoSignInPhrase('Google or Microsoft'), 'Google or Microsoft sign-in');
		assert.equal(ssoSignInPhrase('single sign-on'), 'single sign-on');
	});
});

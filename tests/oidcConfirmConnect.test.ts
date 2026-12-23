import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	confirmEmailFailure, confirmEmailSent, needsEmailPrompt, typedEmailReady, typedConfirmPrompt,
	confirmCodeReady, confirmFailure, confirmLocation, confirmPrompt, connectableProviders, connectedMessage, connectFinishErrorMessage,
	connectStartFailure, connectStartHref, firstApiError, googleSignupErrorMessage, normalizeConfirmCode, oidcConnectErrorMessage,
	oidcErrorMessage, parseConnectedIdentity, parseGoogleSignupFragment, parseOidcFragment, sameOriginUrl, type OidcIdentity,
	type OidcProviderEntry,
} from '../utils/oidc.ts';
import { clearSavedOrganization, signupProviderFor, readSavedOrganization, saveOrganization, SIGNUP_ORG_KEY, signupOrgParam } from '../utils/signup.ts';

const google: OidcProviderEntry = { id: 'google', type: 'google', buttonLabel: 'Sign in with Google', loginUrl: '/api/v1/oidc/login?provider=google' };
const microsoft: OidcProviderEntry = { id: 'microsoft', type: 'microsoft', buttonLabel: 'Sign in with Microsoft', loginUrl: '/api/v1/oidc/login?provider=microsoft' };
const okta: OidcProviderEntry = { id: 'okta', type: 'generic', buttonLabel: 'Sign in with Okta', loginUrl: '/api/v1/oidc/login?provider=okta' };

const NEW_REASONS = ['email_confirmation_unavailable', 'confirmation_limited', 'confirmation_failed', 'other_provider', 'reauth_required', 'connect_mismatch'];

describe('email confirmation fragment', () => {
	it('reads #confirm on the sign-in page', () => {
		assert.deepEqual(parseOidcFragment('#confirm=tok123&email=a%40b.c&provider=okta&return_to=%2Ftunnels'), {
			kind: 'confirm', token: 'tok123', email: 'a@b.c', provider: 'okta', returnTo: '/tunnels', needsEmail: false, organizationName: '',
		});
		assert.deepEqual(parseOidcFragment('confirm=tok&email=a%40b.c'), { kind: 'confirm', token: 'tok', email: 'a@b.c', provider: '', returnTo: '/dashboard', needsEmail: false, organizationName: '' });
	});
	it('reads #confirm on the signup page', () => {
		assert.deepEqual(parseGoogleSignupFragment('#confirm=tok123&email=a%40b.c&provider=okta'), {
			kind: 'confirm', token: 'tok123', email: 'a@b.c', provider: 'okta', returnTo: '/dashboard', needsEmail: false, organizationName: '',
		});
	});
	it('an error wins over a token', () => {
		assert.equal(parseOidcFragment('#error=x&confirm=tok').kind, 'error');
		assert.equal(parseGoogleSignupFragment('#error=x&confirm=tok').kind, 'error');
	});
	it('an empty token is no confirmation', () => {
		assert.equal(parseOidcFragment('#confirm=&email=a%40b.c').kind, 'none');
		assert.equal(parseGoogleSignupFragment('#confirm=%20&email=a%40b.c').kind, 'none');
	});
	it('names the address and the provider', () => {
		assert.equal(confirmPrompt('a@b.c', 'Okta'), 'Okta didn’t confirm this address for us. We sent a code to a@b.c. Enter it to confirm the address.');
		assert.equal(confirmPrompt('', 'Okta'), 'Okta didn’t confirm this address for us. We sent a code to your email address. Enter it to confirm the address.');
	});
	it('takes digits only', () => {
		assert.equal(normalizeConfirmCode(' 123 456 '), '123456');
		assert.equal(normalizeConfirmCode('123-456'), '123456');
		assert.equal(confirmCodeReady('123456'), true);
		assert.equal(confirmCodeReady('123 456'), true);
		assert.equal(confirmCodeReady('12a456'), false);
		assert.equal(confirmCodeReady('123'), false);
		assert.equal(confirmCodeReady(''), false);
	});
});

describe('the location after confirming', () => {
	const here = 'https://procy.example/auth/oidc';
	it('only goes to the same origin', () => {
		assert.equal(sameOriginUrl('https://procy.example/auth/oidc#code=abc', here), 'https://procy.example/auth/oidc#code=abc');
		assert.equal(sameOriginUrl('https://evil.example/auth/oidc#code=abc', here), null);
		assert.equal(sameOriginUrl('http://procy.example/auth/oidc#code=abc', here), null, 'another scheme is another origin');
		assert.equal(sameOriginUrl('https://procy.example:8443/auth/oidc', here), null, 'another port is another origin');
		assert.equal(sameOriginUrl('//evil.example/x', here), null);
		assert.equal(sameOriginUrl('javascript:alert(1)', here), null);
		assert.equal(sameOriginUrl('not a url', 'not a url either'), null);
		assert.equal(sameOriginUrl(42, here), null);
		assert.equal(sameOriginUrl('', here), null);
	});
	it('reads data.location of POST /oidc/confirm', () => {
		assert.equal(confirmLocation({ data: { location: 'https://procy.example/auth/signup/google#status=completed' } }, here), 'https://procy.example/auth/signup/google#status=completed');
		assert.equal(confirmLocation({ data: { location: 'https://evil.example/' } }, here), null);
		assert.equal(confirmLocation({ data: {} }, here), null);
		assert.equal(confirmLocation(null, here), null);
	});
});

describe('a refused confirmation code', () => {
	it('lets the person retry a wrong code, with the server\'s title', () => {
		assert.deepEqual(confirmFailure(400, 'invalid_code', '2 attempts left.'), { kind: 'retry', message: 'That code isn’t right. 2 attempts left.' });
		assert.deepEqual(confirmFailure(400, 'invalid_code', ''), { kind: 'retry', message: 'That code isn’t right.' });
	});
	it('starts again when expired or limited', () => {
		assert.equal(confirmFailure(410, 'confirmation_expired', '').kind, 'restart');
		assert.match(confirmFailure(410, 'confirmation_expired', '').message, /expired/);
		assert.equal(confirmFailure(429, 'confirmation_limited', '').kind, 'restart');
		assert.match(confirmFailure(429, 'confirmation_limited', '').message, /Too many/);
	});
	it('is generic otherwise, without the server\'s text', () => {
		assert.equal(confirmFailure(500, 'boom', 'internal detail').kind, 'failed');
		assert.doesNotMatch(confirmFailure(500, 'boom', 'internal detail').message, /internal detail/);
		assert.equal(confirmFailure(400, 'other', 'x').kind, 'failed');
		assert.equal(confirmFailure(undefined, '', '').kind, 'failed');
	});
	it('reads the first error of an API answer', () => {
		assert.deepEqual(firstApiError({ data: { errors: [{ code: 'invalid_code', title: '2 attempts left.', detail: '' }] } }), { code: 'invalid_code', title: '2 attempts left.', detail: '' });
		assert.deepEqual(firstApiError({ data: 'html' }), { code: '', title: '', detail: '' });
		assert.deepEqual(firstApiError(null), { code: '', title: '', detail: '' });
	});
});

describe('the new error reasons', () => {
	it('have their own messages, on both pages', () => {
		for (const r of NEW_REASONS) {
			assert.notEqual(oidcErrorMessage(r, '', 'Okta'), oidcErrorMessage('nope', '', 'Okta'), r);
			assert.notEqual(googleSignupErrorMessage(r, '', 'Okta'), googleSignupErrorMessage('nope', '', 'Okta'), r);
		}
		assert.match(oidcErrorMessage('email_confirmation_unavailable', '', 'Okta'), /can’t send email/);
		assert.match(oidcErrorMessage('email_confirmation_unavailable', '', 'Okta'), /password/);
		assert.match(oidcErrorMessage('confirmation_limited', '', 'Okta'), /later/);
		assert.match(oidcErrorMessage('confirmation_failed', '', 'Okta'), /start again/i);
		assert.match(oidcErrorMessage('other_provider', '', 'Okta'), /connect Okta from your profile/);
		assert.match(oidcErrorMessage('reauth_required', '', 'Okta'), /sign in again/i);
		assert.match(oidcErrorMessage('connect_mismatch', '', 'Okta'), /another/);
	});
	it('never echo the description, except other_provider', () => {
		for (const r of NEW_REASONS.filter(x => x !== 'other_provider')) {
			assert.doesNotMatch(oidcErrorMessage(r, 'Call 555-0100'), /555/, r);
			assert.doesNotMatch(googleSignupErrorMessage(r, 'Call 555-0100'), /555/, r);
			assert.doesNotMatch(oidcConnectErrorMessage(r, 'Call 555-0100', 'Okta'), /555/, r);
		}
		assert.match(oidcErrorMessage('other_provider', 'This account signs in with Google.', 'Okta'), /connect Okta from your profile\. This account signs in with Google\.$/);
		assert.match(googleSignupErrorMessage('other_provider', 'This account signs in with Google.', 'Okta'), /This account signs in with Google\.$/);
	});
	it('keeps a description short and on one line', () => {
		const m = oidcErrorMessage('other_provider', `a\n\nb ${'x'.repeat(1000)}`, 'Okta');
		assert.doesNotMatch(m, /\n/);
		assert.ok(m.length < 500);
	});
});

describe('the account connection fragment', () => {
	it('reads #connect, never as a sign-in', () => {
		assert.deepEqual(parseOidcFragment('#connect=c0de&provider=microsoft&return_to=%2Fprofile'), { kind: 'connect', code: 'c0de', provider: 'microsoft', returnTo: '/profile' });
		assert.deepEqual(parseOidcFragment('#connect=c0de&provider=microsoft'), { kind: 'connect', code: 'c0de', provider: 'microsoft', returnTo: '/profile' });
		assert.deepEqual(parseOidcFragment('#connect=c0de&return_to=https%3A%2F%2Fevil.example'), { kind: 'connect', code: 'c0de', provider: '', returnTo: '/profile' });
	});
	it('reads connect errors (connect=1)', () => {
		assert.deepEqual(parseOidcFragment('#error=access_denied&provider=okta&connect=1'), { kind: 'connect_error', reason: 'access_denied', description: '', provider: 'okta' });
		assert.equal(parseOidcFragment('#error=access_denied&provider=okta').kind, 'error');
		assert.equal(parseOidcFragment('#error=access_denied&connect=0').kind, 'error');
	});
	it('words connect errors as a connection', () => {
		assert.match(oidcConnectErrorMessage('access_denied', '', 'Okta'), /Connecting.*Okta.*canceled/);
		assert.match(oidcConnectErrorMessage('account_mismatch', '', 'Okta'), /another Procy account/);
		assert.match(oidcConnectErrorMessage('weird', 'crafted', 'Okta'), /Connecting.*Okta/);
		assert.doesNotMatch(oidcConnectErrorMessage('weird', 'crafted', 'Okta'), /crafted/);
		assert.match(oidcConnectErrorMessage('reauth_required', '', 'Okta'), /sign in again/i);
	});
});

describe('starting a connection from the profile', () => {
	const ids = (...providers: string[]): OidcIdentity[] => providers.map(provider => ({ provider, providerLabel: provider, email: '', linkedAt: '', lastLoginAt: '' }));
	it('offers the configured providers without a linked identity', () => {
		assert.deepEqual(connectableProviders([google, microsoft, okta], ids('microsoft')), [google, okta]);
		assert.deepEqual(connectableProviders([google, microsoft], ids('google', 'microsoft')), []);
		assert.deepEqual(connectableProviders([{ ...google, id: '' }], []), [], 'an older server\'s one provider has no id');
	});
	it('builds the absolute URL from a path of the API', () => {
		assert.equal(connectStartHref('https://ui.example.com/', { data: { url: '/api/v1/oidc/login?connect=xyz' } }), 'https://ui.example.com/api/v1/oidc/login?connect=xyz');
		assert.equal(connectStartHref(new URL('https://api.example.net/rport/'), { data: { url: '/api/v1/oidc/login?connect=xyz' } }), 'https://api.example.net/rport/api/v1/oidc/login?connect=xyz');
	});
	it('never goes to another host', () => {
		assert.equal(connectStartHref('https://ui.example.com/', { data: { url: 'https://evil.example/x' } }), null);
		assert.equal(connectStartHref('https://ui.example.com/', { data: { url: '//evil.example/x' } }), null);
		assert.equal(connectStartHref('https://ui.example.com/', { data: { url: '/\\evil.example' } }), null);
		assert.equal(connectStartHref('https://ui.example.com/', { data: {} }), null);
		assert.equal(connectStartHref('https://ui.example.com/', null), null);
	});
	it('reads why the server refused', () => {
		assert.deepEqual(connectStartFailure(404, '', 'Okta'), { kind: 'unsupported' });
		assert.deepEqual(connectStartFailure(405, '', 'Okta'), { kind: 'unsupported' });
		assert.equal(connectStartFailure(404, 'unknown_provider', 'Okta').kind, 'failed');
		assert.deepEqual(connectStartFailure(403, 'reauth_required', 'Okta'), { kind: 'reauth', message: 'For your security, sign in again, then connect the account.' });
		assert.match((connectStartFailure(409, 'already_linked', 'Okta') as { message: string }).message, /already/);
		assert.match((connectStartFailure(500, '', 'Okta') as { message: string }).message, /Okta/);
	});
});

describe('finishing a connection', () => {
	it('reads the linked identity', () => {
		assert.deepEqual(parseConnectedIdentity({ data: { provider: 'okta', provider_label: 'Okta', email: 'a@b.c', linked_at: 't', last_login_at: null } }), {
			provider: 'okta', providerLabel: 'Okta', email: 'a@b.c', linkedAt: 't', lastLoginAt: '',
		});
		assert.equal(parseConnectedIdentity({ data: null }), null);
	});
	it('says what was connected', () => {
		assert.equal(connectedMessage('Okta', 'a@b.c'), 'Connected Okta (a@b.c)');
		assert.equal(connectedMessage('Okta', ''), 'Connected Okta');
	});
	it('explains refusals', () => {
		assert.match(connectFinishErrorMessage(403, 'connect_mismatch', 'Okta'), /another/);
		assert.match(connectFinishErrorMessage(410, 'connect_expired', 'Okta'), /expired/);
		assert.match(connectFinishErrorMessage(409, 'account_mismatch', 'Okta'), /This Okta account is linked to another Procy account, or yours already has one/);
		assert.match(connectFinishErrorMessage(500, '', 'Okta'), /Okta/);
	});
});

describe('a typed address (needs_email)', () => {
	it('reads #confirm=…&needs_email=1 on both pages', () => {
		assert.deepEqual(parseOidcFragment('#confirm=tok&needs_email=1&provider=okta'), {
			kind: 'confirm', token: 'tok', email: '', provider: 'okta', returnTo: '/dashboard', needsEmail: true, organizationName: '',
		});
		assert.deepEqual(parseGoogleSignupFragment('#confirm=tok&needs_email=1&provider=microsoft&organization_name=Acme%20Co'), {
			kind: 'confirm', token: 'tok', email: '', provider: 'microsoft', returnTo: '/dashboard', needsEmail: true, organizationName: 'Acme Co',
		});
		assert.equal((parseOidcFragment('#confirm=tok&needs_email=0') as { needsEmail: boolean }).needsEmail, false);
	});
	it('asks for the work address, naming the provider', () => {
		assert.equal(needsEmailPrompt('Microsoft'), 'Microsoft didn’t send an email address for this account. Enter your work address and we’ll send you a code to confirm it.');
	});
	it('only says the code was sent, never that the address is confirmed', () => {
		assert.equal(typedConfirmPrompt('a@b.c'), 'The code was sent to a@b.c. Enter it to confirm the address.');
		assert.doesNotMatch(typedConfirmPrompt('a@b.c'), /confirmed/);
	});
	it('checks the typed address before sending', () => {
		assert.equal(typedEmailReady(' ann@acme.test '), true);
		assert.equal(typedEmailReady('ann'), false);
		assert.equal(typedEmailReady(''), false);
	});
	it('reads the address the code went to, else the typed one', () => {
		assert.equal(confirmEmailSent({ data: { email: 'ann@acme.test' } }, 'Ann@Acme.test'), 'ann@acme.test');
		assert.equal(confirmEmailSent({ data: {} }, ' Ann@Acme.test '), 'Ann@Acme.test');
	});
	it('reads why POST /oidc/confirm/email refused', () => {
		assert.deepEqual(confirmEmailFailure(400, 'invalid_email', 'Use your work address.'), { kind: 'retry', message: 'That address can’t be used. Use your work address.' });
		assert.deepEqual(confirmEmailFailure(400, 'invalid_email', ''), { kind: 'retry', message: 'That address can’t be used.' });
		assert.equal(confirmEmailFailure(410, 'confirmation_expired', '').kind, 'restart');
		assert.equal(confirmEmailFailure(429, 'confirmation_limited', '').kind, 'restart');
		assert.equal(confirmEmailFailure(500, '', 'secret').kind, 'failed');
		assert.doesNotMatch(confirmEmailFailure(500, '', 'secret').message, /secret/);
	});
	it('has messages for email_required (with its description) and invalid_email', () => {
		for (const r of ['email_required', 'invalid_email']) {
			assert.notEqual(oidcErrorMessage(r, '', 'Okta'), oidcErrorMessage('nope', '', 'Okta'), r);
			assert.notEqual(googleSignupErrorMessage(r, '', 'Okta'), googleSignupErrorMessage('nope', '', 'Okta'), r);
		}
		assert.match(oidcErrorMessage('email_required', 'This server can’t send email.', 'Okta'), /Okta didn’t send an email address.* This server can’t send email\.$/);
		assert.match(googleSignupErrorMessage('email_required', 'This server can’t send email.', 'Okta'), /This server can’t send email\.$/);
		assert.doesNotMatch(oidcErrorMessage('email_required', 'a\nb', 'Okta'), /\n/);
		assert.ok(oidcErrorMessage('email_required', 'x'.repeat(1000), 'Okta').length < 500);
		assert.doesNotMatch(oidcErrorMessage('invalid_email', 'Call 555-0100', 'Okta'), /555/);
	});
});

describe('signup: the organization survives the round trip', () => {
	it('carries organization_name on errors', () => {
		assert.deepEqual(parseGoogleSignupFragment('#error=admin_consent_required&provider=microsoft&organization_name=Acme%20Co'), {
			kind: 'error', reason: 'admin_consent_required', description: '', provider: 'microsoft', organizationName: 'Acme Co',
		});
	});
	it('reads the admin consent return on the signup page', () => {
		assert.deepEqual(parseGoogleSignupFragment('#admin_consent=granted&provider=microsoft'), { kind: 'admin_consent', granted: true, provider: 'microsoft', organizationName: '' });
		assert.deepEqual(parseGoogleSignupFragment('#admin_consent=failed&provider=microsoft&organization_name=Acme'), { kind: 'admin_consent', granted: false, provider: 'microsoft', organizationName: 'Acme' });
	});
	it('keeps a usable organization name only', () => {
		assert.equal(signupOrgParam('  Acme Co  '), 'Acme Co');
		assert.equal(signupOrgParam(['Acme']), 'Acme');
		assert.equal(signupOrgParam('x'.repeat(201)), '');
		assert.equal(signupOrgParam(3), '');
	});
	it('saves, reads and clears it in storage', () => {
		const m = new Map<string, string>();
		const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
		assert.equal(SIGNUP_ORG_KEY, 'procy.signup.organization');
		assert.equal(readSavedOrganization(storage), '');
		saveOrganization(storage, ' Acme ');
		assert.equal(m.get(SIGNUP_ORG_KEY), 'Acme');
		assert.equal(readSavedOrganization(storage), 'Acme');
		saveOrganization(storage, '  ');
		assert.equal(readSavedOrganization(storage), '', 'an emptied field forgets it');
		saveOrganization(storage, 'Acme');
		clearSavedOrganization(storage);
		assert.equal(readSavedOrganization(storage), '');
	});
	it('never throws when storage is blocked', () => {
		const fail = (): never => {
			throw new Error('no');
		};
		const broken = { getItem: fail, setItem: fail, removeItem: fail };
		assert.equal(readSavedOrganization(broken), '');
		saveOrganization(broken, 'Acme');
		clearSavedOrganization(broken);
		assert.equal(readSavedOrganization(null), '');
	});
});

describe('the provider a signup restarts with', () => {
	const g = { id: 'google', type: 'google' as const, buttonLabel: 'Continue with Google', signupUrl: '/api/v1/oidc/signup?provider=google' };
	const m = { id: 'microsoft', type: 'microsoft' as const, buttonLabel: 'Continue with Microsoft', signupUrl: '/api/v1/oidc/signup?provider=microsoft' };
	it('is the one the fragment names, or the only/legacy one', () => {
		assert.equal(signupProviderFor([g, m], 'microsoft'), m);
		assert.equal(signupProviderFor([g, m], 'okta'), null);
		assert.equal(signupProviderFor([g, m], ''), null, 'several and none named: no guess');
		assert.equal(signupProviderFor([g], ''), g);
		assert.equal(signupProviderFor([], 'google'), null);
	});
});

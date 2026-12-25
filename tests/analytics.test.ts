import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	analyticsAllowed, analyticsPath, CONSENT_DEFAULTS, CONSENT_MAX_AGE_MS, consentUpdate, cookieDomains, gaCookieNames,
	gtmScriptUrl, keyEvent, keyEventAllowed, needsFullPageLoad, pageViewEvent, pageViewOnAccept, parseGtmContainerId, parseStoredConsent,
	serializeConsent, splitFullPath,
} from '../utils/analytics.ts';

const at = (fullPath: string) => splitFullPath(fullPath);

describe('parseGtmContainerId', () => {
	it('reads analytics.gtm_container_id of GET /auth/provider', () => {
		assert.equal(parseGtmContainerId({ data: { auth_provider: 'built-in', analytics: { gtm_container_id: 'GTM-W5KPHR34' } } }), 'GTM-W5KPHR34');
		assert.equal(parseGtmContainerId({ analytics: { gtm_container_id: ' GTM-ABC1234 ' } }), 'GTM-ABC1234');
	});
	it('is off without it (self-hosted servers) or for anything that is not a container ID', () => {
		assert.equal(parseGtmContainerId({ data: { auth_provider: 'built-in', max_token_lifetime: 0 } }), null);
		assert.equal(parseGtmContainerId(null), null);
		assert.equal(parseGtmContainerId({ data: { analytics: { gtm_container_id: '' } } }), null);
		assert.equal(parseGtmContainerId({ data: { analytics: { gtm_container_id: 'G-ABC1234' } } }), null);
		assert.equal(parseGtmContainerId({ data: { analytics: { gtm_container_id: 'GTM-X\'+alert(1)+\'' } } }), null);
		assert.equal(parseGtmContainerId({ data: { analytics: { gtm_container_id: 42 } } }), null);
	});
});

describe('gtmScriptUrl', () => {
	it('is the standard gtm.js URL of a container', () => {
		assert.equal(gtmScriptUrl('GTM-W5KPHR34'), 'https://www.googletagmanager.com/gtm.js?id=GTM-W5KPHR34');
		assert.equal(gtmScriptUrl('GTM-W5KPHR34&l=x'), null);
	});
});

describe('splitFullPath', () => {
	it('splits path, query and fragment', () => {
		assert.deepEqual(at('/auth/oidc?x=1#code=abc&return_to=/dashboard'), { path: '/auth/oidc', search: '?x=1', hash: '#code=abc&return_to=/dashboard' });
		assert.deepEqual(at('/auth#a?b'), { path: '/auth', search: '', hash: '#a?b' });
		assert.deepEqual(at('/'), { path: '/', search: '', hash: '' });
		assert.deepEqual(at(''), { path: '/', search: '', hash: '' });
	});
});

describe('analyticsPath', () => {
	it('keeps the path only', () => {
		assert.equal(analyticsPath('/Auth/'), '/auth');
		assert.equal(analyticsPath('/auth/confirm-email?token=secret'), '/auth/confirm-email');
		assert.equal(analyticsPath('/auth/oidc#code=secret'), '/auth/oidc');
		assert.equal(analyticsPath('/'), '/');
		assert.equal(analyticsPath('//'), '/');
	});
});

describe('analyticsAllowed', () => {
	it('allows the public pages, signed out, with a clean URL', () => {
		for (const p of ['/', '/auth', '/auth/', '/signup', '/signup/verify', '/auth/oidc', '/auth/signup/google', '/auth/signup/verify', '/auth/signup/cancel-deletion', '/auth/confirm-email']) {
			assert.equal(analyticsAllowed(at(p), false), true, p);
		}
		// An in-page anchor of the home page.
		assert.equal(analyticsAllowed(at('/#plans'), false), true);
	});
	it('never allows the app', () => {
		for (const p of ['/dashboard', '/dashboard/abc-123', '/tunnels', '/settings', '/operator', '/operator/organizations/acme', '/profile', '/billing', '/execute', '/authx', '/auth/other']) {
			assert.equal(analyticsAllowed(at(p), false), false, p);
		}
	});
	it('never allows a signed-in user, even on a public page', () => {
		assert.equal(analyticsAllowed(at('/'), true), false);
		assert.equal(analyticsAllowed(at('/auth/confirm-email'), true), false);
	});
	it('never allows a URL with a query string or a fragment with parameters (codes, tokens, next=)', () => {
		assert.equal(analyticsAllowed(at('/auth/oidc#code=secret&return_to=/dashboard'), false), false);
		assert.equal(analyticsAllowed(at('/auth/oidc#error=access_denied'), false), false);
		assert.equal(analyticsAllowed(at('/auth/signup/google#status=completed&email=a@b.c'), false), false);
		assert.equal(analyticsAllowed(at('/auth/confirm-email?token=secret'), false), false);
		assert.equal(analyticsAllowed(at('/auth?next=/dashboard/device-id'), false), false);
		assert.equal(analyticsAllowed(at('/signup/verify?token=secret'), false), false);
		assert.equal(analyticsAllowed(at('/#a&b'), false), false);
	});
});

describe('needsFullPageLoad', () => {
	it('leaves a document with Tag Manager for any page that may not have it', () => {
		assert.equal(needsFullPageLoad(true, at('/dashboard'), true), true);
		assert.equal(needsFullPageLoad(true, at('/dashboard'), false), true);
		assert.equal(needsFullPageLoad(true, at('/auth'), true), true);
		assert.equal(needsFullPageLoad(true, at('/auth?next=/tunnels'), false), true);
	});
	it('stays a single-page navigation between public pages, or without Tag Manager', () => {
		assert.equal(needsFullPageLoad(true, at('/signup'), false), false);
		assert.equal(needsFullPageLoad(true, at('/#plans'), false), false);
		assert.equal(needsFullPageLoad(false, at('/dashboard'), true), false);
	});
});

describe('pageViewEvent', () => {
	it('carries the path only', () => {
		assert.deepEqual(pageViewEvent('/Auth/?next=/x#y', 'https://procy.sh/', 'Login · Procy'), {
			event: 'procy_page_view',
			page_path: '/auth',
			page_location: 'https://procy.sh/auth',
			page_title: 'Login · Procy',
		});
	});
});

describe('consent', () => {
	const now = Date.UTC(2026, 10, 29);
	it('defaults everything to denied, with wait_for_update', () => {
		assert.deepEqual(CONSENT_DEFAULTS, { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', wait_for_update: 500 });
	});
	it('updates analytics_storage only', () => {
		assert.deepEqual(consentUpdate('granted'), { analytics_storage: 'granted' });
		assert.deepEqual(consentUpdate('denied'), { analytics_storage: 'denied' });
	});
	it('round-trips a stored choice', () => {
		assert.equal(parseStoredConsent(serializeConsent('granted', now), now), 'granted');
		assert.equal(parseStoredConsent(serializeConsent('denied', now), now + 1000), 'denied');
	});
	it('asks again after 12 months, or for a missing, broken or future value', () => {
		assert.equal(parseStoredConsent(serializeConsent('granted', now), now + CONSENT_MAX_AGE_MS - 1), 'granted');
		assert.equal(parseStoredConsent(serializeConsent('granted', now), now + CONSENT_MAX_AGE_MS), null);
		assert.equal(parseStoredConsent(serializeConsent('granted', now + 60_000), now), null);
		assert.equal(parseStoredConsent(null, now), null);
		assert.equal(parseStoredConsent('', now), null);
		assert.equal(parseStoredConsent('granted', now), null);
		assert.equal(parseStoredConsent('{"v":1,"choice":"yes","at":0}', now), null);
		assert.equal(parseStoredConsent(`{"v":2,"choice":"granted","at":${now}}`, now), null);
		assert.equal(parseStoredConsent('{"v":1,"choice":"granted","at":"today"}', now), null);
	});
});

describe('Google Analytics cookies', () => {
	it('finds _ga and _ga_<id>', () => {
		assert.deepEqual(gaCookieNames('_ga=GA1.1.1; orp2_token=x; _ga_ABC123=GS1; _gat=1; _ga=dup'), ['_ga', '_ga_ABC123']);
		assert.deepEqual(gaCookieNames(''), []);
	});
	it('lists the domains of a host', () => {
		assert.deepEqual(cookieDomains('procy.sh'), ['procy.sh']);
		assert.deepEqual(cookieDomains('app.procy.sh'), ['app.procy.sh', 'procy.sh']);
		assert.deepEqual(cookieDomains('localhost'), []);
		assert.deepEqual(cookieDomains('127.0.0.1'), []);
	});
});

describe('pageViewOnAccept', () => {
	it('re-sends the open page on a first Accept', () => {
		assert.equal(pageViewOnAccept(null, 'granted'), true);
		assert.equal(pageViewOnAccept('denied', 'granted'), true);
	});
	it('not when already granted, nor on Decline', () => {
		assert.equal(pageViewOnAccept('granted', 'granted'), false);
		assert.equal(pageViewOnAccept(null, 'denied'), false);
		assert.equal(pageViewOnAccept('granted', 'denied'), false);
	});
});

describe('key events', () => {
	it('carry the event and the path only', () => {
		assert.deepEqual(keyEvent({ event: 'procy_sign_up', method: 'google' }, '/auth/signup/google/?a=b#email=x', 'https://procy.sh', 'Sign up · Procy', 'pt-BR'), {
			event: 'procy_sign_up',
			method: 'google',
			page_language: 'pt-BR',
			page_path: '/auth/signup/google',
			page_location: 'https://procy.sh/auth/signup/google',
			page_title: 'Sign up · Procy',
		});
	});
	it('need an Accept', () => {
		assert.equal(keyEventAllowed(at('/auth/signup/google'), false, 'granted'), true);
		assert.equal(keyEventAllowed(at('/auth/signup/google'), false, 'denied'), false);
		assert.equal(keyEventAllowed(at('/auth/signup/google'), false, null), false);
	});
	it('need an address without the email address or token, and nobody signed in', () => {
		assert.equal(keyEventAllowed(at('/auth/signup/google#status=completed&email=a@b.c'), false, 'granted'), false);
		assert.equal(keyEventAllowed(at('/auth/signup/verify?token=secret'), false, 'granted'), false);
		assert.equal(keyEventAllowed(at('/auth/signup/verify'), true, 'granted'), false);
		assert.equal(keyEventAllowed(at('/dashboard'), false, 'granted'), false);
	});
});

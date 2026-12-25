/**
 * Analytics of the public pages (Google Tag Manager behind a consent banner, Google Consent Mode v2): which routes may
 * load it, what a page view sends, and the stored consent choice. Off unless the server sends a container ID
 * (rportd `[api] gtm_container_id`, in GET /auth/provider → analytics). Pure functions, tested in
 * tests/analytics.test.ts; plugins/analytics.client.ts does the loading.
 *
 * The rules: Tag Manager only exists in a document that is signed out, on a public page (utils/signup.ts
 * isPublicPath) whose URL carries no query string and no fragment other than a plain anchor (sign-in codes and email
 * tokens travel there). A navigation from such a document to anything else is a full page load, so nothing loaded on
 * a public page keeps running inside the app.
 */
import { isPublicPath } from './signup.ts';

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? v as Record<string, unknown> : null);

// ---- Configuration (GET /auth/provider) ----

/** A Tag Manager web container ID, as the server validates it. */
export const GTM_ID_RE = /^GTM-[A-Z0-9]{4,16}$/;

/** The container ID of GET /auth/provider ({ data: { analytics: { gtm_container_id } } }), or null: analytics off. */
export const parseGtmContainerId = (raw: unknown): string | null => {
	const root = obj(raw);
	const a = obj(obj(root?.data)?.analytics) ?? obj(root?.analytics);
	const id = typeof a?.gtm_container_id === 'string' ? a.gtm_container_id.trim() : '';
	return GTM_ID_RE.test(id) ? id : null;
};

/** The standard Tag Manager script URL, or null for anything that isn't a container ID. */
export const gtmScriptUrl = (id: string): string | null =>
	(GTM_ID_RE.test(id) ? `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}` : null);

// ---- Routes ----

export interface RouteLocation {
	path: string;
	/** "" or "?…" */
	search: string;
	/** "" or "#…" */
	hash: string;
}

/** Splits a router fullPath (`/auth/oidc?x=1#code=…`) into path, query and fragment. */
export const splitFullPath = (fullPath: string): RouteLocation => {
	const hashAt = fullPath.indexOf('#');
	const hash = hashAt >= 0 ? fullPath.slice(hashAt) : '';
	const rest = hashAt >= 0 ? fullPath.slice(0, hashAt) : fullPath;
	const queryAt = rest.indexOf('?');
	return {
		path: (queryAt >= 0 ? rest.slice(0, queryAt) : rest) || '/',
		search: queryAt >= 0 ? rest.slice(queryAt) : '',
		hash,
	};
};

/** The path a page view reports: no query string or fragment, no trailing slash, lowercase ("/Auth/?x#y" → "/auth"). */
export const analyticsPath = (path: string): string =>
	(path.split(/[?#]/)[0] || '/').replace(/\/+$/, '').toLowerCase() || '/';

/** An in-page anchor such as "#plans": no "=" or "&", so no parameters such as `#code=…`. */
const isPlainAnchor = (hash: string): boolean => hash === '' || hash === '#' || /^#[A-Za-z][\w-]{0,63}$/.test(hash);

/** Whether this location may have Tag Manager: signed out, a public page, no query string, at most a plain anchor. */
export const analyticsAllowed = (loc: RouteLocation, signedIn: boolean): boolean =>
	!signedIn && isPublicPath(loc.path) && (loc.search === '' || loc.search === '?') && isPlainAnchor(loc.hash);

/**
 * Whether a navigation must leave the document by a full page load: Tag Manager is loaded, and the destination
 * isn't allowed to have it (an app page, a signed-in user, a URL with parameters).
 */
export const needsFullPageLoad = (loaded: boolean, to: RouteLocation, signedIn: boolean): boolean =>
	loaded && !analyticsAllowed(to, signedIn);

/** The dataLayer event of a public page view (the GTM container sends it on as a GA4 page_view). */
export interface PageViewEvent {
	event: 'procy_page_view';
	page_path: string;
	page_location: string;
	page_title: string;
}

export const pageViewEvent = (path: string, origin: string, title: string): PageViewEvent => {
	const p = analyticsPath(path);
	return { event: 'procy_page_view', page_path: p, page_location: `${origin.replace(/\/+$/, '')}${p}`, page_title: title };
};

/** How somebody signed up: the provider's type, or the email form. Never a name, an address or a provider's own label. */
export type SignupMethod = 'google' | 'microsoft' | 'generic' | 'email';

/**
 * The key events (the GTM container sends them on as the GA4 events sign_up and generate_lead): a signup that went
 * through, also one that waits for approval, and a click on the address for larger fleets under the plans.
 */
export type KeyEvent = { event: 'procy_sign_up'; method: SignupMethod } | { event: 'procy_generate_lead'; lead_type: 'sales' };

/**
 * The dataLayer entry of a key event: the event, the page's path as a page view has it, and the language the page was
 * shown in (the signup pages have one address in every language, so the path doesn't say).
 */
export const keyEvent = (e: KeyEvent, path: string, origin: string, title: string, language: string) =>
	({ ...pageViewEvent(path, origin, title), page_language: language, ...e });

/**
 * Whether a key event may be sent from the address the browser shows now. Only after an Accept: the page a signup
 * ends on was opened with an email address or a token in its URL, so it starts without Tag Manager. It is loaded there
 * once the page has taken them out of the address bar, for a visitor who had already agreed.
 */
export const keyEventAllowed = (loc: RouteLocation, signedIn: boolean, consent: ConsentChoice | null): boolean =>
	consent === 'granted' && analyticsAllowed(loc, signedIn);

// ---- Consent ----

/** localStorage key, shared with the docs site on the same origin (server docs/layouts/partials/analytics/). */
export const CONSENT_KEY = 'procy.analytics.consent';
/** A choice is asked again after 12 months. */
export const CONSENT_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

export type ConsentChoice = 'granted' | 'denied';

/** Before Tag Manager loads: everything denied (analytics_storage too) until the visitor answers the banner. */
export const CONSENT_DEFAULTS = {
	ad_storage: 'denied',
	ad_user_data: 'denied',
	ad_personalization: 'denied',
	analytics_storage: 'denied',
	wait_for_update: 500,
} as const;

/** The consent update of a choice: analytics only, the ads settings stay denied. */
export const consentUpdate = (choice: ConsentChoice): { analytics_storage: ConsentChoice } => ({ analytics_storage: choice });

/**
 * Whether an answer re-sends the page view of the open page: the one sent when it loaded went out while consent was
 * still denied (Google Analytics drops it or keeps it as a cookieless ping), so a first Accept counts it again.
 */
export const pageViewOnAccept = (before: ConsentChoice | null, choice: ConsentChoice): boolean =>
	choice === 'granted' && before !== 'granted';

/** The stored value of a choice. */
export const serializeConsent = (choice: ConsentChoice, now: number): string => JSON.stringify({ v: 1, choice, at: now });

/** The stored choice, or null when there is none, it's unreadable, from the future or older than 12 months. */
export const parseStoredConsent = (raw: string | null | undefined, now: number): ConsentChoice | null => {
	if (!raw) return null;
	let v: unknown;
	try {
		v = JSON.parse(raw);
	}
	catch {
		return null;
	}
	const o = obj(v);
	if (!o || o.v !== 1 || (o.choice !== 'granted' && o.choice !== 'denied') || typeof o.at !== 'number') return null;
	const age = now - o.at;
	if (!Number.isFinite(age) || age < 0 || age >= CONSENT_MAX_AGE_MS) return null;
	return o.choice;
};

/** The names of Google Analytics cookies (_ga, _ga_<id>) in a document.cookie string: dropped on Decline. */
export const gaCookieNames = (cookie: string): string[] =>
	[...new Set(cookie.split(';').map(p => (p.split('=')[0] ?? '').trim()).filter(n => /^_ga(_|$)/.test(n)))];

/** The domains a cookie of this host may be set on ("app.procy.sh" → ["app.procy.sh", "procy.sh"]). */
export const cookieDomains = (hostname: string): string[] => {
	const parts = hostname.split('.').filter(Boolean);
	if (parts.length < 2 || /^\d+$/.test(parts[parts.length - 1] ?? '')) return [];
	return parts.slice(0, -1).map((_, i) => parts.slice(i).join('.'));
};

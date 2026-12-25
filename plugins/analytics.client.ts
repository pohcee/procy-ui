/**
 * Google Tag Manager on the public pages, behind a consent banner (components/AnalyticsConsent.vue). Off unless the
 * server sends a container ID (GET /auth/provider → analytics.gtm_container_id). The rules are in utils/analytics.ts:
 * Tag Manager is loaded only in a signed-out document on a public page with a clean URL, page views and key events
 * carry the path only, and any navigation from such a document to a page that may not have it is a full page load.
 */
import {
	analyticsAllowed, analyticsPath, CONSENT_DEFAULTS, CONSENT_KEY, consentUpdate, gtmScriptUrl, keyEvent, keyEventAllowed,
	needsFullPageLoad, pageViewEvent, parseGtmContainerId, parseStoredConsent, splitFullPath, type KeyEvent,
} from '~/utils/analytics';
import { readAuthToken } from '~/utils/authToken';

declare global {
	interface Window {
		dataLayer?: unknown[];
		gtag?: (...args: unknown[]) => void;
	}
}

export default defineNuxtPlugin((nuxtApp) => {
	const router = useRouter();
	const state = useAnalyticsState();
	const signedIn = () => readAuthToken() !== null;

	let config: Promise<string | null> | null = null;
	const containerId = (): Promise<string | null> => {
		if (!config) {
			const { $api } = useNuxtApp();
			config = $api.auth.provider().then(parseGtmContainerId, () => null);
		}
		return config;
	};

	let loaded = false;
	let lastPath: string | null = null;

	const load = (id: string) => {
		const src = gtmScriptUrl(id);
		if (loaded || !src) return;
		loaded = true;
		const w = window;
		w.dataLayer = w.dataLayer || [];
		w.gtag = function gtag() {
			// gtag() commands reach Tag Manager as Arguments objects, not arrays.
			// eslint-disable-next-line prefer-rest-params
			w.dataLayer!.push(arguments);
		};
		// Consent Mode v2: the defaults come before the container, then a stored Accept.
		w.gtag('consent', 'default', { ...CONSENT_DEFAULTS });
		const stored = readConsent();
		if (stored === 'granted') w.gtag('consent', 'update', consentUpdate('granted'));
		// The standard Tag Manager snippet (head), for this container ID.
		w.dataLayer.push({ 'gtm.start': new Date().getTime(), 'event': 'gtm.js' });
		const f = document.getElementsByTagName('script')[0];
		const j = document.createElement('script');
		j.async = true;
		j.src = src;
		if (f?.parentNode) f.parentNode.insertBefore(j, f);
		else document.head.appendChild(j);
		state.value = { enabled: true, bannerOpen: stored === null, fromSettings: false };
	};

	const pushPageView = (path: string) => {
		const p = analyticsPath(path);
		// A new page only: an in-page anchor (#plans) is no page view.
		if (p === lastPath) return;
		lastPath = p;
		window.dataLayer?.push(pageViewEvent(p, window.location.origin, document.title));
	};

	// After a navigation (the first one included): load the container on an allowed page, then count the view.
	const track = async (fullPath: string) => {
		if (!analyticsAllowed(splitFullPath(fullPath), signedIn())) return;
		if (!loaded) {
			const id = await containerId();
			// Still the same page, still allowed (signing in, or moving on, while the config was on its way)?
			const now = router.currentRoute.value.fullPath;
			if (!id || now !== fullPath || !analyticsAllowed(splitFullPath(now), signedIn())) return;
			load(id);
		}
		if (!loaded) return;
		// After the page has rendered and set its title (useHead).
		await pageRendered(fullPath);
		if (router.currentRoute.value.fullPath === fullPath) pushPageView(splitFullPath(fullPath).path);
	};

	// The page of this navigation has rendered (page:finish), plus the head update after it; at most a second.
	let renderedPath: string | null = null;
	nuxtApp.hook('page:finish', () => {
		renderedPath = router.currentRoute.value.fullPath;
	});
	const pageRendered = (fullPath: string) => new Promise<void>((resolve) => {
		if (renderedPath === fullPath) {
			setTimeout(resolve, 50);
			return;
		}
		const fallback = setTimeout(resolve, 1000);
		nuxtApp.hooks.hookOnce('page:finish', () => {
			clearTimeout(fallback);
			setTimeout(resolve, 50);
		});
	});

	// A key event of the open page ($trackKeyEvent). Judged by the address bar, not the route: the signup pages take the
	// token or email address out of the first, the route keeps what the page was opened with.
	const mayTrack = () => {
		const { pathname, search, hash } = window.location;
		return keyEventAllowed({ path: pathname, search, hash }, signedIn(), readConsent());
	};
	const trackKeyEvent = async (e: KeyEvent) => {
		if (!mayTrack()) return;
		if (!loaded) {
			const id = await containerId();
			if (!id || !mayTrack()) return;
			load(id);
		}
		window.dataLayer?.push(keyEvent(e, window.location.pathname, window.location.origin, document.title, document.documentElement.lang || 'en'));
	};

	// Leaving a document that loaded Tag Manager for a page that may not have it: a full page load, so the container
	// and its listeners are gone before the app (or a URL with codes or tokens) is shown.
	router.beforeEach((to) => {
		if (!needsFullPageLoad(loaded, splitFullPath(to.fullPath), signedIn())) return;
		window.location.assign(router.resolve(to).href);
		return false;
	});

	router.afterEach((to, _from, failure) => {
		if (failure) return;
		void track(to.fullPath);
	});

	nuxtApp.hook('app:mounted', () => {
		if (lastPath === null) void track(router.currentRoute.value.fullPath);
	});

	return { provide: { trackKeyEvent } };
});

const readConsent = () => {
	try {
		return parseStoredConsent(window.localStorage.getItem(CONSENT_KEY), Date.now());
	}
	catch {
		return null;
	}
};

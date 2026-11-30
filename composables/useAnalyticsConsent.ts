import {
	CONSENT_KEY, consentUpdate, cookieDomains, gaCookieNames, serializeConsent, type ConsentChoice,
} from '~/utils/analytics';

export interface AnalyticsState {
	/** Tag Manager is loaded in this document (a public page of a server with analytics on). */
	enabled: boolean;
	bannerOpen: boolean;
	/** Opened with "Cookie settings" (focus moves to the banner, Escape closes it). */
	fromSettings: boolean;
}

/** Set by plugins/analytics.client.ts. */
export const useAnalyticsState = () =>
	useState<AnalyticsState>('analytics', () => ({ enabled: false, bannerOpen: false, fromSettings: false }));

/** Removes the Google Analytics cookies (_ga, _ga_<id>) of this host and its parent domains. */
const dropGaCookies = () => {
	for (const name of gaCookieNames(document.cookie)) {
		for (const domain of cookieDomains(window.location.hostname)) {
			document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}`;
			document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domain}`;
		}
		document.cookie = `${name}=; Max-Age=0; path=/`;
	}
};

/** The banner's answers and the "Cookie settings" link. */
export const useAnalyticsConsent = () => {
	const state = useAnalyticsState();

	const choose = (choice: ConsentChoice) => {
		try {
			window.localStorage.setItem(CONSENT_KEY, serializeConsent(choice, Date.now()));
		}
		catch {
			// No storage (private mode): the choice holds for this page only.
		}
		window.gtag?.('consent', 'update', consentUpdate(choice));
		if (choice === 'denied') dropGaCookies();
		state.value = { ...state.value, bannerOpen: false, fromSettings: false };
	};

	return {
		state,
		accept: () => choose('granted'),
		decline: () => choose('denied'),
		openSettings: () => {
			if (state.value.enabled) state.value = { ...state.value, bannerOpen: true, fromSettings: true };
		},
		close: () => {
			state.value = { ...state.value, bannerOpen: false, fromSettings: false };
		},
	};
};

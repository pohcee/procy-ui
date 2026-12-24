/**
 * The facts the public legal pages (/terms, /privacy, /security) and the site footer share, in one place so they can
 * be changed in one edit. The pages are drafts for review by the owner and counsel (see the PR that added them).
 * Pure data and functions, tested in tests/legal.test.ts.
 */

export const LEGAL = {
	/** The legal entity that operates procy.sh. */
	operator: 'Enlyt LLC',
	/** The law that governs the Terms ("…governed by {governingLaw}"). */
	governingLaw: 'the laws of the State of Texas, USA',
	/** Where disputes go ("…in {venue}"). */
	venue: 'the state or federal courts located in Texas',
	/** Privacy requests (access, correction, deletion, questions). */
	privacyContact: 'support@procy.sh',
	/** Help with the service. */
	supportContact: 'support@procy.sh',
	/** Vulnerability reports only. */
	securityContact: 'security@procy.sh',
	/** Shown at the top of each legal page. ISO date. */
	lastUpdated: '2026-12-24',
	/** The hosted service the pages are about. */
	site: 'procy.sh',
} as const;

/** The public legal pages: reachable without signing in (utils/signup.ts isPublicPath) and prerendered. */
export const LEGAL_PATHS = ['/terms', '/privacy', '/security'] as const;

/** "30 November 2026" for an ISO date (UTC, so the day never shifts with the reader's time zone). */
export const formatLegalDate = (iso: string): string => {
	const d = new Date(`${iso}T00:00:00Z`);
	if (Number.isNaN(d.getTime())) return iso;
	return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
};

export interface Subprocessor {
	name: string;
	purpose: string;
	/** Where the data is processed, as far as we choose it. */
	location: string;
	/** When the service is used. */
	when: string;
}

/** Third parties that process personal data for procy.sh. */
export const SUBPROCESSORS: Subprocessor[] = [
	{
		name: 'Google Cloud (Google LLC)',
		purpose: 'Hosting: the servers, the Postgres database (Cloud SQL), backups, recordings of remote desktops (Cloud Storage), the load balancer, and the downloads and docs.',
		location: 'United States (us-central1, Iowa, and us-east1, South Carolina)',
		when: 'Always',
	},
	{
		name: 'Google Workspace (Google LLC)',
		purpose: 'Sending email from procy@procy.sh (signup, sign-in confirmation codes, invitations, notices) and receiving email to our addresses.',
		location: 'Google’s data centers',
		when: 'Always',
	},
	{
		name: 'Google sign-in (Google LLC)',
		purpose: 'Signing up and signing in with a Google account (OpenID Connect). We ask only for sign-in, your email address and basic profile. Google tells us your email address, that it is confirmed, your name and your account’s ID.',
		location: 'Google’s data centers',
		when: 'When you sign in with Google',
	},
	{
		name: 'Microsoft sign-in (Microsoft Corporation)',
		purpose: 'Signing up and signing in with a Microsoft work or school account (Microsoft Entra ID, OpenID Connect). We ask only for sign-in, your email address and basic profile. Microsoft tells us your email address, your name, your account’s ID and its organization’s tenant ID. When Microsoft doesn’t confirm the address, we email a code to it.',
		location: 'Microsoft’s data centers',
		when: 'When you sign in with Microsoft',
	},
	{
		name: 'Google Analytics and Google Tag Manager (Google LLC)',
		purpose: 'Counting visits to the public pages, such as the home, sign-in and signup pages.',
		location: 'Google’s data centers',
		when: 'Only on public pages, and only after you accept analytics cookies',
	},
	{
		name: 'Google Fonts (Google LLC)',
		purpose: 'Serving the Inter and JetBrains Mono typefaces. Your browser fetches them from Google, which sees its address.',
		location: 'Google’s data centers',
		when: 'On every page',
	},
	{
		name: 'Stripe, Inc.',
		purpose: 'Taking payments and keeping invoices. Procy never sees your card details.',
		location: 'Stripe’s data centers',
		when: 'Only once paid plans are offered (not yet: billing is off during the preview)',
	},
];

/** Find a leftover "[[PLACEHOLDER]]" in a string (the drafts once used them for facts not yet known). */
export const hasPlaceholder = (s: string): boolean => /\[\[[A-Z_]+\]\]/.test(s);

/**
 * Settings pages that were renamed: the old addresses lead to the new ones, with the query and the hash (the device
 * menu and bookmarks link to /client-access#<credential>). Pure helpers (tested in tests/renamedPages.test.ts).
 */
export const RENAMED_PAGES: Readonly<Record<string, string>> = Object.freeze({
	'/client-groups': '/device-groups',
	'/client-access': '/device-credentials',
});

export interface RouteLike {
	path: string;
	query?: Record<string, unknown>;
	hash?: string;
}

/** Where an old address leads now, or null when the address wasn't renamed. */
export function renamedPageRedirect(to: RouteLike): { path: string; query: Record<string, unknown>; hash: string } | null {
	const path = to.path.replace(/\/+$/, '').toLowerCase();
	const target = RENAMED_PAGES[path];
	if (!target) return null;
	return { path: target, query: { ...(to.query ?? {}) }, hash: to.hash ?? '' };
}

/** The group a link's hash names (`#ci-runners`, `#ops%20team`), or '' when none. */
export function hashTarget(hash: string | null | undefined): string {
	const raw = (hash ?? '').replace(/^#/, '');
	if (!raw) return '';
	try {
		return decodeURIComponent(raw);
	}
	catch {
		return raw;
	}
}

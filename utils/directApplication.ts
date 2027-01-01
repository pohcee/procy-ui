/**
 * The link with which an application asks to be approved: /connect-application?request=R, where R is JSON in base64url. An
 * approved application sets up its tunnels from web pages itself. Pure helpers, tested in tests/directApplication.test.ts.
 */
import { originOf, publicKeyOf, targetOfPort, type DirectApplication, type DirectKey, type Path } from './direct.ts';

export const CONNECT_APPLICATION_PATH = '/connect-application';
export const isConnectApplicationPath = (path: string): boolean =>
	(path.split(/[?#]/)[0] || '').replace(/\/+$/, '').toLowerCase() === CONNECT_APPLICATION_PATH;

const KEPT = 'procy.application-request';
/** Keeps the request of the link in this tab while somebody signs in. */
export const keepApplicationRequest = (request: string | null): void => {
	try {
		if (request) sessionStorage.setItem(KEPT, request);
	}
	catch {
		// Without storage the link has to be opened again after signing in.
	}
};
/** The request that was kept, once. */
export const takeApplicationRequest = (): string => {
	try {
		const request = sessionStorage.getItem(KEPT) ?? '';
		sessionStorage.removeItem(KEPT);
		return request;
	}
	catch {
		return '';
	}
};

export interface ApplicationRequest {
	id: string;
	name: string;
	keys: DirectKey[];
	origins: string[];
	targets: string[];
	path: Extract<Path, 'direct' | 'direct_first'>;
	/** Where the browser goes afterwards: a page of one of the origins. '' for nowhere. */
	returnUrl: string;
}

const MAX_LENGTH = 12_000;
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const texts = (v: unknown): string[] | null => (Array.isArray(v) && v.every(x => typeof x === 'string') ? [...new Set(v.map(text))] : null);

/** What the link asks for, or null when it isn't a whole, correct request: nothing of a wrong one is taken. */
export const parseApplicationRequest = (raw: unknown): ApplicationRequest | null => {
	if (typeof raw !== 'string' || !raw || raw.length > MAX_LENGTH) return null;
	let o: Record<string, unknown>;
	try {
		const bytes = Uint8Array.from(atob(raw.replaceAll('-', '+').replaceAll('_', '/').replace(/=+$/, '')), c => c.charCodeAt(0));
		o = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Record<string, unknown>;
	}
	catch {
		return null;
	}
	if (!o || typeof o !== 'object' || o.v !== 1) return null;
	const id = text(o.id);
	const name = text(o.name);
	const keys = Array.isArray(o.keys) ? o.keys.map(k => ({ id: text((k as DirectKey | null)?.id), key: publicKeyOf(text((k as DirectKey | null)?.key)) })) : [];
	const origins = texts(o.origins) ?? [];
	const targets = texts(o.targets) ?? [];
	const path = o.path === undefined || o.path === 'direct' ? 'direct' : o.path === 'direct_first' ? 'direct_first' : null;
	const returnUrl = text(o.return_url);
	if (!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(id) || !name || [...name].length > 100 || /\p{C}/u.test(name) || !path) return null;
	if (!keys.length || keys.length > 2 || keys.some(k => !k.id || !k.key)) return null;
	if (!origins.length || origins.some(x => !/^https?:\/\//.test(x) || originOf(x) !== x)) return null;
	if (!targets.length || targets.length > 10 || targets.some(x => targetOfPort(x) !== x)) return null;
	if (returnUrl && !(returnUrl.startsWith('https://') && origins.includes(originOf(returnUrl)))) return null;
	return { id, name, keys, origins, targets, path, returnUrl };
};

/** The page to go back to, with the answer; '' for none. */
export const returnLink = (r: ApplicationRequest, organization: string): string => {
	if (!r.returnUrl) return '';
	const url = new URL(r.returnUrl);
	for (const name of ['status', 'organization', 'application']) url.searchParams.delete(name);
	url.searchParams.set('status', organization ? 'approved' : 'declined');
	if (organization) {
		url.searchParams.set('organization', organization);
		url.searchParams.set('application', r.id);
	}
	return url.href;
};

export interface ApplicationChange { what: 'name' | 'keys' | 'origins' | 'targets' | 'path'; removed: string[]; added: string[] }
const keyTexts = (keys: DirectKey[]): string[] => keys.map(k => `${k.id}: ${k.key}`);
/** What approving the request changes of the application that is there already. */
export const applicationChanges = (now: DirectApplication, r: ApplicationRequest): ApplicationChange[] => {
	const lists = (['name', 'keys', 'origins', 'targets', 'path'] as const).map((what) => {
		const of = (a: DirectApplication | ApplicationRequest): string[] => {
			const v = a[what];
			return what === 'keys' ? keyTexts(a.keys) : Array.isArray(v) ? v as string[] : [v];
		};
		const [old, next] = [of(now), of(r)];
		return { what, removed: old.filter(x => !next.includes(x)), added: next.filter(x => !old.includes(x)) };
	});
	return lists.filter(c => c.removed.length || c.added.length);
};

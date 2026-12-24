import { apiErrorCode } from './billing.ts';
import { apiErrorMessage, apiErrorTitle } from './apiError.ts';
import { httpStatusOf } from './apiStatus.ts';
import { t } from './i18n.ts';

/**
 * Files of a device in a terminal window (capability `session_files`). Names and paths come from the device. Bytes in
 * them that aren't UTF-8 arrive as lone surrogates and must go back as they are, so only `showName` changes a name.
 */
export interface FileEntry {
	name: string;
	/** For a link, what it leads to. */
	kind: 'folder' | 'file' | 'other';
	link?: boolean;
	size: number;
	modified?: string;
}
export interface Folder {
	path: string;
	entries: FileEntry[];
}

export const CODE_FILE_EXISTS = 'ERR_CODE_FILE_EXISTS';
export const CODE_NO_SFTP = 'ERR_CODE_NO_SFTP';
/** A failed upload left half a file in place of the old one. */
export const CODE_INCOMPLETE = 'ERR_CODE_FILE_INCOMPLETE';
export const CODE_SESSION_GONE = 'ERR_CODE_SESSION_GONE';

export const joinPath = (folder: string, name: string): string => (folder.endsWith('/') ? folder : `${folder}/`) + name;

/** Windows: "/C:/Users". The top of a drive keeps its slash. */
const DRIVE = /^\/[a-z]:(?=\/|$)/i;
const tidy = (path: string): string => {
	const parts: string[] = [];
	for (const part of path.split('/')) {
		if (part === '..') parts.pop();
		else if (part && part !== '.') parts.push(part);
	}
	const result = `/${parts.join('/')}`;
	return /^\/[a-z]:$/i.test(result) ? `${result}/` : result;
};

/** The folder above, null at the top. */
export const parentPath = (path: string): string | null => (tidy(path) === '/' ? null : tidy(`${path}/..`));

/** The path that somebody typed while `current` was shown. Without dots, also because firewalls refuse "../". */
export const resolvePath = (typed: string, current: string, home: string): string => {
	if (DRIVE.test(home) || DRIVE.test(current)) {
		typed = typed.replaceAll('\\', '/');
		if (/^[a-z]:(\/|$)/i.test(typed)) typed = `/${typed}`;
	}
	if (!typed) return home;
	if (typed === '~' || typed.startsWith('~/')) return tidy(home + typed.slice(1));
	return tidy(typed.startsWith('/') ? typed : `${current}/${typed}`);
};

/** A name or path for the screen: characters that can't be seen, or that turn the text around them, become a mark. */
export const showName = (name: string): string =>
	name.replace(/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, '\uFFFD');

/** Why this can't be a name, or ''. */
export const nameProblem = (name: string): string => {
	if (!name) return t('Type a name.');
	if (name === '.' || name === '..') return t('This name has a special meaning.');
	if (/[/\0]/.test(name)) return t('A name can’t contain “/”.');
	return '';
};

const order = { folder: 0, file: 1, other: 1 };
const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const sortEntries = (entries: FileEntry[]): FileEntry[] =>
	[...entries].sort((a, b) => order[a.kind] - order[b.kind] || names.compare(a.name, b.name));

/** True if no answer arrived at all. */
export const isOffline = (e: unknown): boolean => !httpStatusOf(e);

export const filesErrorMessage = (e: unknown): string => {
	if (apiErrorCode(e) || apiErrorTitle(e)) return apiErrorMessage(e);
	const status = httpStatusOf(e);
	return status ? t('The server refused this (HTTP {status}).', { status: String(status) }) : t('The server can’t be reached. Check your connection and try again.');
};

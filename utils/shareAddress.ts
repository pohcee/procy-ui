/**
 * Addresses of shared drives (SMB), as people write them: \\nas\projects, //nas/projects or smb://nas/projects.
 * Pure helpers, tested in tests/shareAddress.test.ts.
 */
import { t } from './i18n.ts';

export const SMB_PORT = 445;

export interface ShareAddress {
	/** '' = the device itself. */
	host: string;
	/** Missing = the usual one. */
	port?: number;
	share: string;
	/** A folder inside the share, with slashes; '' or missing = all of it. */
	path?: string;
}

/** Whether a saved address means the device itself. */
export const isDeviceHost = (host: string | null | undefined): boolean =>
	!host || ['localhost', '127.0.0.1', '::1', '0.0.0.0'].includes(host.toLowerCase());

/** Characters that can't be shown, such as line breaks. */
// eslint-disable-next-line no-control-regex
export const HIDDEN_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

const example = (): string => t('Enter an address such as {example}.', { example: '\\\\nas\\projects' });

export const parseShareAddress = (typed: string): Required<Pick<ShareAddress, 'path'>> & ShareAddress | { problem: string } => {
	let text = typed.trim();
	if (/^(smb|cifs):\/\//i.test(text)) {
		// File managers copy these addresses with %20 for a space.
		try {
			text = decodeURIComponent(text.replace(/^\w+:/, ''));
		}
		catch {
			return { problem: example() };
		}
	}
	text = text.replaceAll('\\', '/');
	if (HIDDEN_CHARACTERS.test(text) || /^\/(?!\/)/.test(text)) return { problem: example() };
	const match = /^(?:\/\/)?(?:\[([0-9a-f:.]+)\]|([^/:[\]\s@]+))(?::(\d{1,5}))?(?:\/(.*))?$/i.exec(text);
	const host = match?.[1] ?? match?.[2] ?? '';
	const port = match?.[3] === undefined ? SMB_PORT : Number(match[3]);
	if (!match || port < 1 || port > 65535) return { problem: example() };
	const [share, ...folders] = (match[4] ?? '').split('/').filter(Boolean);
	if (!share) return { problem: t('Add the name of the shared folder, such as {example}.', { example: '\\\\nas\\projects' }) };
	if (/["[\]:|<>+=;,*?]/.test(share) || [share, ...folders].some(part => part === '.' || part === '..')) {
		return { problem: t('A shared folder can’t have this name.') };
	}
	return {
		host: isDeviceHost(host) ? '' : host,
		...(port === SMB_PORT ? {} : { port }),
		share,
		path: folders.join('/'),
	};
};

/** What is wrong with the address of a shared drive that is to be saved, or ''. */
export const shareProblem = (typed: string): string => {
	const address = parseShareAddress(typed);
	if ('problem' in address) return address.problem;
	return address.path ? t('Enter only the shared folder itself: {address}.', { address: shareTitle({ ...address, path: '' }) }) : '';
};

const server = ({ host, port }: ShareAddress): string => {
	const name = isDeviceHost(host) ? 'localhost' : host;
	return `${name.includes(':') ? `[${name}]` : name}${port && port !== SMB_PORT ? `:${port}` : ''}`;
};

/** As commands take it: //nas/projects. */
export const shareSource = (address: ShareAddress): string =>
	`//${[server(address), address.share, address.path].filter(Boolean).join('/')}`;

/** As people know it: \\nas\projects. */
export const shareTitle = (address: ShareAddress): string => shareSource(address).replaceAll('/', '\\');

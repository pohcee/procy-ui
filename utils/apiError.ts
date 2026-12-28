import { apiErrorCode, billingErrorMessage } from './billing.ts';
import { language, t } from './i18n.ts';

type Translate = (title: string) => string;

/** The number in a server message ("Port 8080 already in use."), or ''. */
const portIn = (title: string): string => /\d+/.exec(title)?.[0] ?? '';

/** The server's error codes a customer can meet, translated (the server's messages are English). */
const BY_CODE: Record<string, Translate> = {
	ERR_CODE_LOCAL_PORT_IN_USE: s => (portIn(s) ? t('Port {port} is already in use.', { port: portIn(s) }) : t('The port is already in use.')),
	ERR_CODE_TUNNEL_EXIST: () => t('This tunnel exists already.'),
	ERR_CODE_TUNNEL_TO_PORT_EXIST: s => (portIn(s) ? t('A tunnel to port {port} exists already.', { port: portIn(s) }) : t('A tunnel to this port exists already.')),
	ERR_CODE_REMOTE_PORT_NOT_OPEN: s => (portIn(s) ? t('Nothing listens on port {port} of the device.', { port: portIn(s) }) : t('Nothing listens on this port of the device.')),
	ERR_CODE_ALREADY_EXIST: () => t('It exists already.'),
	location_in_use: title => (title.includes('add-only location doesn')
		? t('Something that uses this storage location can’t use an add-only location. Change or remove it first.')
		: title.includes('must stay add-only')
			? t('Backups use this storage location, so it must stay add-only.')
			: t('The storage location is in use. Delete or move the copies and cloud drives that use it first.')),
	location_overlap: (title) => {
		const name = /storage location "([^"]*)"/.exec(title)?.[1];
		return name
			? t('An add-only storage location can’t share its folder with another location in the same bucket: {name} is at this folder, one inside it or one around it. Choose another bucket or folder for one of the two.', { name })
			: t('An add-only storage location can’t share its folder with another location in the same bucket. Choose another bucket or folder for one of the two.');
	},
	invalid_shared_storage: () => t('Shared storage can’t be in an add-only location: people replace and delete files there.'),
	organization_id_not_label: () => t('This organization’s id can’t be a bucket label, so it can’t use Procy’s Google account. Use a service account key.'),
	backup_paused: () => t('The backup is paused. Resume it first.'),
	file_exists: () => t('A file with this name exists now: rename or delete it first.'),
	prefix_overlap: () => t('Another copy or cloud drive already uses this folder of the location, or a folder inside or around it. Choose another folder.'),
	add_only: () => t('This storage location doesn’t fit: backups need an add-only location, and an add-only location takes only backups, upload copies that keep deleted files, download copies and read-only cloud drives.'),
	procy_unavailable: () => t('This server doesn’t offer Procy’s Google account for storage locations.'),
	backup_running: () => t('A run of this backup is going already.'),
	client_too_old: () => t('The Procy client on this device is too old for backups. Update it to 0.50.0 or newer.'),
	nothing_to_accept: () => t('There is no smaller backup to accept.'),
	backup_scheduled: () => t('A schedule runs this backup. Delete the schedule first, or change it to run another backup.'),
	managed_by_profile: () => t('A device profile manages this. Change it in the profile.'),
};

const notConnected: Translate = () => t('The device isn’t connected.');
const internal: Translate = () => t('Something went wrong on the server. Try again later.');
const exists: Translate = () => t('It exists already.');

/** The server's messages (titles, exactly as it sends them) a customer can meet, translated. */
const BY_TITLE: Record<string, Translate> = {
	// Signing in
	'unauthorized': () => t('Not authorized: the username or password is wrong, or you were signed out. Sign in again.'),
	'username is required': () => t('Enter your username.'),
	'password has expired, please change your password': () => t('Your password has expired. Change it to continue.'),
	'you were signed out': () => t('You were signed out.'),
	'Incorrect old password.': () => t('The current password is wrong.'),
	'Missing old password.': () => t('Enter your current password.'),
	// Two-factor codes
	'invalid code': () => t('The two-factor code is wrong.'),
	'invalid token': () => t('The code is wrong.'),
	'2fa token expired': () => t('The code has expired. Ask for a new one.'),
	'2fa token not found for provided username': () => t('There is no valid code. Ask for a new one.'),
	'invalid sign-in code': () => t('The sign-in code is wrong.'),
	'the sign-in code expired or was used already: sign in again': () => t('The sign-in code has expired or was used already. Sign in again.'),
	'The sign-in expired: start again.': () => t('The sign-in has expired. Start again.'),
	'the sign-in expired or was used already: start again': () => t('The sign-in has expired or was used already. Start again.'),
	'The sign-in expired or was used already. Start again.': () => t('The sign-in has expired or was used already. Start again.'),
	'The code expired or was used up: start again.': () => t('The code has expired or was used up. Start again.'),
	// Permissions
	'forbidden': () => t('You don’t have the permission for this.'),
	'you are not allowed to access items created by another user': () => t('You can’t access items created by another user.'),
	'the scope of the provided token is not authorized for this operation': () => t('This token isn’t allowed to do this.'),
	// Not found
	'not found': () => t('It doesn’t exist.'),
	'user not found': () => t('There is no such user.'),
	'client not found': () => t('There is no such device.'),
	'tunnel not found': () => t('There is no such tunnel.'),
	'organization not found': () => t('There is no such organization.'),
	'recording not found': () => t('There is no such recording.'),
	'credential not found': () => t('There is no such credential.'),
	'Library entry not found.': () => t('There is no such library entry.'),
	'There is no such device, or you don\'t have access to it.': () => t('There is no such device, or you don’t have access to it.'),
	// Devices that aren't connected
	'client is not connected': notConnected,
	'not connected': notConnected,
	'The device is not connected.': notConnected,
	// Rate limits
	'too many requests, please try later': () => t('Too many attempts. Try again later.'),
	'too many CLI sign-ins from this address: try again later': () => t('Too many CLI sign-ins from this address. Try again later.'),
	'Too many codes were asked for. Wait an hour.': () => t('Too many codes were asked for. Wait an hour, then try again.'),
	'Too many codes were asked for. Wait an hour, then try again.': () => t('Too many codes were asked for. Wait an hour, then try again.'),
	'Too many signups from here today. Try again tomorrow.': () => t('Too many signups from here today. Try again tomorrow.'),
	'too many signups; try again tomorrow': () => t('Too many signups from here today. Try again tomorrow.'),
	'Too many open connections. Close some and try again.': () => t('Too many open connections. Close some and try again.'),
	'You have too many open sessions. Close one, and try again.': () => t('You have too many open sessions. Close one, and try again.'),
	'You have too many open remote desktops. Close one, and try again.': () => t('You have too many open remote desktops. Close one, and try again.'),
	'You have too many open drives. Disconnect one, and try again.': () => t('You have too many open drives. Disconnect one, and try again.'),
	// Already exists
	'already exists': exists,
	'Another user with this username already exists': () => t('Another user with this username exists already.'),
	'A token with the same name already exists': () => t('A token with this name exists already.'),
	'a library entry with this name already exists': () => t('A library entry with this name exists already.'),
	// Internal errors
	'Internal error.': internal,
	'internal error': internal,
};

/** `user does not have "commands" permission`, `user does not have "commands" or "scripts" permission`. */
const MISSING_PERMISSION = /^user does not have (.+) permission$/;

/**
 * The translation of a server message, by error code first and by exact title second; null when there is none
 * (or in English, which shows the server's own text).
 */
const translated = (code: string, title: string): string | null => {
	if (language() === 'en') return null;
	if (Object.hasOwn(BY_CODE, code)) return BY_CODE[code]!(title);
	if (Object.hasOwn(BY_TITLE, title)) return BY_TITLE[title]!(title);
	const permission = MISSING_PERMISSION.exec(title)?.[1];
	if (permission) return t('You don’t have the permission for this ({permission}).', { permission });
	return null;
};

/**
 * A readable message from an API error (rportd answers { errors: [{ code, title, detail }] }). The billing refusals
 * (a read-only organization, the transfer limit) get a clear explanation instead of the server's text. In another
 * language, the common messages are translated; the rest is shown as the server says it.
 */
export const apiErrorMessage = (err: unknown): string => {
	const billing = billingErrorMessage(apiErrorCode(err));
	if (billing) return billing;
	const e = err as { data?: { errors?: { title?: string; detail?: string }[] }; message?: string } | null;
	const first = e?.data?.errors?.[0];
	const text = first?.title || first?.detail || '';
	if (text) return translated(apiErrorCode(err), text) ?? text;
	return e?.message || t('unknown error');
};

/**
 * The server's own message of an API error (title, else detail), or '' when it sent none. Always English, as the
 * server sends it: callers match it by its words.
 */
export const apiErrorTitle = (err: unknown): string => {
	const first = (err as { data?: { errors?: { title?: string; detail?: string }[] } } | null)?.data?.errors?.[0];
	return first?.title || first?.detail || '';
};

/** What the session window says for each state: short, and with a next step. */
import { t } from './i18n.ts';
import type { SessionKind } from './ownApp.ts';
import type { AuthReason, SessionState } from './remoteSessionProtocol.ts';

export interface SessionMessage {
	title: string;
	text: string;
	/** Label of the button that opens a new session, or '' when trying again can't help. */
	retry: string;
	/** Offer "Other connection…" (another port or sign-in). */
	other?: boolean;
	/** A command to run on the user's own computer instead, with a copy button. */
	command?: string;
	/** The device needs an approved access request: the way on is the form on the device page. */
	requestAccess?: boolean;
}

const ERRORS: Record<string, (name: string) => SessionMessage> = {
	device_offline: name => ({ title: t('{name} is offline', { name }), text: t('It isn’t connected to Procy right now. Try again when it is back online.'), retry: t('Try again') }),
	target_unreachable: name => ({ title: t('Couldn’t connect'), text: t('Nothing on {name} answers at this address. Check that its SSH server is installed and running, and that the port is right.', { name }), retry: t('Try again'), other: true }),
	target_not_allowed: name => ({ title: t('This address isn’t allowed'), text: t('The Procy client on {name} doesn’t allow connections to this address (its tunnel_allowed setting).', { name }), retry: '', other: true }),
	server_updating: () => ({ title: t('The server is being updated'), text: t('Terminals will work again in a few minutes.'), retry: t('Try again') }),
	sign_in_failed: name => ({ title: t('Sign-in failed'), text: t('{name} didn’t accept the username and password or key. Check them and try again.', { name }), retry: t('Try again'), other: true }),
	credential_not_found: () => ({ title: t('This sign-in is gone'), text: t('The saved credential or key was deleted, or you can’t use it. Connect with another one.'), retry: '', other: true }),
	credential_wrong_address: () => ({ title: t('This credential belongs to another address'), text: t('A saved credential is only sent to the address it was saved for. Use another sign-in here.'), retry: '', other: true }),
	too_many_sessions: () => ({ title: t('Too many open terminals'), text: t('You have reached the limit. Disconnect one you no longer need, then try again.'), retry: t('Try again') }),
	host_key_rejected: name => ({ title: t('Not connected'), text: t('The identity of {name} changed and wasn’t accepted, so nothing was sent to it.', { name }), retry: t('Try again') }),
	bad_request: () => ({ title: t('Couldn’t open the terminal'), text: t('The server didn’t understand the request. Reload the page, and check the address if you typed it.'), retry: t('Try again'), other: true }),
	resume_failed: () => ({ title: t('This session is gone'), text: t('The server no longer has it.'), retry: t('Reconnect') }),
	refused: () => ({ title: t('Couldn’t open the terminal'), text: t('The server refused it.'), retry: t('Try again') }),
	unreachable: () => ({ title: t('Can’t reach the server'), text: t('Check your internet connection. If other pages work, a proxy or firewall may be blocking websockets.'), retry: t('Try again') }),
	connection_lost: () => ({ title: t('Connection lost'), text: t('The connection dropped before the terminal was open.'), retry: t('Try again') }),
	internal: () => ({ title: t('Something went wrong'), text: t('The server couldn’t open the terminal. Please try again.'), retry: t('Try again') }),
	recording_unavailable: () => ({ title: t('This session can’t be recorded'), text: t('This organization requires recording, and recording isn’t possible right now. Ask an administrator.'), retry: t('Try again') }),
	access_request_required: name => ({
		title: t('This device needs an approved access request'),
		text: t('Ask for access to {name} on its device page. You can connect once an approver allows it.', { name }),
		retry: '',
		requestAccess: true,
	}),
};

/** What is different for remote desktops. */
const DESKTOP_ERRORS: typeof ERRORS = {
	target_unreachable: name => ({ title: t('No remote desktop answered'), text: t('Nothing on {name} answers at this address. Check that Remote Desktop is turned on there (Windows Home doesn’t have it), or that xrdp is running, and that the port is right.', { name }), retry: t('Try again'), other: true }),
	server_updating: () => ({ title: t('The server is being updated'), text: t('Remote desktops will work again in a few minutes.'), retry: t('Try again') }),
	sign_in_failed: name => ({ title: t('Sign-in failed'), text: t('{name} didn’t accept the username and password. Check them and try again.', { name }), retry: t('Try again'), other: true }),
	too_many_sessions: () => ({ title: t('Too many open sessions'), text: t('You have reached the limit. Disconnect one you no longer need, then try again.'), retry: t('Try again') }),
	server_busy: () => ({ title: t('The server is busy'), text: t('It has as many remote desktops open as it can serve. Try again later.'), retry: t('Try again') }),
	desktop_unavailable: () => ({ title: t('Remote desktops aren’t available'), text: t('The server’s remote desktop service doesn’t answer. Try again later, or ask an administrator.'), retry: t('Try again') }),
	nla_required: name => ({ title: t('No network level authentication'), text: t('{name} doesn’t offer network level authentication (NLA), so no password was sent.', { name }), retry: t('Try again'), other: true }),
	bad_request: () => ({ ...ERRORS.bad_request!(''), title: t('Couldn’t open the remote desktop') }),
	refused: () => ({ ...ERRORS.refused!(''), title: t('Couldn’t open the remote desktop') }),
	connection_lost: () => ({ title: t('Connection lost'), text: t('The connection dropped before the desktop was open.'), retry: t('Try again') }),
	internal: () => ({ title: t('Something went wrong'), text: t('The server couldn’t open the remote desktop. Please try again.'), retry: t('Try again') }),
	recording_unavailable: () => ({ title: t('This remote desktop can’t be recorded'), text: t('This organization requires remote desktops to be recorded, and recording isn’t possible right now. Ask an administrator.'), retry: t('Try again') }),
};

const ENDS: Record<string, (name: string) => SessionMessage> = {
	disconnected: () => ({ title: t('Disconnected'), text: '', retry: t('Reconnect') }),
	disconnected_away: () => ({ title: t('Disconnected'), text: t('The connection was away. If the server didn’t get the message, it ends the session within 5 minutes.'), retry: t('Reconnect') }),
	cancelled: () => ({ title: t('Not connected'), text: '', retry: t('Connect') }),
	idle: () => ({ title: t('Session ended'), text: t('Nothing happened in it for a long time.'), retry: t('Reconnect') }),
	access_lost: name => ({ title: t('Session ended'), text: t('You signed out, or no longer have access to {name}.', { name }), retry: t('Reconnect') }),
	// The approved access request ended (its time ran out, or it was ended early).
	access_ended: name => ({ title: t('Session ended'), text: t('Your approved access to {name} ended. Ask again on its device page if you need more time.', { name }), retry: '', requestAccess: true }),
	device_offline: name => ({ title: t('Session ended'), text: t('{name} went offline.', { name }), retry: t('Reconnect') }),
	server_stopping: () => ({ title: t('Session ended'), text: t('The server restarted.'), retry: t('Reconnect') }),
	taken_over: () => ({ title: t('Continued elsewhere'), text: t('This session was opened in another window.'), retry: t('New session') }),
	expired: () => ({ title: t('Session ended'), text: t('The server no longer has it.'), retry: t('Reconnect') }),
	lost: () => ({ title: t('Connection lost'), text: t('The server couldn’t be reached for 5 minutes, so the session is closed.'), retry: t('Reconnect') }),
	recording_failed: () => ({ title: t('Session ended'), text: t('The session ended because it could not be recorded, and this organization requires recording.'), retry: t('Reconnect') }),
	recording_required: () => ({ title: t('Session ended'), text: t('An administrator ended this session: the organization now requires terminal sessions to be recorded, and this one wasn’t.'), retry: t('Reconnect') }),
};

const DESKTOP_ENDS: typeof ENDS = {
	exited: () => ({ title: t('Signed out'), text: '', retry: t('Connect again') }),
	desktop_taken: () => ({ title: t('Signed in elsewhere'), text: t('Somebody signed in to this desktop from another place, and it can be used from one at a time.'), retry: t('Connect again') }),
	connection_lost: name => ({ title: t('Session ended'), text: t('{name} closed the connection, or it isn’t connected to Procy any more. Programs on its desktop usually keep running.', { name }), retry: t('Reconnect') }),
	recording_failed: () => ({ title: t('Session ended'), text: t('The remote desktop ended because its recording stopped, and this organization requires remote desktops to be recorded. Programs on the desktop usually keep running.'), retry: t('Reconnect') }),
};

/** Codes with several causes: the server says which. */
const IN_OWN_WORDS = new Set(['bad_request', 'target_unreachable', 'sign_in_failed', 'host_key_rejected', 'refused', 'nla_required', 'recording_unavailable']);

/**
 * The message for an ended or failed session, else null. `wayIn`: the procy command that reaches the device from the
 * user's computer (procy ssh, or procy rdp for a desktop or a Windows device), for a device that refuses the server.
 */
export const endMessage = (state: SessionState, deviceName: string, kind: SessionKind = 'ssh', wayIn: string | null = null): SessionMessage | null => {
	const errors = kind === 'rdp' ? { ...ERRORS, ...DESKTOP_ERRORS } : ERRORS;
	if (state.kind === 'error' && state.code === 'device_refuses') {
		// The server's text names the way in; trying again can't help.
		return {
			title: t('{name} doesn’t accept this connection', { name: deviceName }),
			text: state.message || (wayIn
				? t('{name} doesn\'t accept connections made by the Procy server. From your computer: {command}.', { name: deviceName, command: wayIn })
				: t('{name} doesn\'t accept connections made by the Procy server.', { name: deviceName })),
			retry: '',
			...(wayIn ? { command: wayIn } : {}),
		};
	}
	if (state.kind === 'error' && state.code === 'access_request_required' && /recorded terminal/i.test(state.message)) {
		// An approval of a recorded terminal only: the server says what it doesn't allow.
		return { title: t('Your approval is for a recorded terminal only'), text: state.message, retry: '', requestAccess: true };
	}
	if (state.kind === 'error') {
		const known = errors[state.code];
		// An unknown code comes from a newer server: its own words are better than a guess.
		if (known && state.message && IN_OWN_WORDS.has(state.code)) return { ...known(deviceName), text: state.message };
		return known ? known(deviceName) : { ...errors.internal!(deviceName), text: state.message || errors.internal!(deviceName).text };
	}
	if (state.kind !== 'ended') return null;
	const known = (kind === 'rdp' ? { ...ENDS, ...DESKTOP_ENDS } : ENDS)[state.reason];
	if (known) return known(deviceName);
	return { title: t('Session ended'), text: state.code ? t('Exit code {code}.', { code: String(state.code) }) : '', retry: t('Reconnect') };
};

export const authReasonText = (reason: AuthReason, deviceName: string, desktop = false): string => ({
	none_saved: () => t('{name} has no saved sign-in you can use.', { name: deviceName }),
	refused: () => (desktop
		? t('That sign-in wasn’t accepted. Check the username and password. A domain account is written as {example}.', { example: 'DOMAIN\\name' })
		: t('That sign-in wasn’t accepted. Check the username and password, and the code if you were asked for one.')),
	vault_locked: () => t('The saved sign-in can’t be read while the vault is locked. Enter it here, or ask an administrator to unlock the vault.'),
}[reason])();

/** Why the user has to sign in by hand. What is known of their own SSH keys comes first. */
export const signInText = (state: SessionState & { kind: 'auth' }, deviceName: string): string => {
	if (state.keyId !== null && !state.notice) return t('Which username does your SSH key sign in with on {name}?', { name: deviceName });
	if (!state.notice) return authReasonText(state.reason, deviceName);
	return state.reason === 'refused' ? state.notice : `${state.notice} ${authReasonText(state.reason, deviceName)}`;
};

/** A question of the SSH server: its last line names the field, what comes before explains it. */
export const promptParts = (text: string): { before: string; label: string } => {
	const lines = text.trim().split('\n');
	const label = lines.pop()!.trim().replace(/\s*[:：]$/, '');
	return { before: lines.join('\n').trim(), label: label || t('Answer') };
};

/** Control characters and the invisible marks that reorder text, which could disguise a title. */
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

/**
 * The tab's title. Programs on the device can set one, but never instead of the device's name: a host must not be able
 * to look like another tab.
 */
export const sessionTitle = (deviceName: string, programTitle: string, state: SessionState, kind: SessionKind = 'ssh'): string => {
	const what = kind === 'rdp' ? t('Desktop') : t('Terminal');
	const live = state.kind === 'ready' || state.kind === 'reconnecting';
	const program = programTitle.replace(HIDDEN, '').trim().slice(0, 80);
	const suffix = !live
		? (state.kind === 'ended' || state.kind === 'error' ? t('Disconnected') : what)
		: state.kind === 'reconnecting' ? t('Reconnecting…') : program || what;
	return `${deviceName.replace(HIDDEN, '') || t('Device')} · ${suffix}`;
};

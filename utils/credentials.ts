/**
 * Saved sign-ins of a device: form rules, request bodies and texts of the Credentials card.
 * Pure helpers, tested in tests/credentials.test.ts.
 */
import { apiErrorMessage, apiErrorTitle } from './apiError.ts';
import { httpStatusOf } from './apiStatus.ts';
import { t, tc } from './i18n.ts';
import { parseShareAddress, shareProblem, shareTitle, SMB_PORT } from './shareAddress.ts';
import type {
	ConvertedCredential, ConvertLegacyResult, Credential, CredentialInput, CredentialSecretKind, CredentialSettings, CredentialType,
} from '../types';

export const DEFAULT_PORT: Record<CredentialType, number> = { ssh: 22, rdp: 3389, smb: SMB_PORT };

export interface CredentialForm {
	type: CredentialType;
	username: string;
	domain: string;
	label: string;
	default: boolean;
	requiredGroup: string;
	secretKind: CredentialSecretKind;
	password: string;
	privateKey: string;
	passphrase: string;
	host: string;
	/** '' = the usual port of the type. */
	port: number | '';
	firstCommand: string;
	security: '' | 'nla' | 'tls';
	keyboard: string;
	console: boolean;
	/** SMB: \\nas\projects, in place of host and port. */
	address: string;
	readOnly: boolean;
}

export const emptyCredentialForm = (): CredentialForm => ({
	type: 'ssh',
	username: '',
	domain: '',
	label: '',
	default: false,
	requiredGroup: '',
	secretKind: 'password',
	password: '',
	privateKey: '',
	passphrase: '',
	host: '',
	port: '',
	firstCommand: '',
	security: '',
	keyboard: '',
	console: false,
	address: '',
	readOnly: false,
});

/** The form for an existing credential; its secret fields are empty, which keeps the stored secret. */
export const formFromCredential = (c: Credential): CredentialForm => ({
	...emptyCredentialForm(),
	type: c.type,
	username: c.username,
	domain: c.domain ?? '',
	label: c.label ?? '',
	default: c.default,
	requiredGroup: c.required_group ?? '',
	secretKind: c.secret_kind,
	host: c.settings?.host ?? '',
	port: c.settings?.port || '',
	firstCommand: c.settings?.first_command ?? '',
	security: c.settings?.security ?? '',
	keyboard: c.settings?.keyboard ?? '',
	console: c.settings?.console === true,
	address: c.type === 'smb' && c.settings?.share ? shareTitle({ ...c.settings, host: c.settings.host ?? '', share: c.settings.share }) : '',
	readOnly: c.settings?.read_only === true,
});

/** An edit that leaves the secret fields empty and the kind as it is keeps the stored secret. */
const keepsSecret = (form: CredentialForm, existing?: Credential | null): boolean => {
	if (!existing || existing.secret_kind !== form.secretKind) return false;
	if (form.secretKind === 'password') return !form.password;
	return form.secretKind === 'private_key' && !form.privateKey.trim();
};

const settingsOf = (form: CredentialForm): CredentialSettings => {
	if (form.type === 'smb') {
		const address = parseShareAddress(form.address);
		if ('problem' in address) return {};
		const { host, port, share } = address;
		return { ...(host ? { host } : {}), ...(port ? { port } : {}), share, ...(form.readOnly ? { read_only: true } : {}) };
	}
	const host = form.host.trim();
	const command = form.firstCommand.trim();
	return {
		...(host ? { host } : {}),
		...(form.port ? { port: form.port } : {}),
		...(command && form.type === 'ssh' ? { first_command: command } : {}),
		...(form.type === 'rdp'
			? {
					...(form.security ? { security: form.security } : {}),
					...(form.keyboard ? { keyboard: form.keyboard } : {}),
					...(form.console ? { console: true } : {}),
				}
			: {}),
	};
};

export const credentialInput = (form: CredentialForm, existing?: Credential | null): CredentialInput => {
	const input: CredentialInput = {
		type: form.type,
		username: form.username.trim(),
		domain: form.type === 'ssh' ? '' : form.domain.trim(),
		label: form.label.trim(),
		default: form.default,
		required_group: form.requiredGroup,
		settings: settingsOf(form),
		secret_kind: keepsSecret(form, existing) ? '' : form.secretKind,
	};
	if (input.secret_kind === 'password') input.password = form.password;
	if (input.secret_kind === 'private_key') {
		// SSH libraries want Unix line ends and a final newline, which pasting often loses.
		input.private_key = `${form.privateKey.replace(/\r\n?/g, '\n').trim()}\n`;
		if (form.passphrase) input.passphrase = form.passphrase;
	}
	return input;
};

/** The request that only makes a credential the default. */
export const defaultInput = (c: Credential): CredentialInput => ({
	type: c.type,
	username: c.username,
	domain: c.domain ?? '',
	label: c.label ?? '',
	default: true,
	required_group: c.required_group ?? '',
	settings: c.settings ?? {},
	secret_kind: '',
});

/** What is wrong with a pasted private key, or ''. Whether it can be read is checked by the server. */
export const privateKeyProblem = (key: string): string => {
	if (/^\s*PuTTY-User-Key-File/.test(key)) {
		return t('PuTTY keys (.ppk) can’t be used. In PuTTYgen, choose Conversions, then Export OpenSSH key.');
	}
	if (/^\s*(ssh-|ecdsa-|sk-)/.test(key) || /BEGIN [A-Z0-9 ]*PUBLIC KEY/.test(key)) {
		return t('This is the public key. Use the private one, the file without .pub.');
	}
	if (!/BEGIN [A-Z0-9 ]*PRIVATE KEY/.test(key)) return t('This doesn’t look like a private key.');
	return '';
};

export type CredentialProblems = Partial<Record<'address' | 'username' | 'password' | 'privateKey' | 'host' | 'port', string>>;

export const credentialProblems = (form: CredentialForm, existing?: Credential | null): CredentialProblems => {
	const problems: CredentialProblems = {};
	const address = form.type === 'smb' ? shareProblem(form.address) : '';
	if (address) problems.address = address;
	if (!form.username.trim()) problems.username = t('Enter a username.');

	if (!keepsSecret(form, existing)) {
		if (form.secretKind === 'password' && !form.password) problems.password = t('Enter the password.');
		if (form.secretKind === 'private_key') {
			const problem = form.privateKey.trim() ? privateKeyProblem(form.privateKey) : t('Paste the private key or choose its file.');
			if (problem) problems.privateKey = problem;
		}
	}
	else if (form.secretKind === 'private_key' && form.passphrase) {
		problems.privateKey = t('To change the passphrase, add the key again too.');
	}

	if (form.type === 'smb') return problems;
	const host = form.host.trim();
	if (/[\s/@]/.test(host) || /^[^:]+:\d+$/.test(host)) problems.host = t('Enter only a host name or IP address.');
	if (form.port !== '' && (!Number.isInteger(form.port) || form.port < 1 || form.port > 65535)) {
		problems.port = t('Enter a port from 1 to 65535.');
	}
	return problems;
};

/** The default can't be switched off: the first of its type always is, and another one takes it over. */
export const defaultLocked = (list: Credential[], type: CredentialType, existing?: Credential | null): boolean =>
	!!existing?.default || !list.some(c => c.type === type && c.id !== existing?.id);

export const groupChoices = (groups: string[], current: string): string[] =>
	[...new Set([...groups, current])].filter(Boolean).sort((a, b) => a.localeCompare(b));

// ---- Texts ----

export const typeLabel = (type: CredentialType): string => type.toUpperCase();

export const accountName = (c: Pick<Credential, 'username' | 'domain'>): string => (c.domain ? `${c.domain}\\${c.username}` : c.username);

/** Where the credential works, when that isn't the device itself at the usual port; else ''. */
export const addressText = (c: Pick<Credential, 'type' | 'settings'>): string => {
	const host = c.settings?.host ?? '';
	if (c.type === 'smb' && c.settings?.share) return shareTitle({ ...c.settings, host, share: c.settings.share });
	const port = c.settings?.port || DEFAULT_PORT[c.type];
	if (!host || host === 'localhost' || host === '127.0.0.1') return port === DEFAULT_PORT[c.type] ? '' : t('port {port}', { port: String(port) });
	return `${host.includes(':') ? `[${host}]` : host}:${port}`;
};

export const secretSummary = (c: Pick<Credential, 'secret_kind' | 'has_passphrase'>): string => {
	if (c.secret_kind === 'password') return t('password');
	if (c.secret_kind === 'private_key') return c.has_passphrase ? t('key with passphrase') : tc('private key', 'key');
	return t('asks for the password');
};

/** `saving`: while adding or editing, where saving without a secret works with a locked vault too. */
export const credentialErrorMessage = (err: unknown, { saving = false } = {}): string => {
	const title = apiErrorTitle(err);
	if (httpStatusOf(err) === 409 && /vault/i.test(title)) {
		if (/lock/i.test(title)) {
			return saving
				? t('The vault is locked. Unlock it to use saved passwords and keys, or choose “Ask each time” to save only the username.')
				: t('The vault is locked. Unlock it to use saved passwords and keys.');
		}
		return saving
			? t('The vault isn’t set up. Set it up to use saved passwords and keys, or choose “Ask each time” to save only the username.')
			: t('The vault isn’t set up. Set it up to use saved passwords and keys.');
	}
	const message = apiErrorMessage(err);
	return message.charAt(0).toUpperCase() + message.slice(1);
};

// ---- Moving ssh-user and ssh-pass ----

const SKIP_REASONS: Record<string, () => string> = {
	has_credential: () => t('This device already has an SSH credential.'),
	no_username: () => t('This device has no ssh-user entry to move.'),
	groups_differ: () => t('The ssh-user and ssh-pass entries belong to different user groups. Give them the same group first.'),
	not_readable: () => t('You aren’t in the user group that may read these entries.'),
	device_not_found: () => t('This device wasn’t found, or you don’t have access to it.'),
};

export const skipReasonText = (reason: string): string =>
	(Object.hasOwn(SKIP_REASONS, reason) ? SKIP_REASONS[reason]!() : t('The server skipped this device ({reason}).', { reason }));

/** What a conversion result says about one device. */
export const conversionFor = (result: ConvertLegacyResult, clientId: string): { converted: ConvertedCredential } | { skipped: string } => {
	const converted = result.converted?.find(c => c.client_id === clientId);
	if (converted) return { converted };
	return { skipped: skipReasonText(result.skipped?.find(s => s.client_id === clientId)?.reason ?? 'no_username') };
};

/** Who gains what by the conversion. */
export const conversionNote = (c: ConvertedCredential): string => {
	const group = c.required_group;
	if (group) {
		return c.has_password
			? t('Members of {group} who can open tunnels to this device will be able to use this password, but not see it. Today only people with the vault permission can.', { group })
			: t('Members of {group} who can open tunnels to this device will be able to use this sign-in. There is no password, so Procy asks for it when connecting.', { group });
	}
	return c.has_password
		? t('Anyone who can open tunnels to this device will be able to use this password, but not see it. Today only people with the vault permission can.')
		: t('Anyone who can open tunnels to this device will be able to use this sign-in. There is no password, so Procy asks for it when connecting.');
};

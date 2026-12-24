/**
 * The user's own SSH keys: form rules, request bodies and texts of the profile's SSH keys card.
 * Pure helpers, tested in tests/sshKeys.test.ts.
 */
import { credentialErrorMessage, privateKeyProblem } from './credentials.ts';
import { intlLocale, language, t, tn } from './i18n.ts';
import type { PassphraseReason, PassphraseRule, SshKey, SshKeyChange, SshKeyInput } from '../types';

/** Of a passphrase that is chosen here; an imported key keeps the one it has. */
export const MIN_PASSPHRASE = 8;

export interface SshKeyForm {
	source: 'generate' | 'import';
	name: string;
	username: string;
	privateKey: string;
	passphrase: string;
	repeat: string;
	default: boolean;
	allOrganizations: boolean;
	/** Usable by `procy ssh` (capability `ssh_key_signing`); null until the user chooses, then the default of the source counts. */
	cli: boolean | null;
}

export const emptySshKeyForm = (): SshKeyForm => ({
	source: 'generate', name: '', username: '', privateKey: '', passphrase: '', repeat: '', default: false, allOrganizations: false, cli: null,
});

/**
 * Whether `procy ssh` may use the key: as chosen, else on for a generated key (it opens nothing but what the user puts it
 * on) and off for an imported one (it may open other servers too). The server has the same defaults.
 */
export const usesCli = (form: Pick<SshKeyForm, 'source' | 'cli'>): boolean => form.cli ?? form.source === 'generate';

export const cliHelp = (): string => t('procy ssh can then sign in with this key from any computer you’re signed in to Procy on. The key stays on Procy.');
export const cliImportWarning = (): string => t('Turn it on only if this key opens nothing but your devices in Procy: a stolen Procy session could use it elsewhere too.');

/** Whether a pasted private key is encrypted, so that its own passphrase is needed. False when that can't be told. */
export const isLockedKey = (key: string): boolean => {
	if (/BEGIN ENCRYPTED PRIVATE KEY|^Proc-Type: *4,ENCRYPTED/m.test(key)) return true;
	const body = /BEGIN OPENSSH PRIVATE KEY-+([\s\S]*?)(-+END|$)/.exec(key)?.[1]?.replace(/\s+/g, '');
	if (!body) return false;
	try {
		// "openssh-key-v1", a zero byte, then the cipher's name with its length in four bytes
		const start = atob(body.slice(0, 64));
		const length = start.charCodeAt(18);
		return start.startsWith('openssh-key-v1\0') && start.slice(19, 19 + length) !== 'none';
	}
	catch {
		return false;
	}
};

export const OPTIONAL_PASSPHRASE: PassphraseRule = { required: false, reason: '' };

/** meta.passphrase_required and meta.passphrase_reason of GET /me/ssh-keys; optional when an older server leaves them out. */
export const parsePassphraseRule = (meta: unknown): PassphraseRule => {
	const m = (meta ?? {}) as { passphrase_required?: unknown; passphrase_reason?: unknown };
	if (m.passphrase_required !== true) return OPTIONAL_PASSPHRASE;
	const reason: PassphraseReason = m.passphrase_reason === 'password' || m.passphrase_reason === 'old_session' ? m.passphrase_reason : '';
	return { required: true, reason };
};

/** Why a new key needs a passphrase, in one sentence, or '' when it doesn't. */
export const passphraseRequiredText = (rule: PassphraseRule): string => {
	if (!rule.required) return '';
	if (rule.reason === 'password') return t('A passphrase is needed: somebody else may know the password of your account.');
	if (rule.reason === 'old_session') {
		return t('A passphrase is needed: how you sign in changed after you signed in here. Sign out and in again to add a key without one.');
	}
	return t('A passphrase is needed here.');
};

export type SshKeyProblems = Partial<Record<'name' | 'privateKey' | 'passphrase' | 'repeat', string>>;

/** `rule`: whether a new key needs a passphrase (GET /me/ssh-keys meta). A locked key always needs its own. */
export const sshKeyProblems = (form: SshKeyForm, rule: PassphraseRule = OPTIONAL_PASSPHRASE): SshKeyProblems => {
	const problems: SshKeyProblems = {};
	if (!form.name.trim()) problems.name = t('Enter a name.');
	const imported = form.source === 'import';
	if (imported) {
		const problem = form.privateKey.trim() ? privateKeyProblem(form.privateKey) : t('Paste the private key or choose its file.');
		if (problem) problems.privateKey = problem;
	}
	if (imported && isLockedKey(form.privateKey)) {
		if (!form.passphrase) problems.passphrase = t('This key has a passphrase. Enter it.');
	}
	else if (!form.passphrase) {
		if (rule.required) problems.passphrase = t('Enter a passphrase for this key.');
	}
	else if ([...form.passphrase].length < MIN_PASSPHRASE) problems.passphrase = t('Use at least {n} characters.', { n: MIN_PASSPHRASE });
	else if (form.repeat !== form.passphrase) problems.repeat = t('The passphrases are different.');
	return problems;
};

/** `cli`: the server signs for `procy ssh` (capability `ssh_key_signing`); older servers get no `cli`. */
export const sshKeyInput = (form: SshKeyForm, cli = false): SshKeyInput => ({
	name: form.name.trim(),
	username: form.username.trim(),
	default: form.default,
	// SSH libraries want Unix line ends and a final newline, which pasting often loses.
	...(form.source === 'import' ? { private_key: `${form.privateKey.replace(/\r\n?/g, '\n').trim()}\n` } : { generate: true }),
	...(form.passphrase ? { passphrase: form.passphrase } : {}),
	...(form.allOrganizations ? { all_organizations: true } : {}),
	...(cli ? { cli: usesCli(form) } : {}),
});

/** Body of PUT /me/ssh-keys/{id}. `cli` as for sshKeyInput; an untouched choice is sent as the key has it. */
export const sshKeyChange = (form: SshKeyForm, cli = false): SshKeyChange => ({
	name: form.name.trim(),
	username: form.username.trim(),
	default: form.default,
	...(cli && form.cli !== null ? { cli: form.cli } : {}),
});

// ---- Texts ----

export const keyCount = (n: number): string => (n === 0 ? t('None yet') : tn('{n} key', '{n} keys', n));

export const loginText = (key: Pick<SshKey, 'username'>): string => (key.username ? t('Signs in as {username}', { username: key.username }) : t('Username depends on the device'));

/** What a password change does to the user's keys, or '' if nothing. `elsewhere`: how many it deletes in other organizations. */
export const passwordChangeWarning = (keys: Pick<SshKey, 'name' | 'ends_with_password_change'>[], elsewhere: number): string => {
	const names = keys.filter(k => k.ends_with_password_change).map(k => t('“{name}”', { name: k.name }));
	if (!names.length && !elsewhere) return '';
	const list = language() === 'en'
		? (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0])
		: new Intl.ListFormat(intlLocale(), { type: 'conjunction' }).format(names);
	const params = { names: list ?? '' };
	if (!elsewhere) {
		return names.length > 1
			? t('Changing your password deletes your SSH keys {names}: somebody else may know your current password. Keys with a passphrase stay.', params)
			: t('Changing your password deletes your SSH key {names}: somebody else may know your current password. Keys with a passphrase stay.', params);
	}
	if (!names.length) {
		return tn(
			'Changing your password deletes {n} SSH key in your other organizations: somebody else may know your current password. Keys with a passphrase stay.',
			'Changing your password deletes {n} SSH keys in your other organizations: somebody else may know your current password. Keys with a passphrase stay.',
			elsewhere,
		);
	}
	return names.length > 1
		? tn(
				'Changing your password deletes your SSH keys {names}, and {n} SSH key in your other organizations: somebody else may know your current password. Keys with a passphrase stay.',
				'Changing your password deletes your SSH keys {names}, and {n} SSH keys in your other organizations: somebody else may know your current password. Keys with a passphrase stay.',
				elsewhere, params,
			)
		: tn(
				'Changing your password deletes your SSH key {names}, and {n} SSH key in your other organizations: somebody else may know your current password. Keys with a passphrase stay.',
				'Changing your password deletes your SSH key {names}, and {n} SSH keys in your other organizations: somebody else may know your current password. Keys with a passphrase stay.',
				elsewhere, params,
			);
};

export const sshKeyErrorMessage = (err: unknown): string => credentialErrorMessage(err);

/**
 * The user's own SSH keys: form rules, request bodies and texts of the profile's SSH keys card.
 * Pure helpers, tested in tests/sshKeys.test.ts.
 */
import { credentialErrorMessage, privateKeyProblem } from './credentials.ts';
import type { SshKey, SshKeyInput } from '../types';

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
}

export const emptySshKeyForm = (): SshKeyForm => ({
	source: 'generate', name: '', username: '', privateKey: '', passphrase: '', repeat: '', default: false, allOrganizations: false,
});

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

export type SshKeyProblems = Partial<Record<'name' | 'privateKey' | 'passphrase' | 'repeat', string>>;

export const sshKeyProblems = (form: SshKeyForm): SshKeyProblems => {
	const problems: SshKeyProblems = {};
	if (!form.name.trim()) problems.name = 'Enter a name.';
	const imported = form.source === 'import';
	if (imported) {
		const problem = form.privateKey.trim() ? privateKeyProblem(form.privateKey) : 'Paste the private key or choose its file.';
		if (problem) problems.privateKey = problem;
	}
	if (imported && isLockedKey(form.privateKey)) {
		if (!form.passphrase) problems.passphrase = 'This key has a passphrase. Enter it.';
	}
	else if (form.passphrase) {
		if ([...form.passphrase].length < MIN_PASSPHRASE) problems.passphrase = `Use at least ${MIN_PASSPHRASE} characters.`;
		else if (form.repeat !== form.passphrase) problems.repeat = 'The passphrases are different.';
	}
	return problems;
};

export const sshKeyInput = (form: SshKeyForm): SshKeyInput => ({
	name: form.name.trim(),
	username: form.username.trim(),
	default: form.default,
	// SSH libraries want Unix line ends and a final newline, which pasting often loses.
	...(form.source === 'import' ? { private_key: `${form.privateKey.replace(/\r\n?/g, '\n').trim()}\n` } : { generate: true }),
	...(form.passphrase ? { passphrase: form.passphrase } : {}),
	...(form.allOrganizations ? { all_organizations: true } : {}),
});

// ---- Texts ----

export const keyCount = (n: number): string => (n === 0 ? 'None yet' : n === 1 ? '1 key' : `${n} keys`);

export const loginText = (key: Pick<SshKey, 'username'>): string => (key.username ? `Signs in as ${key.username}` : 'Username depends on the device');

/** What a password change does to the user's keys, or '' if nothing. `elsewhere`: how many it deletes in other organizations. */
export const passwordChangeWarning = (keys: Pick<SshKey, 'name' | 'ends_with_password_change'>[], elsewhere: number): string => {
	const names = keys.filter(k => k.ends_with_password_change).map(k => `“${k.name}”`);
	const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
	const gone = [
		...(names.length ? [`your SSH ${names.length > 1 ? 'keys' : 'key'} ${list}`] : []),
		...(elsewhere ? [`${elsewhere} SSH ${elsewhere > 1 ? 'keys' : 'key'} in your other organizations`] : []),
	];
	if (!gone.length) return '';
	return `Changing your password deletes ${gone.join(', and ')}: `
		+ 'somebody else may know your current password. Keys with a passphrase stay.';
};

export const sshKeyErrorMessage = (err: unknown): string => credentialErrorMessage(err);

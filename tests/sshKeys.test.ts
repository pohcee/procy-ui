import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	emptySshKeyForm, isLockedKey, keyCount, loginText, OPTIONAL_PASSPHRASE, parsePassphraseRule, passphraseRequiredText, passwordChangeWarning,
	sshKeyChange, sshKeyInput, sshKeyProblems, usesCli,
} from '../utils/sshKeys.ts';

/** Only the beginning of a key, which says how it is encrypted. */
const openssh = (cipher: string) => {
	const start = btoa(`openssh-key-v1\0\0\0\0${String.fromCharCode(cipher.length)}${cipher}\0\0\0\x04none${'\0'.repeat(60)}`);
	return `-----BEGIN OPENSSH PRIVATE KEY-----\n${start.replace(/(.{20})/g, '$1\n')}\n-----END OPENSSH PRIVATE KEY-----\n`;
};

describe('isLockedKey', () => {
	it('tells whether a key has a passphrase', () => {
		assert.equal(isLockedKey(openssh('none')), false);
		assert.equal(isLockedKey(openssh('aes256-ctr')), true);
		assert.equal(isLockedKey(openssh('aes256-ctr').replaceAll('\n', '\r\n')), true);
		assert.equal(isLockedKey('-----BEGIN RSA PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: x\n'), true);
		assert.equal(isLockedKey('-----BEGIN ENCRYPTED PRIVATE KEY-----\nAAAA\n'), true);
		assert.equal(isLockedKey('-----BEGIN RSA PRIVATE KEY-----\nAAAA\n'), false);
	});
	it('says no for what it can’t read', () => {
		for (const text of ['', 'hello', '-----BEGIN OPENSSH PRIVATE KEY-----\n%%%%\n-----END OPENSSH PRIVATE KEY-----']) {
			assert.equal(isLockedKey(text), false, text);
		}
	});
});

describe('sshKeyProblems', () => {
	const form = { ...emptySshKeyForm(), name: 'laptop' };
	it('accepts a name alone for a new key', () => {
		assert.deepEqual(sshKeyProblems(form), {});
		assert.ok(sshKeyProblems({ ...form, name: ' ' }).name);
	});
	it('checks a new passphrase twice, and its length', () => {
		assert.ok(sshKeyProblems({ ...form, passphrase: 'short', repeat: 'short' }).passphrase);
		assert.ok(sshKeyProblems({ ...form, passphrase: 'long enough', repeat: 'long enougH' }).repeat);
		assert.deepEqual(sshKeyProblems({ ...form, passphrase: 'long enough', repeat: 'long enough' }), {});
	});
	it('wants a private key to import', () => {
		const imported = { ...form, source: 'import' as const };
		assert.ok(sshKeyProblems(imported).privateKey);
		assert.match(sshKeyProblems({ ...imported, privateKey: 'PuTTY-User-Key-File-3: ssh-ed25519' }).privateKey!, /PuTTYgen/);
		assert.deepEqual(sshKeyProblems({ ...imported, privateKey: openssh('none') }), {});
	});
	it('wants the passphrase that a key has, as short as it is', () => {
		const locked = { ...form, source: 'import' as const, privateKey: openssh('aes256-ctr') };
		assert.ok(sshKeyProblems(locked).passphrase);
		assert.deepEqual(sshKeyProblems({ ...locked, passphrase: 'x' }), {});
	});
});

describe('a required passphrase', () => {
	const form = { ...emptySshKeyForm(), name: 'laptop' };
	const rule = { required: true, reason: 'password' as const };
	it('is wanted for a new key and an unencrypted imported one', () => {
		assert.ok(sshKeyProblems(form, rule).passphrase);
		assert.ok(sshKeyProblems({ ...form, source: 'import', privateKey: openssh('none') }, rule).passphrase);
		assert.deepEqual(sshKeyProblems({ ...form, passphrase: 'long enough', repeat: 'long enough' }, rule), {});
		assert.ok(sshKeyProblems({ ...form, passphrase: 'short', repeat: 'short' }, rule).passphrase);
	});
	it('is the key’s own for an encrypted one', () => {
		const locked = { ...form, source: 'import' as const, privateKey: openssh('aes256-ctr') };
		assert.match(sshKeyProblems(locked, rule).passphrase!, /This key has a passphrase/);
		assert.deepEqual(sshKeyProblems({ ...locked, passphrase: 'x' }, rule), {});
	});
	it('is optional unless the server says otherwise', () => {
		assert.deepEqual(sshKeyProblems(form, OPTIONAL_PASSPHRASE), {});
		assert.deepEqual(parsePassphraseRule(undefined), OPTIONAL_PASSPHRASE);
		assert.deepEqual(parsePassphraseRule({ ends_with_password_change_elsewhere: 2 }), OPTIONAL_PASSPHRASE);
		assert.deepEqual(parsePassphraseRule({ passphrase_required: false, passphrase_reason: 'password' }), OPTIONAL_PASSPHRASE);
		assert.deepEqual(parsePassphraseRule({ passphrase_required: true, passphrase_reason: 'password' }), rule);
		assert.deepEqual(parsePassphraseRule({ passphrase_required: true, passphrase_reason: 'old_session' }), { required: true, reason: 'old_session' });
		assert.deepEqual(parsePassphraseRule({ passphrase_required: true, passphrase_reason: 'later' }), { required: true, reason: '' });
	});
	it('says why', () => {
		assert.equal(passphraseRequiredText(OPTIONAL_PASSPHRASE), '');
		assert.match(passphraseRequiredText(rule), /may know the password of your account/);
		assert.match(passphraseRequiredText({ required: true, reason: 'old_session' }), /Sign out and in again/);
		assert.ok(passphraseRequiredText({ required: true, reason: '' }));
	});
});

describe('sshKeyInput', () => {
	it('sends what the form asks for, and no pasted key with a new one', () => {
		assert.deepEqual(sshKeyInput({ ...emptySshKeyForm(), name: ' laptop ', username: ' jason ', privateKey: 'left over' }),
			{ name: 'laptop', username: 'jason', default: false, generate: true });
		assert.deepEqual(sshKeyInput({
			...emptySshKeyForm(), source: 'import', name: 'a', privateKey: '\r\nA\r\nB  ', passphrase: ' p ', default: true, allOrganizations: true,
		}), { name: 'a', username: '', default: true, private_key: 'A\nB\n', passphrase: ' p ', all_organizations: true });
	});
});

describe('procy ssh', () => {
	const form = { ...emptySshKeyForm(), name: 'laptop' };
	const imported = { ...form, source: 'import' as const, privateKey: 'K' };
	it('is on for a generated key and off for an imported one, until the user chooses', () => {
		assert.equal(usesCli(form), true);
		assert.equal(usesCli(imported), false);
		assert.equal(usesCli({ ...form, cli: false }), false);
		assert.equal(usesCli({ ...imported, cli: true }), true);
	});
	it('is sent only to a server that signs', () => {
		assert.equal('cli' in sshKeyInput(form), false);
		assert.equal('cli' in sshKeyInput({ ...imported, cli: true }), false);
		assert.equal(sshKeyInput(form, true).cli, true);
		assert.equal(sshKeyInput(imported, true).cli, false);
		assert.equal(sshKeyInput({ ...imported, cli: true }, true).cli, true);
	});
	it('is changed on edit only as chosen', () => {
		assert.deepEqual(sshKeyChange({ ...form, username: ' u ', cli: true }), { name: 'laptop', username: 'u', default: false });
		assert.deepEqual(sshKeyChange({ ...form, cli: false }, true), { name: 'laptop', username: '', default: false, cli: false });
		assert.equal('cli' in sshKeyChange(form, true), false);
	});
});

describe('texts', () => {
	it('counts keys and says who they sign in as', () => {
		assert.deepEqual([0, 1, 2].map(keyCount), ['None yet', '1 key', '2 keys']);
		assert.equal(loginText({ username: 'jason' }), 'Signs in as jason');
		assert.match(loginText({ username: '' }), /device/);
	});
	it('names the keys that a password change deletes, if there are any', () => {
		const a = { name: 'a', ends_with_password_change: true }, b = { ...a, name: 'b' }, stays = { name: 'stays' };
		assert.equal(passwordChangeWarning([], 0), '');
		assert.equal(passwordChangeWarning([stays], 0), '');
		assert.match(passwordChangeWarning([stays, a], 0), /^Changing your password deletes your SSH key “a”: /);
		assert.match(passwordChangeWarning([a, stays, b], 1), /deletes your SSH keys “a” and “b”, and 1 SSH key in your other organizations: /);
	});
	it('counts those in other organizations, also if there are none here', () => {
		assert.match(passwordChangeWarning([], 1), /^Changing your password deletes 1 SSH key in your other organizations: /);
		assert.match(passwordChangeWarning([{ name: 'stays' }], 3), /^Changing your password deletes 3 SSH keys in your other organizations: /);
	});
});

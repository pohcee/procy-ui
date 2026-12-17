import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	accountName, addressText, conversionFor, conversionNote, credentialErrorMessage, credentialInput, credentialProblems, defaultInput, defaultLocked,
	emptyCredentialForm, formFromCredential, groupChoices, privateKeyProblem, secretSummary, skipReasonText, typeLabel,
} from '../utils/credentials.ts';
import type { Credential } from '../types.ts';

const saved = (over: Partial<Credential> = {}): Credential => ({
	id: 1, client_id: 'web-01', type: 'ssh', username: 'ubuntu', domain: '', label: '', secret_kind: 'password', has_passphrase: false,
	fingerprint: '', default: true, required_group: '', settings: {}, created_at: '', updated_at: '', created_by: 'ann', updated_by: 'ann', ...over,
});
const KEY = '-----BEGIN OPENSSH PRIVATE KEY-----\nAAAA\n-----END OPENSSH PRIVATE KEY-----';

describe('credentialInput', () => {
	it('sends a new password credential', () => {
		const form = { ...emptyCredentialForm(), username: ' ubuntu ', password: ' p w ' };
		assert.deepEqual(credentialInput(form), {
			type: 'ssh', username: 'ubuntu', domain: '', label: '', default: false, required_group: '', settings: {},
			secret_kind: 'password', password: ' p w ',
		});
	});
	it('sends a key with its passphrase, ending in a newline', () => {
		const form = { ...emptyCredentialForm(), username: 'a', secretKind: 'private_key' as const, password: 'left over', privateKey: `\r\n${KEY.replaceAll('\n', '\r\n')}  `, passphrase: 'x' };
		const input = credentialInput(form);
		assert.equal(input.private_key, `${KEY}\n`);
		assert.equal(input.passphrase, 'x');
		assert.equal('password' in input, false);
	});
	it('sends only a username when nothing is saved', () => {
		const input = credentialInput({ ...emptyCredentialForm(), username: 'a', secretKind: 'none', password: 'left over' });
		assert.equal(input.secret_kind, 'none');
		assert.equal('password' in input, false);
	});
	it('keeps the stored secret on an edit that leaves it empty', () => {
		const c = saved({ label: 'Main', settings: { port: 2222 } });
		const input = credentialInput({ ...formFromCredential(c), label: 'Other' }, c);
		assert.deepEqual(input, {
			type: 'ssh', username: 'ubuntu', domain: '', label: 'Other', default: true, required_group: '', settings: { port: 2222 }, secret_kind: '',
		});
	});
	it('replaces or removes the secret on an edit that says so', () => {
		const c = saved();
		assert.equal(credentialInput({ ...formFromCredential(c), password: 'new' }, c).secret_kind, 'password');
		assert.equal(credentialInput({ ...formFromCredential(c), secretKind: 'none' }, c).secret_kind, 'none');
	});
	it('puts the address and first command in the settings, the command for SSH only', () => {
		const form = { ...emptyCredentialForm(), username: 'a', host: ' 10.0.0.5 ', port: 3390, firstCommand: ' tmux attach ' };
		assert.deepEqual(credentialInput(form).settings, { host: '10.0.0.5', port: 3390, first_command: 'tmux attach' });
		const rdp = { ...form, type: 'rdp' as const, security: 'tls' as const, keyboard: 'de-de-qwertz', console: true };
		assert.deepEqual(credentialInput(rdp).settings, { host: '10.0.0.5', port: 3390, security: 'tls', keyboard: 'de-de-qwertz', console: true });
		assert.deepEqual(credentialInput({ ...rdp, type: 'ssh' }).settings, credentialInput(form).settings);
		assert.deepEqual(credentialInput({ ...rdp, security: '', keyboard: '', console: false }).settings, { host: '10.0.0.5', port: 3390 });
		assert.deepEqual(credentialInput({ ...form, type: 'rdp', domain: 'CORP' }).settings, { host: '10.0.0.5', port: 3390 });
	});
	it('sends a domain for RDP only', () => {
		const form = { ...emptyCredentialForm(), username: 'a', domain: 'CORP' };
		assert.equal(credentialInput(form).domain, '');
		assert.equal(credentialInput({ ...form, type: 'rdp' }).domain, 'CORP');
	});
	it('puts a shared drive in the settings', () => {
		const form = { ...emptyCredentialForm(), type: 'smb' as const, username: 'svc', domain: 'CORP', password: 'x', address: ' \\\\nas\\projects ', readOnly: true, host: 'left', firstCommand: 'over' };
		const input = credentialInput(form);
		assert.deepEqual(input.settings, { host: 'nas', share: 'projects', read_only: true });
		assert.equal(input.domain, 'CORP');
		assert.deepEqual(credentialInput({ ...form, address: '//localhost:1445/data', readOnly: false }).settings, { port: 1445, share: 'data' });
		assert.deepEqual(credentialInput({ ...form, type: 'ssh' }).settings, { host: 'left', first_command: 'over' });
	});
	it('keeps a shared drive as it is on an edit', () => {
		const c = saved({ type: 'smb', settings: { host: 'nas', port: 1445, share: 'my files', read_only: true } });
		const form = formFromCredential(c);
		assert.equal(form.address, '\\\\nas:1445\\my files');
		assert.deepEqual(credentialInput(form, c).settings, c.settings);
		assert.equal(formFromCredential(saved()).address, '');
	});
	it('makes another one the default without touching its secret', () => {
		const c = saved({ default: false, required_group: 'IT', settings: { host: '10.0.0.5' } });
		assert.deepEqual(defaultInput(c), {
			type: 'ssh', username: 'ubuntu', domain: '', label: '', default: true, required_group: 'IT', settings: { host: '10.0.0.5' }, secret_kind: '',
		});
	});
});

describe('credentialProblems', () => {
	const ok = { ...emptyCredentialForm(), username: 'ubuntu', password: 'x' };
	it('accepts a complete form', () => {
		assert.deepEqual(credentialProblems(ok), {});
		assert.deepEqual(credentialProblems({ ...ok, secretKind: 'none', password: '' }), {});
	});
	it('asks for what is missing', () => {
		assert.ok(credentialProblems({ ...ok, username: ' ' }).username);
		assert.ok(credentialProblems({ ...ok, password: '' }).password);
		assert.ok(credentialProblems({ ...ok, secretKind: 'private_key' }).privateKey);
	});
	it('lets an edit leave the saved secret empty, but not a different kind', () => {
		const c = saved();
		assert.deepEqual(credentialProblems(formFromCredential(c), c), {});
		assert.ok(credentialProblems({ ...formFromCredential(c), secretKind: 'private_key' }, c).privateKey);
		const key = saved({ secret_kind: 'private_key' });
		assert.deepEqual(credentialProblems(formFromCredential(key), key), {});
		assert.ok(credentialProblems({ ...formFromCredential(key), passphrase: 'new' }, key).privateKey);
	});
	it('checks the address', () => {
		for (const port of [0, 65536, 2.5, -1]) assert.ok(credentialProblems({ ...ok, port }).port, String(port));
		assert.deepEqual(credentialProblems({ ...ok, port: '' }), {});
		assert.deepEqual(credentialProblems({ ...ok, host: 'db.internal', port: 22 }), {});
		for (const host of ['a b', 'ssh://a', 'a/b', 'me@a', '10.0.0.5:22']) assert.ok(credentialProblems({ ...ok, host }).host, host);
		assert.deepEqual(credentialProblems({ ...ok, host: 'fe80::1' }), {});
	});
});

describe('credentialProblems of a shared drive', () => {
	it('checks its address instead of host and port', () => {
		const form = { ...emptyCredentialForm(), type: 'smb' as const, username: 'svc', password: 'x', address: '//nas/projects', host: 'a b', port: 0 };
		assert.deepEqual(credentialProblems(form), {});
		assert.ok(credentialProblems({ ...form, address: 'nas' }).address);
		assert.ok(credentialProblems({ ...form, address: '//nas/projects/a' }).address);
	});
});

describe('privateKeyProblem', () => {
	it('explains the usual mistakes', () => {
		assert.equal(privateKeyProblem(KEY), '');
		assert.match(privateKeyProblem('PuTTY-User-Key-File-3: ssh-ed25519'), /PuTTYgen/);
		assert.match(privateKeyProblem('ssh-ed25519 AAAA me@host'), /public/);
		assert.match(privateKeyProblem('---- BEGIN SSH2 PUBLIC KEY ----'), /public/);
		assert.match(privateKeyProblem('hello'), /private key/);
	});
});

describe('texts', () => {
	it('names the account and the address', () => {
		assert.equal(accountName(saved()), 'ubuntu');
		assert.equal(accountName(saved({ type: 'rdp', domain: 'CORP', username: 'svc' })), 'CORP\\svc');
		assert.equal(addressText(saved()), '');
		assert.equal(addressText(saved({ settings: { host: 'localhost', port: 22 } })), '');
		assert.equal(addressText(saved({ settings: { port: 2222 } })), 'port 2222');
		assert.equal(addressText(saved({ settings: { host: '10.0.0.5' } })), '10.0.0.5:22');
		assert.equal(addressText(saved({ type: 'rdp', settings: { host: 'fe80::1' } })), '[fe80::1]:3389');
	});
	it('names a shared drive', () => {
		const c = saved({ type: 'smb', settings: { host: 'nas', share: 'projects' } });
		assert.equal(typeLabel('smb'), 'SMB');
		assert.equal(addressText(c), '\\\\nas\\projects');
		assert.equal(addressText(saved({ type: 'smb', settings: { host: 'nas' } })), 'nas:445');
	});
	it('says what is saved', () => {
		assert.equal(secretSummary(saved()), 'password');
		assert.equal(secretSummary(saved({ secret_kind: 'none' })), 'asks for the password');
		assert.equal(secretSummary(saved({ secret_kind: 'private_key' })), 'key');
		assert.equal(secretSummary(saved({ secret_kind: 'private_key', has_passphrase: true })), 'key with passphrase');
	});
	it('explains a locked vault', () => {
		const err = (title: string, status = 409) => ({ status, data: { errors: [{ title }] } });
		assert.match(credentialErrorMessage(err('vault is locked'), { saving: true }), /locked.*username/i);
		assert.match(credentialErrorMessage(err('vault is not initialized'), { saving: true }), /set up.*username/i);
		assert.doesNotMatch(credentialErrorMessage(err('vault is locked')), /username/);
		assert.equal(credentialErrorMessage(err('wrong passphrase', 400)), 'Wrong passphrase');
	});
});

describe('default and group rules', () => {
	it('fixes the default on the first of its type and on the current default', () => {
		const list = [saved(), saved({ id: 2, default: false })];
		assert.equal(defaultLocked([], 'ssh', null), true);
		assert.equal(defaultLocked(list, 'ssh', null), false);
		assert.equal(defaultLocked(list, 'rdp', null), true);
		assert.equal(defaultLocked(list, 'ssh', list[0]!), true);
		assert.equal(defaultLocked(list, 'ssh', list[1]!), false);
	});
	it('offers the known groups and the current one', () => {
		assert.deepEqual(groupChoices(['IT', 'Admins', 'IT'], 'Gone'), ['Admins', 'Gone', 'IT']);
		assert.deepEqual(groupChoices([], ''), []);
	});
});

describe('moving ssh-user', () => {
	const converted = { client_id: 'web-01', client_name: 'web-01', username: 'ubuntu', has_password: true, required_group: '' };
	it('finds this device in the result', () => {
		const result = { dry_run: true, converted: [converted], skipped: [] };
		assert.deepEqual(conversionFor(result, 'web-01'), { converted });
		assert.deepEqual(conversionFor(result, 'other'), { skipped: skipReasonText('no_username') });
		assert.deepEqual(
			conversionFor({ dry_run: true, converted: [], skipped: [{ client_id: 'web-01', client_name: '', reason: 'groups_differ' }] }, 'web-01'),
			{ skipped: skipReasonText('groups_differ') },
		);
	});
	it('has a text for every reason, also an unknown one', () => {
		const texts = ['has_credential', 'no_username', 'groups_differ', 'not_readable', 'device_not_found', 'new_reason'].map(skipReasonText);
		assert.equal(new Set(texts).size, 6);
		assert.ok(texts.every(t => t.length > 10));
	});
	it('says who will be able to use the password', () => {
		assert.match(conversionNote(converted), /^Anyone who can open tunnels to this device will be able to use this password, but not see it/);
		assert.match(conversionNote({ ...converted, required_group: 'IT' }), /^Members of IT who can open tunnels/);
		assert.doesNotMatch(conversionNote({ ...converted, has_password: false }), /this password/);
	});
});

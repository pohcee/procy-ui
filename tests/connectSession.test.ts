import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { connectPath, isConnectPath, mainSessionKind, offersSession, otherConnection, parsePort, sessionStorageKey, targetFromQuery } from '../utils/connectSession.ts';
import { signInPathFor } from '../utils/cliLogin.ts';
import { safeReturnTo } from '../utils/oidc.ts';
import { safeNext } from '../utils/signup.ts';
import { authReasonText, endMessage, sessionTitle } from '../utils/sessionMessages.ts';
import { minimumContrast, TERMINAL_COLORS, terminalTheme } from '../utils/terminalThemes.ts';

describe('the session page’s address', () => {
	it('holds the device and target and reads them back', () => {
		assert.equal(connectPath('a b/c'), '/connect/a%20b%2Fc?type=ssh');
		assert.equal(connectPath('d1', {}, 'rdp'), '/connect/d1?type=rdp');
		assert.equal(connectPath('d1', { credentialId: 4, host: '10.0.0.9', port: 2222 }), '/connect/d1?type=ssh&credential=4&host=10.0.0.9&port=2222');
		assert.deepEqual(targetFromQuery({ type: 'ssh', credential: '4', host: '10.0.0.9', port: '2222' }), { credentialId: 4, host: '10.0.0.9', port: 2222 });
		assert.deepEqual(targetFromQuery({ other: '1', port: '99999', credential: 'x', host: ['h', 'i'] }), { other: true, host: 'h' });
		assert.deepEqual(targetFromQuery({}), {});
		assert.equal(connectPath('d1', { keyId: 7, port: 2222 }), '/connect/d1?type=ssh&key=7&port=2222');
		assert.deepEqual(targetFromQuery({ key: '7', port: '2222' }), { keyId: 7, port: 2222 });
	});
	it('reads ports', () => {
		assert.equal(parsePort('22'), 22);
		assert.equal(parsePort(2222), 2222);
		assert.equal(parsePort('0'), undefined);
		assert.equal(parsePort('70000'), undefined);
		assert.equal(parsePort('22a'), undefined);
	});
	it('keeps each target’s session apart', () => {
		assert.notEqual(sessionStorageKey('d', {}), sessionStorageKey('d', { port: 2222 }));
		assert.notEqual(sessionStorageKey('d', { keyId: 2 }), sessionStorageKey('d', { credentialId: 2 }));
		assert.notEqual(sessionStorageKey('d', { keyId: 2 }), sessionStorageKey('d', {}));
		assert.equal(sessionStorageKey('d', { other: true }), sessionStorageKey('d', {}));
		assert.notEqual(sessionStorageKey('d', {}, 'rdp'), sessionStorageKey('d', {}));
	});
	it('is where a sign-in returns to', () => {
		assert.equal(isConnectPath('/connect/d1?type=ssh'), true);
		assert.equal(isConnectPath('/connect/'), false);
		assert.equal(isConnectPath('/connections/d1'), false);
		const path = connectPath('d1', { port: 2222 });
		const signIn = signInPathFor(path);
		const next = new URL(signIn, 'https://example.com').searchParams.get('next');
		assert.equal(safeNext(next), path);
		assert.equal(safeReturnTo(next), path);
	});
});

describe('mainSessionKind', () => {
	it('is a remote desktop on Windows, else a terminal', () => {
		assert.equal(mainSessionKind({ id: 'a', os_kernel: 'linux' }), 'ssh');
		assert.equal(mainSessionKind({ id: 'a', os_kernel: 'darwin' }), 'ssh');
		assert.equal(mainSessionKind({ id: 'a' }), 'ssh');
		assert.equal(mainSessionKind({ id: 'a', os_kernel: 'windows' }), 'rdp');
	});
	it('waits for the device: its page starts with an empty one', () => {
		assert.equal(mainSessionKind({}), null);
		assert.equal(mainSessionKind({ os_kernel: 'windows' }), null);
		assert.equal(mainSessionKind(null), null);
	});
});

describe('messages', () => {
	it('every error of the contract has a title and a next step or explanation', () => {
		for (const code of ['bad_request', 'device_offline', 'target_not_allowed', 'target_unreachable', 'server_updating', 'sign_in_failed', 'credential_not_found', 'credential_wrong_address', 'too_many_sessions', 'resume_failed', 'host_key_rejected', 'internal', 'unreachable', 'connection_lost', 'refused'] as const) {
			const m = endMessage({ kind: 'error', code, message: 'internal detail' }, 'web-01')!;
			assert.ok(m.title && m.text, code);
			assert.ok(m.retry || m.other, code);
		}
	});
	it('every end of the contract has one too', () => {
		for (const reason of ['exited', 'disconnected', 'idle', 'access_lost', 'device_offline', 'server_stopping', 'taken_over', 'expired', 'lost', 'cancelled', 'disconnected_away'] as const) {
			const m = endMessage({ kind: 'ended', reason, code: 0 }, 'web-01')!;
			assert.ok(m.title && m.retry, reason);
		}
		assert.equal(endMessage({ kind: 'ended', reason: 'exited', code: 130 }, 'x')!.text, 'Exit code 130.');
		assert.equal(endMessage({ kind: 'ready' }, 'x'), null);
	});
	it('uses the words of a newer server for an unknown code', () => {
		assert.equal(endMessage({ kind: 'error', code: 'quota' as 'internal', message: 'Your plan has no terminals.' }, 'x')!.text, 'Your plan has no terminals.');
	});
	it('explains why a sign-in is needed', () => {
		assert.match(authReasonText('none_saved', 'web-01'), /web-01/);
		assert.match(authReasonText('refused', 'web-01'), /wasn’t accepted/);
		assert.match(authReasonText('vault_locked', 'web-01'), /vault/);
	});
});

describe('what a device offers besides its main session', () => {
	it('is SSH on Windows, and a remote desktop elsewhere, only with a credential for it', () => {
		assert.equal(offersSession('rdp', 'rdp', false), true);
		assert.equal(offersSession('rdp', 'ssh', false), false);
		assert.equal(offersSession('rdp', 'ssh', true), true);
		assert.equal(offersSession('ssh', 'ssh', false), true);
		assert.equal(offersSession('ssh', 'rdp', false), false);
	});
	it('never starts another connection with SSH on Windows without a credential for it', () => {
		assert.equal(otherConnection('rdp', false, false), null);
		assert.equal(otherConnection('rdp', false, true), 'rdp');
		assert.equal(otherConnection('rdp', true, true), 'rdp');
		assert.equal(otherConnection('rdp', true, false), 'ssh');
		assert.equal(otherConnection('ssh', false, true), 'ssh');
		assert.equal(otherConnection(null, true, true), null);
	});
});

describe('sessionTitle', () => {
	it('always starts with the device', () => {
		assert.equal(sessionTitle('web-01', '', { kind: 'connecting' }), 'web-01 · Terminal');
		assert.equal(sessionTitle('web-01', 'vim notes', { kind: 'ready' }), 'web-01 · vim notes');
		assert.equal(sessionTitle('web-01', 'Your bank', { kind: 'ended', reason: 'exited', code: 0 }), 'web-01 · Disconnected');
	});
	it('drops marks that could hide or reorder it', () => {
		assert.equal(sessionTitle('web-01', '\u202Ekcab\x07\n', { kind: 'ready' }), 'web-01 · kcab');
		assert.ok(sessionTitle('web-01', 'x'.repeat(5000), { kind: 'ready' }).length < 100);
	});
});

describe('terminal colours', () => {
	it('match the app unless one is chosen', () => {
		assert.notEqual(terminalTheme('match', true).background, terminalTheme('match', false).background);
		assert.equal(terminalTheme('no-such', true), terminalTheme('match', true));
		for (const { id } of TERMINAL_COLORS) {
			if (id !== 'match') assert.equal(terminalTheme(id, true), terminalTheme(id, false), id);
		}
	});
	it('keep text readable on a light background', () => {
		assert.equal(minimumContrast(terminalTheme('light', true)), 4.5);
		assert.equal(minimumContrast(terminalTheme('dark', true)), 1);
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	cliLoginErrorMessage, closedMessage, needsTypedCode, typedCodeMatches, formatCodeInput, formatRequestTime, isCliLoginPath, isExpired, normalizeUserCode,
	parseCliLogin, signInPathFor,
} from '../utils/cliLogin.ts';
import { safeNext } from '../utils/signup.ts';
import { safeReturnTo } from '../utils/oidc.ts';

describe('normalizeUserCode', () => {
	it('accepts the code as shown, typed in lower case or without the dash', () => {
		assert.equal(normalizeUserCode('ABCD-EFGH'), 'ABCD-EFGH');
		assert.equal(normalizeUserCode('abcd-efgh'), 'ABCD-EFGH');
		assert.equal(normalizeUserCode('abcdefgh'), 'ABCD-EFGH');
		assert.equal(normalizeUserCode(' ABCD EFGH '), 'ABCD-EFGH');
		assert.equal(normalizeUserCode(['WXYZ-2345']), 'WXYZ-2345');
	});
	it('is null for anything else', () => {
		assert.equal(normalizeUserCode('ABCD-EFG'), null);
		assert.equal(normalizeUserCode('ABCD-EFGHJ'), null);
		assert.equal(normalizeUserCode(''), null);
		assert.equal(normalizeUserCode(undefined), null);
		assert.equal(normalizeUserCode(42), null);
	});
});

describe('formatCodeInput', () => {
	it('upper-cases, drops other characters and adds the dash after four', () => {
		assert.equal(formatCodeInput('ab'), 'AB');
		assert.equal(formatCodeInput('abcd'), 'ABCD');
		assert.equal(formatCodeInput('abcde'), 'ABCD-E');
		assert.equal(formatCodeInput('ab cd-ef gh ij'), 'ABCD-EFGH');
	});
});

describe('parseCliLogin', () => {
	const body = {
		user_code: 'ABCD-EFGH', client_name: 'procy-cli 1.2.3', ip: '192.0.2.7', user_agent: 'procy-cli/1.2.3 (linux)',
		created_at: '2026-12-12T10:00:00Z', expires_at: '2026-12-12T10:10:00Z', state: 'pending',
	};
	const parsed = {
		userCode: 'ABCD-EFGH', clientName: 'procy-cli 1.2.3', ip: '192.0.2.7', userAgent: 'procy-cli/1.2.3 (linux)',
		createdAt: '2026-12-12T10:00:00Z', expiresAt: '2026-12-12T10:10:00Z', state: 'pending', sameIp: false,
	};
	it('reads the request, bare or under data', () => {
		assert.deepEqual(parseCliLogin(body), parsed);
		assert.deepEqual(parseCliLogin({ data: body }), parsed);
	});
	it('keeps known states and treats others as pending', () => {
		assert.equal(parseCliLogin({ ...body, state: 'denied' })?.state, 'denied');
		assert.equal(parseCliLogin({ ...body, state: 'weird' })?.state, 'pending');
	});
	it('counts same_ip only when explicitly true', () => {
		assert.equal(parseCliLogin({ ...body, same_ip: true })?.sameIp, true);
		assert.equal(parseCliLogin({ ...body, same_ip: false })?.sameIp, false);
		assert.equal(parseCliLogin({ ...body, same_ip: 'true' })?.sameIp, false);
		assert.equal(parseCliLogin(body)?.sameIp, false);
	});
	it('is null without a code', () => {
		assert.equal(parseCliLogin({}), null);
		assert.equal(parseCliLogin(null), null);
		assert.equal(parseCliLogin('x'), null);
	});
});

describe('closedMessage / isExpired', () => {
	const now = Date.parse('2026-12-12T10:05:00Z');
	const pending = { state: 'pending' as const, expiresAt: '2026-12-12T10:10:00Z' };
	it('is null while pending and in time', () => {
		assert.equal(closedMessage(pending, now), null);
		assert.equal(isExpired(pending, now), false);
	});
	it('explains approved, denied and expired requests', () => {
		assert.match(closedMessage({ ...pending, state: 'approved' }, now)?.title ?? '', /approved/i);
		assert.match(closedMessage({ ...pending, state: 'denied' }, now)?.title ?? '', /denied/i);
		assert.match(closedMessage({ ...pending, state: 'expired' }, now)?.title ?? '', /expired/i);
		assert.match(closedMessage({ ...pending, expiresAt: '2026-12-12T10:00:00Z' }, now)?.title ?? '', /expired/i);
	});
});

describe('cliLoginErrorMessage', () => {
	it('names unknown, expired, used and rate-limited codes', () => {
		assert.match(cliLoginErrorMessage(404), /no sign-in request/i);
		assert.match(cliLoginErrorMessage(410), /expired/i);
		assert.match(cliLoginErrorMessage(409), /already answered/i);
		assert.match(cliLoginErrorMessage(429), /too many/i);
		assert.match(cliLoginErrorMessage(undefined), /reach the server/i);
	});
	it('uses the server message for other errors', () => {
		assert.equal(cliLoginErrorMessage(500, 'database is down'), 'database is down');
		assert.match(cliLoginErrorMessage(500), /went wrong/i);
	});
});

describe('signInPathFor', () => {
	it('brings the CLI sign-in page back with its code', () => {
		const path = signInPathFor('/cli-login?code=ABCD-EFGH');
		assert.equal(path, '/auth?next=%2Fcli-login%3Fcode%3DABCD-EFGH');
		const next = new URLSearchParams(path.split('?')[1]).get('next');
		assert.equal(next, '/cli-login?code=ABCD-EFGH');
		// The sign-in page and Google sign-in (return_to) both accept it as is.
		assert.equal(safeNext(next), '/cli-login?code=ABCD-EFGH');
		assert.equal(safeReturnTo(next), '/cli-login?code=ABCD-EFGH');
	});
	it('leaves other pages as before', () => {
		assert.equal(signInPathFor('/dashboard'), '/auth');
		assert.equal(signInPathFor('/cli-login-other'), '/auth');
	});
	it('recognizes the page in any form', () => {
		assert.equal(isCliLoginPath('/cli-login'), true);
		assert.equal(isCliLoginPath('/CLI-Login/?code=x'), true);
		assert.equal(isCliLoginPath('/cli-login#x'), true);
		assert.equal(isCliLoginPath('/auth'), false);
	});
});

describe('formatRequestTime', () => {
	it('formats a timestamp and keeps anything else', () => {
		assert.match(formatRequestTime('2026-12-12T10:00:00Z', 'en-GB'), /2026/);
		assert.equal(formatRequestTime('not a time'), 'not a time');
		assert.equal(formatRequestTime(''), '');
	});
});

describe('typed code confirmation (device-code phishing)', () => {
	it('is required unless the request came from the same IP address', () => {
		assert.equal(needsTypedCode({ sameIp: true }), false);
		assert.equal(needsTypedCode({ sameIp: false }), true);
		assert.equal(needsTypedCode(parseCliLogin({ user_code: 'ABCD-EFGH' })!), true);
	});
	it('matches the request code in any case, with or without the dash', () => {
		assert.equal(typedCodeMatches('ABCD-EFGH', 'ABCD-EFGH'), true);
		assert.equal(typedCodeMatches('abcdefgh', 'ABCD-EFGH'), true);
		assert.equal(typedCodeMatches(' abcd efgh ', 'ABCD-EFGH'), true);
	});
	it('rejects another, partial or empty code', () => {
		assert.equal(typedCodeMatches('ABCD-EFGJ', 'ABCD-EFGH'), false);
		assert.equal(typedCodeMatches('ABCD', 'ABCD-EFGH'), false);
		assert.equal(typedCodeMatches('', 'ABCD-EFGH'), false);
		assert.equal(typedCodeMatches('', ''), false);
	});
});

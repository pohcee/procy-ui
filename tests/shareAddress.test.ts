import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isDeviceHost, parseShareAddress, shareProblem, shareSource, shareTitle } from '../utils/shareAddress.ts';

const parse = (text: string) => {
	const result = parseShareAddress(text);
	assert.ok(!('problem' in result), `${text}: ${'problem' in result ? result.problem : ''}`);
	return result;
};

describe('parseShareAddress', () => {
	it('reads the ways people write a shared drive', () => {
		const nas = { host: 'nas', share: 'projects', path: '' };
		for (const text of ['\\\\nas\\projects', '//nas/projects', ' \\\\nas\\projects\\ ', 'smb://nas/projects', 'SMB://nas/projects/', 'nas\\projects', 'nas/projects', '\\\\nas/projects', '//nas:445/projects']) {
			assert.deepEqual(parse(text), nas, text);
		}
	});
	it('keeps the port, the path, spaces and IPv6', () => {
		assert.deepEqual(parse('//nas:1445/my files/a/b c'), { host: 'nas', port: 1445, share: 'my files', path: 'a/b c' });
		assert.deepEqual(parse('\\\\10.0.0.7\\C$\\Data'), { host: '10.0.0.7', share: 'C$', path: 'Data' });
		assert.deepEqual(parse('//[fe80::1]:1445/x'), { host: 'fe80::1', port: 1445, share: 'x', path: '' });
		assert.deepEqual(parse('smb://nas/my%20files'), { host: 'nas', share: 'my files', path: '' });
		assert.deepEqual(parse('//nas/50%20off'), { host: 'nas', share: '50%20off', path: '' });
	});
	it('knows the device itself', () => {
		for (const host of ['localhost', 'LOCALHOST', '127.0.0.1', '[::1]']) assert.equal(parse(`//${host}/data`).host, '', host);
		assert.equal(isDeviceHost(undefined), true);
		assert.equal(isDeviceHost('nas'), false);
	});
	it('explains what is wrong', () => {
		for (const text of ['', '  ', '/srv/data', 'C:\\Data', 'c:/data', 'nas:/export', '//me@nas/x', '//na s/x', '//nas:0/x', '//nas:70000/x', '//nas/a\nb', '///x', '//nas/../x', '//nas/x/../y', '//nas/a|b', '//nas/a:b', 'smb://nas/%zz', '//fe80::1/x']) {
			assert.ok('problem' in parseShareAddress(text), JSON.stringify(text));
		}
		for (const text of ['\\\\nas', '//nas/', 'nas']) {
			const result = parseShareAddress(text);
			assert.match('problem' in result ? result.problem : '', /name of the shared folder/, text);
		}
	});
});

describe('shareProblem', () => {
	it('accepts only the shared folder itself', () => {
		assert.equal(shareProblem('\\\\nas\\projects'), '');
		assert.match(shareProblem('\\\\nas\\projects\\2026'), /\\\\nas\\projects\./);
		assert.ok(shareProblem(''));
	});
});

describe('how a shared drive is written', () => {
	it('in Windows form to read, with slashes for commands', () => {
		assert.equal(shareTitle({ host: 'nas', share: 'projects' }), '\\\\nas\\projects');
		assert.equal(shareTitle({ host: 'nas', port: 1445, share: 'p', path: 'a/b' }), '\\\\nas:1445\\p\\a\\b');
		assert.equal(shareTitle({ host: '', port: 445, share: 'data' }), '\\\\localhost\\data');
		assert.equal(shareTitle({ host: 'fe80::1', share: 'x' }), '\\\\[fe80::1]\\x');
		assert.equal(shareSource({ host: 'nas', share: 'projects', path: 'a/b' }), '//nas/projects/a/b');
		assert.equal(shareSource({ host: '', port: 1445, share: 'data' }), '//localhost:1445/data');
	});
	it('and can be read again', () => {
		for (const share of [{ host: 'nas', port: 1445, share: 'my files', path: '' }, { host: '', share: 'C$', path: 'x/y' }, { host: 'fe80::1', share: 'x', path: '' }]) {
			assert.deepEqual(parse(shareTitle(share)), share);
			assert.deepEqual(parse(shareSource(share)), share);
		}
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filesErrorMessage, joinPath, nameProblem, parentPath, resolvePath, showName, sortEntries, type FileEntry } from '../utils/sessionFiles.ts';

describe('paths', () => {
	it('joins a folder and a name', () => {
		assert.equal(joinPath('/', 'etc'), '/etc');
		assert.equal(joinPath('/home/a', 'b c'), '/home/a/b c');
		assert.equal(joinPath('/C:/', 'x'), '/C:/x');
	});
	it('goes up, not above the top', () => {
		assert.equal(parentPath('/home/a'), '/home');
		assert.equal(parentPath('/home'), '/');
		assert.equal(parentPath('/C:/Users/'), '/C:/');
		assert.equal(parentPath('/C:/Users'), '/C:/');
		assert.equal(parentPath('/C:/'), '/');
		assert.equal(parentPath('/C:'), '/');
		assert.equal(parentPath('/'), null);
	});
	it('understands what is typed', () => {
		const at = (typed: string, current = '/var/log') => resolvePath(typed, current, '/home/a');
		assert.equal(at('/etc/ssh'), '/etc/ssh');
		assert.equal(at('/etc//ssh/'), '/etc/ssh');
		assert.equal(at('~'), '/home/a');
		assert.equal(at('~/x/../y'), '/home/a/y');
		assert.equal(at('nginx'), '/var/log/nginx');
		assert.equal(at('./nginx'), '/var/log/nginx');
		assert.equal(at('../lib'), '/var/lib');
		assert.equal(at('../../../..'), '/');
		assert.equal(at(''), '/home/a');
		assert.equal(at('/'), '/');
		assert.equal(at('~other'), '/var/log/~other');
		assert.equal(at(' with space '), '/var/log/ with space ');
		// A backslash is part of a name, except on a device with drives.
		assert.equal(at('C:\\x'), '/var/log/C:\\x');
		assert.equal(at('C:\\Users\\b', '/C:/Users/a'), '/C:/Users/b');
		assert.equal(at('d:/data', '/C:/Users/a'), '/d:/data');
		assert.equal(at('C:', '/C:/Users/a'), '/C:/');
		assert.equal(at('..\\b', '/C:/Users/a'), '/C:/Users/b');
	});
});

describe('names', () => {
	it('shows what could mislead or disappear as a mark', () => {
		assert.equal(showName('plain é 日本 👩‍👩‍👧.txt'), 'plain é 日本 👩‍👩‍👧.txt');
		assert.equal(showName('a\nb\u0007'), 'a\uFFFDb\uFFFD');
		assert.equal(showName('x\u202Efdp.exe'), 'x\uFFFDfdp.exe');
		assert.equal(showName('caf\uDCE9'), 'caf\uFFFD');
		assert.equal(showName('<img src=x>'), '<img src=x>');
	});
	it('refuses names that are none', () => {
		for (const bad of ['', '.', '..', 'a/b', 'a\0b']) assert.ok(nameProblem(bad), JSON.stringify(bad));
		for (const good of ['a', '.a', 'a b', '…', ' ']) assert.equal(nameProblem(good), '', good);
	});
	it('puts folders first, and counts like people do', () => {
		const e = (name: string, kind: FileEntry['kind'] = 'file'): FileEntry => ({ name, kind, size: 0 });
		const sorted = sortEntries([e('b10'), e('b9'), e('z', 'folder'), e('B1'), e('a', 'folder'), e('s', 'other')]);
		assert.deepEqual(sorted.map(x => x.name), ['a', 'z', 'B1', 'b9', 'b10', 's']);
	});
});

describe('filesErrorMessage', () => {
	it('shows the server’s words, and no address when there are none', () => {
		const answer = (status: number, errors?: object[]) => Object.assign(new Error('[POST] "/api/v1/x": 403'), { status, data: errors ? { errors } : '<html>' });
		assert.equal(filesErrorMessage(answer(404, [{ title: 'There is no such file or folder.' }])), 'There is no such file or folder.');
		assert.doesNotMatch(filesErrorMessage(answer(403)), /api/);
		assert.match(filesErrorMessage(answer(502)), /502/);
		assert.match(filesErrorMessage(new TypeError('Failed to fetch')), /can’t be reached/);
		assert.match(filesErrorMessage(answer(403, [{ code: 'ERR_CODE_BILLING_READ_ONLY', title: 'x' }])), /read-only/i);
	});
});

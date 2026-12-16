import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cmdWord, posixWord, powershellWord } from '../utils/shellQuote.ts';

const HARD = [
	'web-01:/var/www', 'win-dc1:C:\\Data', 'web-01://nas/projects', 'P:', 'C:\\',
	'win-dc1:C:\\Program Files (x86)\\A & B', 'my device:/srv/a b', 'it\'s:/x', 'a "quoted" name', '"', '""', 'a\\"b', 'a\\\\"b',
	'$HOME', '$(reboot)', '`reboot`', 'C$', '%PATH%', '100%', '%%', '50% off %TEMP%', 'C:\\%TEMP%', 'a&b', 'a|b', 'a;b', 'a^b', 'a<b>c',
	'!!', 'a!b', '-rf', '--help', '*', '?', '~', '~/x', '#x', 'a,b', '{a,b}', '@args', 'a b\\', '\\\\nas\\x', 'ünï cødé', '‘curly’ “quotes”', 'a  b', ' ',
];

describe('posixWord', () => {
	it('reaches the program unchanged, through a real shell', () => {
		const out = execFileSync('/bin/sh', ['-c', `printf '%s\\0' ${HARD.map(posixWord).join(' ')}`], { encoding: 'utf-8' });
		assert.deepEqual(out.split('\0').slice(0, -1), HARD);
	});
	it('leaves simple words as they are', () => {
		assert.equal(posixWord('web-01:/var/www'), 'web-01:/var/www');
		assert.equal(posixWord('web-01://nas/projects'), 'web-01://nas/projects');
		assert.equal(posixWord('win-dc1:C:\\Data'), '\'win-dc1:C:\\Data\'');
		assert.equal(posixWord('it\'s'), '\'it\'\\\'\'s\'');
	});
});

/** What cmd.exe makes of a typed line: variables, then carets and quotes. Throws where it would start something else. */
const cmd = (line: string, env: Record<string, string>): string => {
	const expanded = line.replace(/%([^%]+)%/g, (all, name: string) => env[name.toUpperCase()] ?? all);
	let out = '';
	let quoted = false;
	for (let i = 0; i < expanded.length; i++) {
		const c = expanded[i]!;
		if (c === '^' && !quoted) {
			out += expanded[++i] ?? '';
			continue;
		}
		if (c === '"') quoted = !quoted;
		else if (!quoted && '&|<>()'.includes(c)) throw new Error(`${c} outside of quotes: ${line}`);
		out += c;
	}
	return out;
};
/** How a Windows program splits its command line. */
const argv = (line: string): string[] => {
	const args: string[] = [];
	let current: string | null = null;
	let quoted = false;
	for (let i = 0; i < line.length;) {
		const slashes = /^\\*/.exec(line.slice(i))![0].length;
		i += slashes;
		if (line[i] === '"') {
			current = (current ?? '') + '\\'.repeat(Math.floor(slashes / 2));
			if (slashes % 2) current += '"';
			else if (quoted && line[i + 1] === '"') {
				current += '"';
				i++;
			}
			else quoted = !quoted;
			i++;
			continue;
		}
		if (slashes) current = (current ?? '') + '\\'.repeat(slashes);
		const c = line[i++];
		if (c === undefined) break;
		if (!quoted && (c === ' ' || c === '\t')) {
			if (current !== null) args.push(current);
			current = null;
		}
		else current = (current ?? '') + c;
	}
	if (current !== null) args.push(current);
	return args;
};

describe('cmdWord', () => {
	it('reaches the program unchanged', () => {
		const env = { PATH: 'C:\\bad', TEMP: 'C:\\tmp' };
		for (const word of HARD) assert.deepEqual(argv(cmd(`procy mount ${cmdWord(word)} P:`, env)), ['procy', 'mount', word, 'P:'], word);
	});
	it('leaves simple words as they are', () => {
		assert.equal(cmdWord('win-dc1:C:\\Data'), 'win-dc1:C:\\Data');
		assert.equal(cmdWord('my pc:C:\\My Files'), '"my pc:C:\\My Files"');
	});
});

describe('powershellWord', () => {
	it('is the same as for cmd where that works in both', () => {
		for (const word of ['win-dc1:C:\\Data', 'P:', 'my pc:C:\\My Files', 'a & b', 'it\'s', '-rf', 'a;b']) assert.equal(powershellWord(word), cmdWord(word), word);
	});
	it('uses single quotes where double quotes would change it', () => {
		assert.equal(powershellWord('pc:C$'), '\'pc:C$\'');
		assert.equal(powershellWord('it\'s 100%'), '\'it\'\'s 100%\'');
		assert.equal(powershellWord('a`b'), '\'a`b\'');
		assert.equal(powershellWord('‘a’ “b”'), '\'‘‘a’’ “b”\'');
	});
	it('gives up on what Windows PowerShell 5 can’t pass on', () => {
		assert.equal(powershellWord('a "b"'), null);
		assert.equal(powershellWord('a b\\'), null);
	});
});

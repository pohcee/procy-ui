import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	driveLetter, driveTitle, driveWhere, fileSize, folderName, mappedBy, mountCommands, needsWindowsAdmin, parseSource, savedShares, savedState,
	sinceText, sourceOfDisk, sourceTitle, systemOfBrowser, unsavedNote, type DriveSource, type MountOptions,
} from '../utils/drives.ts';
import type { Credential, Drive } from '../types.ts';

const folder = (path: string): DriveSource => ({ kind: 'folder', path });
const share = (over: object = {}): DriveSource => ({ kind: 'share', host: 'nas', share: 'projects', ...over });
const web = { id: 'c1', name: 'web-01' };
const commands = (over: Partial<MountOptions> = {}) => mountCommands({ device: web, source: folder('/var/www'), system: 'linux', ...over });
const only = (over: Partial<MountOptions> = {}) => {
	const list = commands(over);
	assert.equal(list.length, 1, JSON.stringify(list));
	return list[0]!.command;
};

describe('parseSource', () => {
	const source = (typed: string, windows = false) => parseSource(typed, windows);
	it('takes a folder of the device', () => {
		assert.deepEqual(source(' /var/www/ '), folder('/var/www'));
		assert.deepEqual(source('/'), folder('/'));
		assert.deepEqual(source('/srv/a b\\'), folder('/srv/a b\\'));
		assert.deepEqual(source('C:\\Data\\', true), folder('C:\\Data'));
		assert.deepEqual(source('c:/Data//x', true), folder('C:\\Data\\x'));
		assert.deepEqual(source('d:', true), folder('D:\\'));
		assert.deepEqual(source('D:\\', true), folder('D:\\'));
	});
	it('takes a shared drive, also inside of it', () => {
		assert.deepEqual(source('\\\\nas\\projects\\2026', true), { kind: 'share', host: 'nas', share: 'projects', path: '2026' });
		assert.deepEqual(source('//localhost/data'), { kind: 'share', host: '', share: 'data', path: '' });
	});
	it('explains the rest', () => {
		for (const typed of ['', 'www', './x', 'C:\\Data', '/a\nb', '//nas']) assert.ok('problem' in source(typed), JSON.stringify(typed));
		for (const typed of ['', '/var', 'Data', 'C:Data', 'C:\\a|b', 'C:\\a"b', 'C:\\a:b', 'C:\\a?']) assert.ok('problem' in source(typed, true), typed);
	});
	it('shows it as people know it', () => {
		assert.equal(sourceTitle(folder('C:\\Data')), 'C:\\Data');
		assert.equal(sourceTitle(share()), '\\\\nas\\projects');
	});
	it('makes a source of a disk', () => {
		assert.equal(sourceOfDisk('/etc/hostname', false), null);
		assert.deepEqual(sourceOfDisk('/', false), folder('/'));
		assert.deepEqual(sourceOfDisk('C:', true), folder('C:\\'));
		assert.deepEqual(sourceOfDisk('\\\\?\\Volume{1}', true), null);
	});
});

describe('mountCommands', () => {
	it('writes the usual commands', () => {
		assert.equal(only(), 'procy mount web-01:/var/www ~/www');
		assert.equal(only({ system: 'windows' }), 'procy mount web-01:/var/www P:');
		assert.equal(only({ source: share() }), 'procy mount web-01://nas/projects ~/projects');
		assert.equal(only({ source: share(), system: 'windows' }), 'procy mount web-01://nas/projects P:');
		assert.equal(only({ source: folder('C:\\Data'), system: 'windows', device: { id: 'c2', name: 'win-dc1' } }), 'procy mount win-dc1:C:\\Data P:');
		assert.equal(only({ source: folder('C:\\Data') }), 'procy mount \'web-01:C:\\Data\' ~/Data');
		assert.equal(only({ source: share({ host: '', share: 'data' }) }), 'procy mount web-01://localhost/data ~/data');
		assert.equal(only({ source: share({ host: 'fe80::1', port: 1445 }) }), 'procy mount \'web-01://[fe80::1]:1445/projects\' ~/projects');
	});
	it('adds read only and the account', () => {
		assert.equal(only({ readOnly: true }), 'procy mount web-01:/var/www ~/www --read-only');
		assert.equal(only({ source: share(), account: 'CORP\\svc' }), 'procy mount web-01://nas/projects ~/projects --as \'CORP\\svc\'');
		assert.equal(only({ source: share(), account: '-x', readOnly: true }), 'procy mount web-01://nas/projects ~/projects --as=-x --read-only');
	});
	it('quotes for a POSIX shell', () => {
		assert.equal(only({ device: { id: 'c', name: 'my pc' }, source: folder('/srv/it\'s $5 & 10%') }), 'procy mount \'my pc:/srv/it\'\\\'\'s $5 & 10%\' ~/it-s-5-10');
	});
	it('writes one command for both Windows shells where it can', () => {
		const pc = { id: 'c', name: 'my pc' };
		assert.deepEqual(commands({ device: pc, system: 'windows', source: folder('C:\\Program Files (x86)\\A & B') }), [
			{ shell: '', command: 'procy mount "my pc:C:\\Program Files (x86)\\A & B" P:' },
		]);
		assert.equal(only({ device: pc, system: 'windows', source: folder('C:\\') }), 'procy mount "my pc:C:/" P:');
		assert.equal(only({ device: pc, system: 'windows', source: folder('/odd name\\') }), 'procy mount "my pc:/odd name\\/" P:');
	});
	it('and two where they differ', () => {
		assert.deepEqual(commands({ system: 'windows', source: share({ share: '100% C$' }) }), [
			{ shell: 'PowerShell', command: 'procy mount \'web-01://nas/100% C$\' P:' },
			{ shell: 'Command Prompt', command: 'procy mount "web-01://nas/100"^%" C$" P:' },
		]);
		assert.deepEqual(commands({ system: 'windows', source: folder('/a "b"') }).map(c => c.shell), ['Command Prompt']);
	});
	it('keeps a device name with a dash from being an option', () => {
		const device = { id: 'c', name: '-rf' };
		assert.equal(only({ device, readOnly: true }), 'procy mount --read-only -- -rf:/var/www ~/www');
		assert.equal(only({ device, system: 'windows' }), 'procy mount -- "-rf:/var/www" P:');
	});
	it('names a device by its ID when the name is missing or has a colon', () => {
		assert.equal(only({ device: { id: 'c1' } }), 'procy mount c1:/var/www ~/www');
		assert.equal(only({ device: { id: 'c1', name: 'a:b' } }), 'procy mount c1:/var/www ~/www');
	});
	it('has none for a name with a line break', () => {
		assert.deepEqual(commands({ source: folder('/a\nreboot') }), []);
		assert.deepEqual(commands({ device: { id: 'c1', name: 'a\u001b[2J' } }), []);
	});
});

describe('where it goes on the computer', () => {
	it('names the folder after what is mapped', () => {
		assert.equal(folderName('web-01', folder('/')), 'web-01');
		assert.equal(folderName('web-01', folder('/srv/My files')), 'My-files');
		assert.equal(folderName('win-dc1', folder('C:\\')), 'win-dc1-c');
		assert.equal(folderName('win-dc1', share({ share: 'C$', path: 'a/b' })), 'b');
		assert.equal(folderName('win-dc1', share({ share: 'C$' })), 'C');
		assert.equal(folderName('web-01', folder('/home/x/.ssh')), 'ssh');
		assert.equal(folderName('web-01', folder('/データ')), 'データ');
		assert.equal(folderName('web-01', folder('/$$$')), 'web-01');
		assert.equal(folderName('///', folder('/')), 'drive');
	});
	it('keeps away from folders people have, and from those in use', () => {
		assert.equal(folderName('web-01', folder('/home/x/Documents')), 'web-01-Documents');
		assert.equal(folderName('web-01', folder('/var/www'), ['~/www']), 'web-01-www');
		assert.equal(folderName('web-01', folder('/var/www'), ['/home/jason/www/']), 'web-01-www');
	});
	it('picks a letter that isn’t mapped yet', () => {
		assert.equal(driveLetter([]), 'P:');
		assert.equal(driveLetter(['p:', 'Q:\\', '~/r']), 'R:');
		assert.equal(driveLetter([...'PQRSTUVWXYZ'].map(l => `${l}:`)), 'O:');
	});
	it('starts with the system of the browser', () => {
		assert.equal(systemOfBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'windows');
		assert.equal(systemOfBrowser('Mozilla/5.0 (X11; Linux x86_64)'), 'linux');
		assert.equal(systemOfBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), 'linux');
	});
});

describe('needsWindowsAdmin', () => {
	it('is about a Windows device’s own folders that aren’t shared', () => {
		assert.equal(needsWindowsAdmin(folder('C:\\Data'), true), true);
		assert.equal(needsWindowsAdmin(share({ host: '', share: 'C$' }), true), true);
		assert.equal(needsWindowsAdmin(share({ host: '', share: 'data' }), true), false);
		assert.equal(needsWindowsAdmin(share({ share: 'C$' }), true), false);
		assert.equal(needsWindowsAdmin(folder('/var'), false), false);
	});
});

const credential = (over: Partial<Credential> & Pick<Credential, 'settings'>): Credential => ({
	id: 1, client_id: 'c1', type: 'smb', username: 'svc', domain: '', label: '', secret_kind: 'password', has_passphrase: false,
	fingerprint: '', default: false, required_group: '', created_at: '', updated_at: '', created_by: '', updated_by: '', ...over,
});

describe('savedShares', () => {
	it('sorts the shared drives into the device and its network', () => {
		const list = [
			credential({ id: 1, settings: { host: 'nas', share: 'projects' } }),
			credential({ id: 2, settings: { host: 'nas', share: 'media', read_only: true } }),
			credential({ id: 3, settings: { share: 'data' } }),
			credential({ id: 4, settings: { host: 'localhost', share: 'docs' } }),
			credential({ id: 5, type: 'rdp', settings: {} }),
			credential({ id: 6, settings: { host: 'nas' } }),
		];
		const { device, network } = savedShares(list);
		assert.deepEqual(device.map(s => s.title), ['\\\\localhost\\data', '\\\\localhost\\docs']);
		assert.deepEqual(network.map(s => [s.title, s.source]), [
			['\\\\nas\\media', { kind: 'share', host: 'nas', share: 'media' }],
			['\\\\nas\\projects', { kind: 'share', host: 'nas', share: 'projects' }],
		]);
	});
	it('names the account in the command only if there are several for one address', () => {
		const { network } = savedShares([
			credential({ id: 1, username: 'a', settings: { host: 'nas', share: 'x' } }),
			credential({ id: 2, username: 'b', domain: 'CORP', settings: { host: 'NAS', share: 'y' } }),
			credential({ id: 3, username: 'c', settings: { host: 'other', share: 'x' } }),
			credential({ id: 4, username: 'c', settings: { host: 'other', port: 1445, share: 'x' } }),
		]);
		assert.deepEqual(network.map(s => s.account), ['a', 'CORP\\b', undefined, undefined]);
		const same = savedShares([credential({ settings: { host: 'nas', share: 'x' } }), credential({ id: 2, settings: { host: 'nas', share: 'y' } })]);
		assert.deepEqual(same.network.map(s => s.account), [undefined, undefined]);
	});
});

const drive = (over: Partial<Drive> = {}): Drive => ({
	id: 'd1', client_id: 'c1', kind: 'sftp', host: '', port: 22, share: '', path: '/var/www', account: 'ubuntu', user: 'jason', computer: 'jason-laptop',
	mounted_as: '~/www', read_only: false, encrypted: true, started_at: '2026-12-16T09:14:00', bytes_read: 3 * 1024 ** 2, bytes_written: 1024 ** 2, unsaved_files: 0, unsaved_bytes: 0, ...over,
});

describe('what is mapped', () => {
	it('says where it comes from', () => {
		assert.equal(driveTitle(drive()), '/var/www');
		assert.equal(driveTitle(drive({ path: '' })), 'Home folder');
		assert.equal(driveTitle(drive({ host: '10.0.0.9', port: 2222 })), '10.0.0.9:2222:/var/www');
		assert.equal(driveTitle(drive({ kind: 'smb', port: 445, share: 'C$', path: 'Data/x' })), 'C:\\Data\\x');
		assert.equal(driveTitle(drive({ kind: 'smb', port: 445, share: 'data', path: '' })), '\\\\localhost\\data');
		assert.equal(driveTitle(drive({ kind: 'smb', host: 'nas', port: 445, share: 'projects', path: 'a' })), '\\\\nas\\projects\\a');
	});
	it('says who has it, where and since when', () => {
		const now = new Date('2026-12-16T12:00:00');
		assert.equal(driveWhere(drive(), now, 'en-GB'), 'jason on jason-laptop, since 09:14, 4.19 MB');
		assert.equal(driveWhere(drive({ computer: '', bytes_read: 0, bytes_written: 0 }), now, 'en-GB'), 'jason, since 09:14, nothing transferred yet');
		assert.equal(sinceText('2026-12-14T09:14:00', now, 'en-GB'), '14 Dec, 09:14');
		assert.equal(sinceText('', now), '');
		assert.equal(mappedBy(drive()), 'mapped by jason as ~/www on jason-laptop');
		assert.equal(mappedBy(drive({ mounted_as: '', computer: '' })), 'mapped by jason');
	});
	it('says what isn’t saved', () => {
		assert.deepEqual(savedState(drive()), { saved: true, text: 'All saved' });
		assert.deepEqual(savedState(drive({ unsaved_files: 1 })), { saved: false, text: '1 file not saved yet' });
		assert.deepEqual(savedState(drive({ unsaved_files: 2 })), { saved: false, text: '2 files not saved yet' });
		assert.match(unsavedNote(drive({ unsaved_files: 2, unsaved_bytes: 1_000_000 })), /^2 files \(1 MB\) aren’t saved yet\. They stay on jason-laptop and are sent when/);
		assert.match(unsavedNote(drive({ computer: '' })), /^Everything is saved\. .* stays on that computer/);
	});
	it('writes sizes', () => {
		assert.equal(fileSize(0), '0 B');
		// Decimal, as storage limits: 1.5 GB is 1,500,000,000 bytes.
		assert.equal(fileSize(1.5e9), '1.5 GB');
		assert.equal(fileSize(1.5 * 1024 ** 3), '1.61 GB');
	});
});

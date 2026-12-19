import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const { PROCY_SERVICE_HINTS } = await import('../composables/useInstaller.ts');

describe('PROCY_SERVICE_HINTS', () => {
	it('has one line for Linux and one for Windows, in the order of the install commands', () => {
		assert.deepEqual(PROCY_SERVICE_HINTS.map(h => h.platform), ['linux', 'windows']);
	});

	it('shows the Linux commands without sudo: procy service asks for sudo itself, by its own path', () => {
		const linux = PROCY_SERVICE_HINTS.find(h => h.platform === 'linux');
		assert.deepEqual(linux?.commands, ['procy service status', 'procy service update']);
		assert.equal(linux?.note, '');
	});

	it('tells Windows devices to use a terminal opened as administrator, never SSH', () => {
		const windows = PROCY_SERVICE_HINTS.find(h => h.platform === 'windows');
		assert.deepEqual(windows?.commands, ['procy service status']);
		assert.equal(windows?.note, 'in a terminal opened as administrator.');
		assert.doesNotMatch(JSON.stringify(windows), /ssh/i);
	});

	it('is static: it needs nothing from the server, so the dialog renders the same with an old server', () => {
		// a plain array of strings, no function of the server status or the installer response
		for (const hint of PROCY_SERVICE_HINTS) {
			assert.equal(typeof hint.label, 'string');
			for (const command of hint.commands) {
				assert.equal(typeof command, 'string');
				assert.match(command, /^procy service (status|update)$/);
			}
		}
	});
});

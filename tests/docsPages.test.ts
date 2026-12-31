import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { docsPath } from '../utils/docs.ts';
import { DOCS_HOME, docsFor } from '../utils/docsPages.ts';

const at = (path: string, tab?: unknown) => docsFor({ path, query: { tab } }).slice(DOCS_HOME.length);

describe('the Docs link of the menu', () => {
	it('leads to the docs of the page that is open', () => {
		assert.equal(at('/schedules'), 'automation/schedules/');
		assert.equal(at('/tunnels'), 'remote-access/managing-tunnels/');
		assert.equal(at('/tunnels/web'), 'devices/direct-connections/#tunnels-from-web-pages');
		assert.equal(at('/operator/signups'), 'self-hosting/multi-tenancy/#self-service-signup');
	});

	it('knows a page in any case, and with a slash at the end', () => {
		assert.equal(at('/Tunnel-Activity/'), 'remote-access/tunnel-activity/');
		assert.equal(at('/Tunnels/Web/'), 'devices/direct-connections/#tunnels-from-web-pages');
	});

	it('covers the pages below a page', () => {
		assert.equal(at('/recordings/42'), 'remote-access/session-recording/');
		assert.equal(at('/user-groups/edit'), 'hosted/permissions-model/');
		assert.equal(at('/operator/organizations/7'), 'self-hosting/multi-tenancy/');
		assert.equal(at('/tunnels/abc'), 'remote-access/tunnels-between-devices/');
	});

	it('follows the section of a device’s page', () => {
		assert.equal(at('/dashboard'), 'devices/');
		assert.equal(at('/dashboard/x1'), 'devices/');
		assert.equal(at('/dashboard/x1', 'drives'), 'remote-access/drives/');
		assert.equal(at('/dashboard/x1/', ['monitoring']), 'devices/monitoring/');
		assert.equal(at('/dashboard/x1', 'scripts'), 'automation/command-execution/', 'a section’s old name');
		assert.equal(at('/dashboard/x1', 'constructor'), 'devices/');
		assert.equal(at('/schedules', 'drives'), 'automation/schedules/', 'only on a device’s page');
	});

	it('leads to the docs’ home page where nothing fits', () => {
		for (const path of ['/', '/audits', '/info', '/usage-tips', '/constructor']) assert.equal(docsFor({ path }), DOCS_HOME, path);
	});

	it('is in the reader’s language, with the anchor', () => {
		assert.equal(docsPath(docsFor({ path: '/usage' }), 'pt-BR'), 'https://procy.sh/docs/pt-br/hosted/billing-and-usage/#the-usage-page');
		assert.equal(docsPath(docsFor({ path: '/audits' }), 'de'), 'https://procy.sh/docs/de/');
	});

	// A new page needs a decision: add its docs to utils/docsPages.ts, or the page here when none fits.
	it('has thought of every page of the app', () => {
		const pages = readdirSync(new URL('../pages', import.meta.url), { recursive: true, encoding: 'utf8' })
			.filter(file => file.endsWith('.vue'))
			.map(file => `/${file.replace(/\.vue$/, '').replace(/(^|\/)index$/, '')}`.toLowerCase());
		const none = [...new Set(pages.filter(page => docsFor({ path: page }) === DOCS_HOME).map(page => page.replace(/(.)\/$/, '$1')))];
		assert.deepEqual(none.sort(), [
			'/', '/audits', '/auth', '/auth/confirm-email', '/auth/oidc', '/auth/signup/cancel-deletion', '/auth/signup/google',
			'/auth/signup/verify', '/connect/[id]', '/info', '/privacy', '/security', '/signup', '/signup/verify', '/terms',
		]);
	});
});

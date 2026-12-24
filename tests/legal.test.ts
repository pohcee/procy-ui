import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEGAL, LEGAL_PATHS, SUBPROCESSORS, formatLegalDate, hasPlaceholder } from '../utils/legal.ts';
import { isPublicPath } from '../utils/signup.ts';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf-8');

describe('legal pages', () => {
	it('are public, with or without a trailing slash, query or hash', () => {
		for (const p of LEGAL_PATHS) {
			for (const v of [p, `${p}/`, `${p}?x=1`, `${p}#cookies`, p.toUpperCase()]) assert.equal(isPublicPath(v), true, v);
		}
	});
	it('don’t open anything below them', () => {
		for (const p of ['/terms/x', '/privacy/settings', '/securityx']) assert.equal(isPublicPath(p), false, p);
	});
	it('are prerendered, so a reload of them works on the static build', () => {
		const config = read('nuxt.config.ts');
		for (const p of LEGAL_PATHS) assert.ok(config.includes(`'${p}'`), p);
	});
	it('have a page file each', () => {
		for (const p of LEGAL_PATHS) assert.ok(read(`pages${p}.vue`).includes('<LegalPage'), p);
	});
});

describe('legal facts', () => {
	it('leave no placeholder unfilled', () => {
		for (const [k, v] of Object.entries(LEGAL)) assert.equal(hasPlaceholder(v), false, k);
		for (const s of SUBPROCESSORS) assert.equal(hasPlaceholder(Object.values(s).join(' ')), false, s.name);
		for (const p of LEGAL_PATHS) assert.equal(hasPlaceholder(read(`pages${p}.vue`)), false, p);
	});
	it('spot a placeholder', () => {
		assert.equal(hasPlaceholder('Operated by [[OPERATOR_LEGAL_NAME]].'), true);
		assert.equal(hasPlaceholder('Operated by Enlyt LLC.'), false);
	});
	it('keep privacy requests and vulnerability reports apart', () => {
		assert.match(LEGAL.privacyContact, /^[^@\s]+@procy\.sh$/);
		assert.equal(LEGAL.securityContact, 'security@procy.sh');
	});
	it('name both sign-in providers of procy.sh', () => {
		const names = SUBPROCESSORS.map(s => s.name);
		assert.ok(names.includes('Google sign-in (Google LLC)'));
		assert.ok(names.includes('Microsoft sign-in (Microsoft Corporation)'));
		for (const p of ['/terms', '/privacy', '/security']) assert.match(read(`pages${p}.vue`), /Microsoft/, p);
	});
	it('say what a recording of a remote desktop holds, and what isn’t recorded', () => {
		const privacy = read('pages/privacy.vue').replace(/\s+/g, ' ');
		assert.match(privacy, /pictures of the screen, about once a second, and where the pointer was, never keys as typed, the clipboard or sound/);
		assert.match(privacy, /Connections through the procy program, tunnels and VNC aren’t recorded/);
		assert.match(privacy, /Recordings of terminals and remote desktops:<\/strong> 90 days/);
		assert.ok(SUBPROCESSORS.find(s => s.name.startsWith('Google Cloud'))!.purpose.includes('recordings of remote desktops'));
	});
	it('carry a valid last-updated date', () => {
		assert.match(LEGAL.lastUpdated, /^\d{4}-\d{2}-\d{2}$/);
		assert.equal(formatLegalDate(LEGAL.lastUpdated), '24 December 2026');
	});
});

describe('formatLegalDate', () => {
	it('keeps the day in every time zone and passes junk through', () => {
		assert.equal(formatLegalDate('2026-01-01'), '1 January 2026');
		assert.equal(formatLegalDate('soon'), 'soon');
	});
});

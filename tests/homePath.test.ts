import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HOME_PATHS, homeLanguage, homePath, isHomePath } from '../utils/homePath.ts';
import { isPublicPath } from '../utils/signup.ts';

describe('the home page addresses', () => {
	it('has one per language', () => {
		assert.deepEqual(HOME_PATHS, ['/', '/de', '/fr', '/es', '/pt-br', '/ja', '/it']);
		assert.equal(homePath('pt-BR'), '/pt-br');
	});
	it('knows the language of an address, however it is written', () => {
		assert.equal(homeLanguage('/'), 'en');
		assert.equal(homeLanguage('/de/'), 'de');
		assert.equal(homeLanguage('/PT-BR?x=1#pricing'), 'pt-BR');
		for (const p of ['/dashboard', '/de/x', '/nl', '/design', '/es-mx']) assert.equal(isHomePath(p), false, p);
	});
	it('is public in every language', () => {
		for (const p of HOME_PATHS) assert.ok(isPublicPath(p), p);
	});
	it('matches the page’s aliases and the prerendered routes', () => {
		const page = readFileSync(new URL('../pages/index.vue', import.meta.url), 'utf8');
		const config = readFileSync(new URL('../nuxt.config.ts', import.meta.url), 'utf8');
		const list = HOME_PATHS.slice(1).map(p => `'${p}'`).join(', ');
		assert.ok(page.includes(`alias: [${list}]`));
		assert.ok(config.includes(list));
	});
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { insertStatic, sitemap, staticPage } from '../scripts/static-page.ts';

const o = { code: 'de', path: '/de', host: 'procy.sh', cookie: 'orp2_token' } as const;
const local = 'http://127.0.0.1:1234';
const drawn = `<!DOCTYPE html><html lang="de" class="dark"><head><meta charset="utf-8"><title>Fernzugriff · Procy</title>`
	+ `<link rel="stylesheet" href="/x.css"><meta name="description" content="Text $&amp;"><link rel="canonical" href="${local}/de/">`
	+ `</head><body><div id="__nuxt" data-v-app=""><!--[--><div><h1>Jedes Gerät</h1></div><!--]--></div><div id="teleports"></div></body></html>`;
const built = '<!DOCTYPE html><html><head><title>Procy</title></head><body><div id="__nuxt"></div><div id="teleports"></div></body></html>';

describe('the static copy of the home pages', () => {
	it('has the page, its title and its tags with the public address', () => {
		const page = staticPage(drawn, local, 'https://procy.sh', 'de');
		assert.equal(page.body, '<div><h1>Jedes Gerät</h1></div>');
		const html = insertStatic(built, page, o);
		assert.ok(html.includes('<html lang="de">'));
		assert.ok(html.includes('<title>Fernzugriff · Procy</title><meta name="description" content="Text $&amp;"><link rel="canonical" href="https://procy.sh/de/">'));
		assert.ok(html.includes('<div id="__nuxt"><div id="procy-static"><div><h1>Jedes Gerät</h1></div></div></div><div id="teleports">'));
	});
	it('refuses anything but the page in its language', () => {
		assert.throws(() => staticPage(drawn, local, 'https://procy.sh', 'fr'), /drawn in de/);
		assert.throws(() => staticPage(drawn.replace('<h1>', '<p>'), local, 'https://procy.sh', 'de'), /isn't the home page/);
		assert.throws(() => insertStatic('<html><title>x</title></html>', staticPage(drawn, local, 'https://procy.sh', 'de'), o), /has no/);
	});
	it('lists every language in the sitemap', () => {
		const xml = sitemap('https://procy.sh');
		for (const p of ['/', '/de/', '/fr/', '/es/', '/pt-br/', '/ja/', '/it/', '/terms/']) assert.ok(xml.includes(`<loc>https://procy.sh${p}</loc>`), p);
	});
});

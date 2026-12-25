/**
 * Runs after `nuxt generate`: the app is drawn in the browser, so its static pages are empty shells. This opens the
 * home page of each language in Chrome and writes what it shows (texts, title, description, links between the
 * languages) into that language's index.html, and it writes sitemap.xml and robots.txt. Search engines and link previews
 * then see the page without running it. In the browser the app replaces the static copy when it starts.
 *
 * The static copy shows on procy.sh only, and only where the app shows the same page: not to signed-in people (they go
 * on to the app), not to people whose language is another one, and not at an address the server answers with
 * index.html as the fallback.
 *
 * Needs Chrome or Chromium (CHROME, or google-chrome/chromium in PATH). Without it the pages stay as they are; with
 * REQUIRE_PUBLIC_PAGES=1 (the release workflows) that is an error.
 */
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { promisify } from 'node:util';
import { AUTH_COOKIE } from '../utils/authToken.ts';
import { homeAddress, homePath } from '../utils/homePath.ts';
import { LANGUAGES } from '../utils/i18n.ts';
import { insertStatic, sitemap, staticPage } from './static-page.ts';

const SITE = 'https://procy.sh';
const ROOT = join(import.meta.dirname, '../.output/public');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

writeFileSync(join(ROOT, 'sitemap.xml'), sitemap(SITE));
writeFileSync(join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\nSitemap: ${SITE}/docs/sitemap.xml\n`);

const chrome = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']
	.find(c => c && spawnSync(c, ['--version']).status === 0);
if (!chrome) {
	console.error('public-pages: no Chrome found; the home pages stay empty for search engines');
	process.exit(process.env.REQUIRE_PUBLIC_PAGES ? 1 : 0);
}
console.log(`public-pages: ${execFileSync(chrome, ['--version']).toString().trim()}`);

// The built pages, and as much of the API as the home page of a server with signup asks for.
const server = createServer((req, res) => {
	const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
	if (path === '/api/v1/signup') {
		res.setHeader('content-type', 'application/json');
		return res.end(JSON.stringify({ data: { enabled: true, require_approval: false, trial_days: 0, languages: true } }));
	}
	let file = join(ROOT, normalize(path));
	if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
	if (path.startsWith('/api/') || !existsSync(file)) {
		res.statusCode = 404;
		return res.end('{}');
	}
	res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
	res.end(readFileSync(file));
});
await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('no port');
const origin = `http://127.0.0.1:${address.port}`;

const profile = mkdtempSync(join(tmpdir(), 'procy-pages-'));
try {
	const pages = [];
	for (const { code } of LANGUAGES) {
		const { stdout } = await promisify(execFile)(chrome, [
			'--headless=new', '--no-sandbox', '--disable-gpu', `--user-data-dir=${join(profile, code)}`, '--lang=en-US',
			'--window-size=1280,900', '--virtual-time-budget=15000', '--dump-dom', `${origin}${homeAddress(code)}`,
		], { maxBuffer: 50 * 1024 * 1024, timeout: 120_000 });
		pages.push({ code, page: staticPage(stdout, origin, SITE, code) });
	}
	// All read before any is written: a page must not be drawn from another's static copy.
	for (const { code, page } of pages) {
		const file = join(ROOT, homePath(code), 'index.html');
		writeFileSync(file, insertStatic(readFileSync(file, 'utf8'), page, { code, path: homePath(code), host: new URL(SITE).host, cookie: AUTH_COOKIE }));
		console.log(`public-pages: ${homeAddress(code)} "${page.title}", ${page.body.length} bytes`);
	}
}
finally {
	server.close();
	rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

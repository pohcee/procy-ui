/** The static copy of the public home pages for search engines (scripts/public-pages.ts). */
import { homeAddress } from '../utils/homePath.ts';
import { type LanguageCode, LANGUAGES } from '../utils/i18n.ts';

export interface StaticPage { title: string; head: string; body: string }

/** Takes the title, the head tags and the page itself from a drawn home page; throws when it isn't one. */
export const staticPage = (dom: string, origin: string, site: string, code: LanguageCode): StaticPage => {
	const lang = /<html[^>]*\blang="([^"]+)"/.exec(dom)?.[1];
	if (lang !== code) throw new Error(`${homeAddress(code)}: drawn in ${lang ?? 'no language'}`);
	const title = /<title>([^<]*)<\/title>/.exec(dom)?.[1] ?? '';
	const headHtml = dom.slice(0, dom.indexOf('</head>'));
	const tags = headHtml.match(/<(?:meta|link)\b[^>]*>/g) ?? [];
	const head = tags
		.filter(tag => /\b(?:name="(?:description|twitter:card)"|property="og:|rel="(?:canonical|alternate)")/.test(tag))
		.join('').replaceAll(origin, site);
	const start = dom.indexOf('<div id="__nuxt"');
	const end = dom.indexOf('<div id="teleports"');
	const inner = start < 0 || end < start ? '' : dom.slice(dom.indexOf('>', start) + 1, dom.lastIndexOf('</div>', end));
	const body = inner.replace(/<!--[\s\S]*?-->/g, '').replaceAll(origin, site)
		// The language menu's choice is a property, which the drawn HTML doesn't have.
		.replace(/ selected(="[^"]*")?(?=[ >])/g, '').replace(new RegExp(`(<option\\b[^>]*\\bvalue="${code}")`), '$1 selected=""');
	if (!title.includes('·') || !head.includes('rel="canonical"') || !head.includes('name="description"') || !body.includes('<h1'))
		throw new Error(`${homeAddress(code)}: this isn't the home page`);
	if (/<script\b/i.test(body)) throw new Error(`${homeAddress(code)}: a script in the static copy`);
	return { title, head, body };
};

/**
 * The script that decides, before anything is painted, whether the static copy shows. It takes the colors of the app too
 * (composables/useTheme.ts), and repeats what plugins/language.client.ts and middleware/auth.global.ts decide.
 */
export const staticScript = (o: { code: LanguageCode; path: string; host: string; cookie: string }): string => `(function(){
var d=document.documentElement,p=location.pathname.replace(/\\/+$/,'').toLowerCase()||'/',s=location.host===${JSON.stringify(o.host)}&&p===${JSON.stringify(o.path)}&&!/(^|;\\s*)${o.cookie}=[^;]/.test(document.cookie);
try{var c=localStorage.getItem('openrport-color-scheme')||'auto';if(c==='dark'||(c==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches))d.classList.add('dark');
if(p==='/'&&s){var l=localStorage.getItem('profile_language');l=l&&l!=='auto'?l:sessionStorage.getItem('procy_language')||navigator.language||'en';s=/^en\\b/i.test(l)}}catch(e){}
if(!s){d.setAttribute('data-app','');document.title='Procy';document.querySelectorAll('meta[name=description],meta[name="twitter:card"],meta[property^="og:"],link[rel=canonical],link[rel=alternate]').forEach(function(e){e.remove()})}})()`;

/** Puts the static copy into a page of the static build. */
export const insertStatic = (html: string, page: StaticPage, o: { code: LanguageCode; path: string; host: string; cookie: string }): string => {
	const parts: [string | RegExp, string][] = [
		[/<html\b[^>]*>/, `<html lang="${o.code}">`],
		[/<title>[^<]*<\/title>/, `<title>${page.title}</title>${page.head}<script>${staticScript(o)}</script><style>html[data-app] #procy-static{display:none}</style>`],
		['<div id="__nuxt"></div>', `<div id="__nuxt"><div id="procy-static">${page.body}</div></div>`],
	];
	return parts.reduce((out, [what, to]) => {
		const next = out.replace(what, () => to);
		if (next === out) throw new Error(`the built page has no ${what}`);
		return next;
	}, html);
};

/** The public pages: the home page in each language, and the English legal pages. */
export const sitemap = (site: string): string => {
	const alternates = [...LANGUAGES.map(l => [l.code, homeAddress(l.code)]), ['x-default', homeAddress('en')]]
		.map(([lang, path]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${site}${path}"/>`).join('');
	const urls = [
		...LANGUAGES.map(l => `<url><loc>${site}${homeAddress(l.code)}</loc>${alternates}</url>`),
		...['/terms/', '/privacy/', '/security/'].map(p => `<url><loc>${site}${p}</loc></url>`),
	];
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
};

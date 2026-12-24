/**
 * Compares the texts in the sources with the catalogs (locales/<code>/*.json).
 *
 *   yarn i18n                          fails on missing, unused, conflicting or broken entries and wrong t() calls
 *   yarn i18n --partial                the same, but unused entries are fine
 *   yarn i18n --missing <code> [path…] the texts (of these sources) without a translation, as JSON
 *   yarn i18n --untranslated [path…]   text in the sources that isn't wrapped; --strict fails on it
 *
 * A literal that isn't meant for people: `// i18n-ignore` on its line or the one above.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { compileTemplate, parse } from 'vue/compiler-sfc';
import { type Catalog, LANGUAGES } from '../utils/i18n.ts';

/** Not translated: tests, the components of the UI kit, the operator console, the legal pages. */
const EXCLUDED = /^(tests|scripts|components\/ui|components\/operator|components\/operate|components\/legal|pages\/operator)\/|^(pages\/(terms|privacy|security)\.vue|components\/users\/(AddOperatorDialog|OperatorInvitations)\.vue|utils\/(legal|operatorConsole|i18n)\.ts|nuxt\.config\.ts|.*\.d\.ts|types\.ts)$/;
/** The same in every language. */
const NAMES = new Set(['Procy', 'GitHub', 'SSH', 'RDP', 'VNC', 'SFTP', 'HTTP', 'HTTPS', 'TCP', 'UDP', 'IPv4', 'IPv6', 'Google', 'Microsoft', 'Windows', 'Linux', 'macOS', 'PowerShell', 'Bash', 'JSON', 'YAML', 'CSV', 'API', 'CPU', 'URL', 'ID', 'IP', 'Stripe', 'Taco', 'cmd', 'sudo']);
const ATTRIBUTES = new Set(['title', 'label', 'placeholder', 'aria-label', 'alt', 'description', 'text', 'hint', 'subtitle', 'help', 'confirm-label', 'confirm-text', 'empty', 'message']);

interface Place { file: string; line: number }
const problems: string[] = [];
const used = new Map<string, Place>();
const loose: (Place & { text: string })[] = [];

const readable = (s: string) => /\p{L}{2,}/u.test(s) && !NAMES.has(s.trim());
const say = (p: Place, text: string) => problems.push(`${p.file}:${p.line} ${text}`);

const literals = (node: ts.Expression | undefined): string[] | null => {
	if (!node) return null;
	if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
	if (ts.isParenthesizedExpression(node)) return literals(node.expression);
	if (ts.isConditionalExpression(node)) {
		const a = literals(node.whenTrue);
		const b = literals(node.whenFalse);
		return a && b ? [...a, ...b] : null;
	}
	return null;
};

/** Reads the calls of t, tn and tc in code; `line` places a line of it in the file. */
const scan = (code: string, file: string, line: (n: number) => number, template: boolean) => {
	const src = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const lines = code.split('\n');
	const visit = (node: ts.Node, inFunction: boolean, inCall: boolean) => {
		const row = src.getLineAndCharacterOfPosition(node.getStart(src)).line;
		const place = { file, line: line(row) };
		let mine = false;
		if (ts.isCallExpression(node)) {
			let callee: ts.Expression = node.expression;
			// The template's code calls _ctx.t(…).
			if (template && ts.isPropertyAccessExpression(callee) && callee.expression.getText(src) === '_ctx') callee = callee.name;
			const name = ts.isIdentifier(callee) ? callee.text : '';
			if (name === 't' || name === 'tn' || name === 'tc') {
				mine = true;
				const first = literals(node.arguments[0]);
				const second = name === 't' ? [''] : literals(node.arguments[1]);
				if (!first || !second) say(place, `${name}() needs literal texts`);
				else {
					for (const a of first) {
						for (const b of second) used.set(name === 't' ? a : name === 'tn' ? `${a}||${b}` : `${b}@@${a}`, place);
					}
				}
				if (!inFunction && !template) say(place, `${name}() outside a function: use computed, a getter or a function`);
			}
			if (/^(_?resolveComponent|console\.\w+|\w*Error|require|defineStore|defineAsyncComponent|matchMedia)$/.test(callee.getText(src))) mine = true;
		}
		if (ts.isImportDeclaration(node) || ts.isTypeNode(node) || (ts.isNewExpression(node) && /Error$/.test(node.expression.getText(src)))) mine = true;
		if (!inCall && !mine && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node))) {
			const text = ts.isTemplateExpression(node) ? node.getText(src).slice(1, -1) : node.text;
			const plain = text.replace(/\$\{[^}]*\}/g, '');
			const sentence = /^\p{Lu}\p{Ll}/u.test(plain.trim()) || /\p{Ll}{2,} \p{Ll}{2,} \p{Ll}{2,}/u.test(plain);
			const styles = /(^|\s)(flex|grid|h-\S+|w-\S+|text-\S+|rounded\S*|border\S*|hover:\S+|px-\S+|inline\S*|absolute|relative)(\s|$)/.test(plain);
			const compared = ts.isBinaryExpression(node.parent) && /^[!=]==?$/.test(node.parent.operatorToken.getText(src));
			const named = ts.isPropertyAssignment(node.parent) && node.parent.name === node;
			const ignored = [lines[row], lines[row - 1]].some(l => l?.includes('i18n-ignore'));
			if (sentence && !styles && !compared && !named && !ignored && readable(plain)) loose.push({ ...place, text });
		}
		ts.forEachChild(node, c => visit(c, inFunction || ts.isFunctionLike(node), inCall || mine));
	};
	visit(src, false, false);
};

interface Node { type: number; tag?: string; content?: string; props?: { type: number; name: string; value?: { content: string }; loc: { start: { line: number } } }[]; children?: Node[]; loc: { start: { line: number } } }
const scanText = (node: Node, file: string) => {
	if (node.tag === 'code' || node.tag === 'pre' || node.tag === 'kbd') return;
	if (node.type === 2 && readable(node.content ?? '')) loose.push({ file, line: node.loc.start.line, text: (node.content ?? '').trim().replace(/\s+/g, ' ') });
	for (const p of node.props ?? []) {
		if (p.type === 6 && ATTRIBUTES.has(p.name) && readable(p.value?.content ?? '')) loose.push({ file, line: p.loc.start.line, text: `${p.name}="${p.value!.content}"` });
	}
	for (const c of node.children ?? []) scanText(c, file);
};

const args = process.argv.slice(2);
const mode = args[0]?.startsWith('--') ? args[0].slice(2) : '';
const paths = args.filter(a => !a.startsWith('--')).slice(mode === 'missing' ? 1 : 0).map(p => p.replace(/^\.\//, ''));
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).split('\n').filter(Boolean);
const files = [...new Set([...git('ls-files', '*.vue', '*.ts'), ...git('ls-files', '-o', '--exclude-standard', '*.vue', '*.ts')])]
	.filter(f => existsSync(f) && !EXCLUDED.test(f))
	.filter(f => !mode || mode === 'partial' || !paths.length || paths.some(p => f === p || f.startsWith(`${p.replace(/\/$/, '')}/`)));

for (const file of files) {
	const text = readFileSync(file, 'utf8');
	if (!file.endsWith('.vue')) {
		scan(text, file, n => n + 1, false);
		continue;
	}
	const { descriptor } = parse(text, { filename: file });
	for (const s of [descriptor.script, descriptor.scriptSetup]) {
		if (s) scan(s.content, file, n => n + s.loc.start.line, false);
	}
	if (descriptor.template) {
		const out = compileTemplate({ source: descriptor.template.content, filename: file, id: file, compilerOptions: { expressionPlugins: ['typescript'], hoistStatic: false } });
		if (out.errors.length) problems.push(`${file} ${String(out.errors[0])}`);
		const before = loose.length;
		scan(out.code, file, () => descriptor.template!.loc.start.line, true);
		// The compiled code repeats the static texts, which scanText places better: keep only what expressions say.
		const own = loose.splice(before).filter(l => !text.includes(`>${l.text}<`));
		scanText(descriptor.template.ast as unknown as Node, file);
		const placed = new Set(loose.slice(before).map(l => l.text.replace(/^[\w-]+="|"$/g, '')));
		for (const l of own) {
			const flat = l.text.trim().replace(/\s+/g, ' ');
			if (![...placed].some(p => p.includes(flat) || flat.includes(p))) loose.push(l);
		}
	}
}

const placeholders = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join(' ');
const codes = LANGUAGES.map(l => l.code).filter(c => c !== 'en');
const catalogOf = (code: string) => {
	const all: Catalog = {};
	const dir = `locales/${code}`;
	for (const name of existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).sort() : []) {
		for (const [key, value] of Object.entries(JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) as Catalog)) {
			if (key in all && JSON.stringify(all[key]) !== JSON.stringify(value)) problems.push(`${dir}/${name} translates ${JSON.stringify(key)} differently than another file`);
			all[key] = value;
		}
	}
	return all;
};

if (mode === 'missing') {
	const code = args.filter(a => !a.startsWith('--'))[0]!;
	const have = catalogOf(code);
	console.log(JSON.stringify([...used.keys()].filter(k => !(k in have)), null, '\t'));
}
else if (mode === 'untranslated') {
	for (const l of loose) console.log(`${l.file}:${l.line} ${l.text.trim().replace(/\s+/g, ' ')}`);
	console.log(`${loose.length} texts`);
	if (args.includes('--strict') && loose.length) process.exitCode = 1;
}
else {
	for (const code of codes) {
		const catalog = catalogOf(code);
		const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories.filter(c => c === 'one' || c === 'other');
		let missing = 0;
		for (const [key, place] of used) {
			const value = catalog[key];
			if (value === undefined) {
				if (++missing <= 10) say(place, `${code}: no translation of ${JSON.stringify(key)}`);
				continue;
			}
			const plural = key.includes('||');
			if (plural !== (typeof value === 'object')) {
				say(place, `${code}: ${JSON.stringify(key)} needs ${plural ? 'plural forms' : 'one text'}`);
				continue;
			}
			const [one, other] = plural ? key.split('||') as [string, string] : ['', key.replace(/@@[^@]*$/, '')];
			const forms = typeof value === 'object' ? value : { other: value };
			for (const c of plural ? categories : ['other' as const]) {
				const form = forms[c];
				if (!form?.trim()) say(place, `${code}: ${JSON.stringify(key)} has no "${c}" form`);
				else if (![other, ...(c === 'one' ? [one] : [])].some(e => placeholders(e) === placeholders(form))) say(place, `${code}: ${JSON.stringify(key)} has other placeholders: ${form}`);
			}
		}
		if (missing > 10) problems.push(`${code}: ${missing} texts without a translation in all`);
		for (const key of Object.keys(catalog)) if (!used.has(key) && !args.includes('--partial')) problems.push(`${code}: not used any more: ${JSON.stringify(key)}`);
	}
	for (const p of problems) console.error(p);
	console.log(`${used.size} texts, ${codes.length} languages, ${problems.length} problems`);
	if (problems.length) process.exitCode = 1;
}

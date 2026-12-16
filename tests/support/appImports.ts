import { existsSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);

/** Lets a test import the app's own modules: `~/` is the root of the repository, extensions are left out, enums work. */
registerHooks({
	resolve(specifier, context, next) {
		if (!specifier.startsWith('~/')) return next(specifier, context);
		const path = specifier.slice(2);
		const file = [`${path}.ts`, `${path}/index.ts`].map(p => new URL(p, root)).find(u => existsSync(u));
		return next(file?.href ?? specifier, context);
	},
	load(url, context, next) {
		if (!url.startsWith(`${root.href}repository/`)) return next(url, context);
		return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf-8'), { mode: 'transform' }) };
	},
});

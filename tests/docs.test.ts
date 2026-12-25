import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { docsPath } from '../utils/docs.ts';

describe('docs links', () => {
	it('lead to the docs in the reader’s language', () => {
		assert.equal(docsPath('/docs/hosted/users/#passwords', 'en'), '/docs/hosted/users/#passwords');
		assert.equal(docsPath('/docs/hosted/users/#passwords', 'de'), '/docs/de/hosted/users/#passwords');
		assert.equal(docsPath('https://procy.sh/docs/', 'pt-BR'), 'https://procy.sh/docs/pt-br/');
		assert.equal(docsPath('https://github.com/pohcee/procy-server', 'ja'), 'https://github.com/pohcee/procy-server');
	});
});

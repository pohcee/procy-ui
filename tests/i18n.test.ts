import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computed } from 'vue';
import { intlLocale, language, LANGUAGES, parseLanguage, pickLanguage, richParts, setLanguage, t, tc, tn } from '../utils/i18n.ts';

afterEach(() => setLanguage('en'));

describe('t', () => {
	it('is the English text without a translation', () => {
		assert.equal(t('Sign in'), 'Sign in');
		setLanguage('de', {});
		assert.equal(t('Sign in'), 'Sign in');
	});
	it('translates and fills in values', () => {
		setLanguage('de', { '{name} is offline': '{name} ist offline' });
		assert.equal(t('{name} is offline', { name: 'web-1' }), 'web-1 ist offline');
	});
	it('keeps values exactly as they are', () => {
		for (const name of ['{name}', '{other}', '$&', '$1', 'a@@b', 'x||y', '<b>']) {
			assert.equal(t('{name} and {other}', { name, other: 'z' }), `${name} and z`);
		}
	});
	it('leaves a placeholder without a value, also names of Object.prototype', () => {
		assert.equal(t('Open {link} or {toString}', { x: 1 }), 'Open {link} or {toString}');
		setLanguage('de', {});
		assert.equal(t('constructor'), 'constructor');
	});
	it('formats numbers, and shows 0', () => {
		assert.equal(t('{n} files', { n: 0 }), '0 files');
		setLanguage('de', { '{n} files': '{n} Dateien' });
		assert.equal(t('{n} files', { n: 12345 }), '12.345 Dateien');
	});
	it('follows a change of language', () => {
		const c = computed(() => t('Save'));
		assert.equal(c.value, 'Save');
		setLanguage('de', { Save: 'Speichern' });
		assert.equal(c.value, 'Speichern');
	});
});

describe('tc', () => {
	it('tells the same English text apart', () => {
		setLanguage('de', { 'Open': 'Öffnen', 'Open@@state': 'Offen' });
		assert.equal(t('Open'), 'Öffnen');
		assert.equal(tc('state', 'Open'), 'Offen');
		assert.equal(tc('other', 'Open'), 'Open');
	});
});

describe('tn', () => {
	it('is right in English', () => {
		assert.deepEqual([0, 1, 2].map(n => tn('{n} device', '{n} devices', n)), ['0 devices', '1 device', '2 devices']);
	});
	it('uses the plural rules of the language', () => {
		setLanguage('fr', { '{n} device||{n} devices': { one: '{n} appareil', other: '{n} appareils' } });
		assert.deepEqual([0, 1, 2].map(n => tn('{n} device', '{n} devices', n)), ['0 appareil', '1 appareil', '2 appareils']);
		setLanguage('ja', { '{n} device||{n} devices': { other: '{n} 台のデバイス' } });
		assert.equal(tn('{n} device', '{n} devices', 1), '1 台のデバイス');
	});
	it('uses the general form for a category without one (a million in French and Spanish)', () => {
		setLanguage('es', { '{n} device||{n} devices': { one: '{n} dispositivo', other: '{n} dispositivos' } });
		assert.match(tn('{n} device', '{n} devices', 1_000_000), /dispositivos$/);
	});
});

describe('richParts', () => {
	it('splits a text at its slots', () => {
		assert.deepEqual(richParts('Write to {mail} or read the {docs}.'), [
			{ text: 'Write to ' }, { slot: 'mail' }, { text: ' or read the ' }, { slot: 'docs' }, { text: '.' },
		]);
		assert.deepEqual(richParts('Plain'), [{ text: 'Plain' }]);
	});
});

describe('the language', () => {
	it('is picked from the browser’s languages, by region or alone', () => {
		assert.equal(pickLanguage('de-AT', 'en'), 'de');
		assert.equal(pickLanguage('nl', 'fr-CA'), 'fr');
		assert.equal(pickLanguage('en-GB', 'de'), 'en');
		assert.equal(pickLanguage('pt-PT'), 'pt-BR');
		assert.equal(pickLanguage('PT_br'), 'pt-BR');
		assert.equal(pickLanguage('xx', null, undefined, ''), 'en');
	});
	it('is only one we have', () => {
		assert.equal(parseLanguage('pt-br'), 'pt-BR');
		for (const raw of ['nl', '', null, 3, {}, 'toString', 'deutsch']) assert.equal(parseLanguage(raw), null);
	});
	it('gives Intl the browser’s region of the language', () => {
		assert.equal(intlLocale('en-US'), 'en-US');
		assert.equal(intlLocale(), undefined);
		setLanguage('ja', {});
		assert.equal(intlLocale('en-US'), 'ja');
		assert.equal(language(), 'ja');
	});
	it('lists English first and marks the others as beta', () => {
		assert.deepEqual(LANGUAGES.map(l => l.code), ['en', 'de', 'fr', 'es', 'pt-BR', 'ja', 'it']);
		assert.deepEqual(LANGUAGES.filter(l => !l.beta).map(l => l.code), ['en']);
	});
});

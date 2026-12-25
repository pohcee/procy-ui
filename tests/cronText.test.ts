import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { describeCron } from '../utils/cronText.ts';
import { setLanguage } from '../utils/i18n.ts';

afterEach(() => setLanguage('en'));

describe('describeCron', () => {
	it('says a five-field expression in words', () => {
		assert.match(describeCron('0 8 * * 3')!, /08:00|8:00 AM/);
		assert.match(describeCron('0 8 * * 3')!, /Wednesday/);
		assert.equal(describeCron('*/15 * * * *'), 'Every 15 minutes');
		assert.equal(describeCron('  */15   * * * * '), 'Every 15 minutes');
	});
	it('takes the descriptors the server takes', () => {
		assert.equal(describeCron('@hourly'), 'Every hour');
		assert.match(describeCron('@weekly')!, /Sunday/);
		assert.equal(describeCron('@every 1h30m'), 'Every 1h30m');
	});
	it('is null for what the server refuses', () => {
		for (const bad of ['', '0 8 * *', '0 0 8 * * 3', '61 * * * *', '@every', '@sometimes', 'hello world']) {
			assert.equal(describeCron(bad), null, bad);
		}
	});
	it('follows the language', () => {
		setLanguage('de', { 'Every {interval}': 'Alle {interval}' });
		assert.equal(describeCron('*/15 * * * *'), 'Alle 15 Minuten');
		assert.match(describeCron('0 8 * * 3')!, /Mittwoch/);
		assert.equal(describeCron('@every 5m'), 'Alle 5m');
		setLanguage('pt-BR');
		assert.match(describeCron('0 8 * * 3')!, /quarta-feira/);
	});
});

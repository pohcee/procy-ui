import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cronZone, describeCron, withZone } from '../utils/cronText.ts';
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

describe('describeCron: time zones', () => {
	it('names the zone of a schedule at a time of day, or the server’s', () => {
		assert.equal(describeCron('CRON_TZ=America/Chicago 30 4 * * 2,4,6'), 'At 04:30 AM, only on Tuesday, Thursday, and Saturday, America/Chicago time');
		assert.equal(describeCron('TZ=Europe/Berlin 0 2 * * *'), 'At 02:00 AM, Europe/Berlin time');
		assert.equal(describeCron('0 3 * * 0'), 'At 03:00 AM, only on Sunday, server time');
		assert.equal(describeCron('CRON_TZ=America/Chicago 30 4 * * 2', { zone: false }), 'At 04:30 AM, only on Tuesday');
	});
	it('leaves it out where the zone changes nothing', () => {
		assert.equal(describeCron('*/15 * * * *'), 'Every 15 minutes');
		assert.equal(describeCron('CRON_TZ=Asia/Tokyo @every 1h'), 'Every 1h');
		assert.equal(describeCron('@hourly'), 'Every hour');
	});
	it('is null for a zone nobody knows', () => {
		assert.equal(describeCron('CRON_TZ=Nowhere/Special 0 3 * * *'), null);
	});
	it('splits and joins the prefix', () => {
		assert.deepEqual(cronZone('  CRON_TZ=America/Chicago   30 4 * * 2 '), { zone: 'America/Chicago', expr: '30 4 * * 2' });
		assert.deepEqual(cronZone('TZ=UTC @daily'), { zone: 'UTC', expr: '@daily' });
		assert.deepEqual(cronZone('0 3 * * 0'), { zone: null, expr: '0 3 * * 0' });
		assert.equal(withZone('0 3 * * 0', null), '0 3 * * 0');
		assert.equal(withZone('0 3 * * 0', 'UTC'), 'CRON_TZ=UTC 0 3 * * 0');
	});
});

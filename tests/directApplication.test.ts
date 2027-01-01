import './support/appImports.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { outlookDetails, parseDirectStatus, parseOrgDirect, stateLabel } from '../utils/direct.ts';
import { applicationChanges, parseApplicationRequest, returnLink } from '../utils/directApplication.ts';
import { comparisonText, speedOf, type SpeedOfWay } from '../utils/directTest.ts';
import { signInPathFor } from '../utils/cliLogin.ts';

const key = Buffer.alloc(32, 7).toString('base64url');
const ask = (over: Record<string, unknown> = {}) => parseApplicationRequest(Buffer.from(JSON.stringify({
	v: 1, id: 'my-app', name: 'Töne & Bilder', keys: [{ id: 'k1', key }], origins: ['https://app.example.com'], targets: ['127.0.0.1:8090'],
	path: 'direct', return_url: 'https://app.example.com/done?state=a%26b', ...over,
})).toString('base64url'));

describe('the request of an application', () => {
	it('reads the whole link', () => {
		const r = ask()!;
		assert.equal(r.name, 'Töne & Bilder');
		assert.deepEqual(r.keys, [{ id: 'k1', key }]);
		assert.equal(ask({ path: undefined })!.path, 'direct');
	});
	it('takes nothing of a wrong one', () => {
		const wrong: Record<string, unknown>[] = [
			{ v: 2 }, { id: 'My App' }, { name: '' }, { name: 'a\nb' }, { keys: [] }, { keys: [{ id: 'k', key: 'short' }] }, { origins: [] }, { origins: ['https://app.example.com/page'] },
			{ origins: ['https://*.example.com'] }, { targets: [] }, { targets: ['10.0.0.1:22'] }, { path: 'relay' }, { return_url: 'https://evil.example/' },
			{ return_url: 'javascript:alert(1)' }, { return_url: 'https://app.example.com@evil.example/' },
		];
		for (const over of wrong) assert.equal(ask(over), null, JSON.stringify(over));
		for (const raw of ['', 'x', undefined, ['a'], 'a'.repeat(20_000)]) assert.equal(parseApplicationRequest(raw), null);
	});
	it('goes back with the answer', () => {
		assert.equal(returnLink(ask()!, 'org-1'), 'https://app.example.com/done?state=a%26b&status=approved&organization=org-1&application=my-app');
		assert.equal(returnLink(ask()!, ''), 'https://app.example.com/done?state=a%26b&status=declined');
		assert.equal(returnLink(ask({ return_url: undefined })!, 'org-1'), '');
	});
	it('says what it changes of the approval that is there', () => {
		const { applications: [now] } = parseOrgDirect({ data: { keys: [], applications: [
			{ id: 'my-app', name: 'Töne & Bilder', keys: [{ id: 'k0', key: 'old' }], origins: ['https://app.example.com'], targets: ['127.0.0.1:8090', '127.0.0.1:22'], path: 'direct', enabled: true },
		] } })!;
		assert.deepEqual(applicationChanges(now!, ask()!), [
			{ what: 'keys', removed: ['k0: old'], added: [`k1: ${key}`] }, { what: 'targets', removed: ['127.0.0.1:22'], added: [] },
		]);
		assert.deepEqual(applicationChanges({ ...now!, keys: [{ id: 'k1', key }], targets: ['127.0.0.1:8090'] }, ask()!), []);
	});
	it('survives signing in without a long address', () => {
		assert.equal(signInPathFor(`/connect-application?request=${'a'.repeat(5000)}`), '/auth?next=%2Fconnect-application');
	});
});

describe('the state of direct connections', () => {
	it('reads it by device, and an unknown state as not known', () => {
		const all = parseDirectStatus({ data: [{ client_id: 'a', state: 'works', checked_at: '2027-01-01T00:00:00Z', last_direct_at: null }, { client_id: 'b', state: 'new' }, {}] });
		assert.deepEqual(Object.keys(all), ['a', 'b']);
		assert.equal(all.b!.state, 'unknown');
		assert.equal(stateLabel('unlikely'), 'Goes through Procy');
		assert.deepEqual(outlookDetails({ ...all.a!, reason: 'device_udp' }, () => 'now'), ['Its network blocks UDP.', 'Checked now.']);
		assert.deepEqual(parseDirectStatus(null), {});
	});
});

describe('the speed test', () => {
	const way = (down: number, up: number): SpeedOfWay => speedOf({ ok: true, down, up });
	it('says which way is faster', () => {
		assert.match(comparisonText({ direct: way(200e6, 180e6), relay: way(4e6, 4e6) }, 'd'), /directly is 50 times as fast from the device and 45 times/);
		assert.match(comparisonText({ direct: way(4e6, 4e6), relay: way(10e6, 8e6) }, 'd'), /through Procy is faster: 2.5 times as fast from the device and 2 times/);
		assert.match(comparisonText({ direct: way(4e6, 4e6), relay: way(4.1e6, 4e6) }, 'd'), /about as fast/);
		assert.match(comparisonText({ direct: way(4e6, 9e6), relay: way(8e6, 4e6) }, 'd'), /depends on the direction/);
	});
	it('says why there is no direct connection', () => {
		const direct = speedOf({ ok: false, reason: 'no_direct_connection', detail: 'browser_udp' });
		assert.match(comparisonText({ direct, relay: way(1e6, 1e6) }, 'd'), /blocks UDP\. Through Procy it works\./);
		assert.match(comparisonText({ direct: way(1, 1), relay: null }, 'd'), /after an update/);
	});
});

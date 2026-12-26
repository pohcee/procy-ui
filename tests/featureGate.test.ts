import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	FEATURE_OFF, featureErrorKey, featureOf, featureRequestsOf, featureStatesOf, gateLines, gateView, limitText, operatorFeatureInput, parseLimit,
} from '../utils/features.ts';
import type { FeatureState } from '../types.ts';

const state = (over: Partial<FeatureState> = {}): FeatureState => ({ key: 'procy_storage', enabled: false, operator_controlled: true, request: null, ...over });

describe('gateView', () => {
	it('shows what it guards when the feature is on', () => {
		assert.deepEqual(gateView(state({ enabled: true })), { kind: 'on' });
	});
	it('offers to ask for it when the operators turn it on', () => {
		const view = gateView(state());
		assert.deepEqual(view, { kind: 'ask' });
		const lines = gateLines(view);
		assert.equal(lines.title, 'Turned on by Procy’s operators');
		assert.equal(lines.action, 'Ask for it');
	});
	it('says when it was asked for, and offers to withdraw', () => {
		const view = gateView(state({ request: { id: 'r1', status: 'open', created_at: '2026-12-20T10:00:00Z', created_by: 'ana@example.com', message: 'For our sites' } }));
		assert.equal(view.kind, 'asked');
		const lines = gateLines(view);
		assert.match(lines.detail, /^Asked on Dec 20, 2026 by ana@example\.com\.$/);
		assert.equal(lines.action, 'Withdraw');
	});
	it('shows the operators’ answer to a declined request, and lets them ask again', () => {
		const view = gateView(state({ request: { id: 'r1', status: 'declined', answer: 'Not in your plan', created_at: '2026-12-20T10:00:00Z', created_by: 'ana@example.com' } }));
		assert.equal(view.kind, 'declined');
		const lines = gateLines(view);
		assert.equal(lines.detail, 'Procy’s operators declined the request: Not in your plan');
		assert.equal(lines.action, 'Ask again');
		const silent = gateLines(gateView(state({ request: { id: 'r1', status: 'declined', created_at: '2026-12-20T10:00:00Z', created_by: 'x' } })));
		assert.equal(silent.detail, 'Procy’s operators declined the request.');
	});
	it('shows what it guards on a standalone server, and on a server without operator-enabled features', () => {
		// Standalone: every feature is on and nothing is operator-controlled; never "ask for it".
		assert.deepEqual(gateView(state({ enabled: true, operator_controlled: false })), { kind: 'on' });
		assert.deepEqual(gateView(state({ enabled: false, operator_controlled: false })), { kind: 'on' });
		assert.deepEqual(gateView(null), { kind: 'on' });
		assert.deepEqual(gateView(undefined), { kind: 'on' });
	});
});

describe('features from the server', () => {
	it('reads the list with or without its envelope, and skips what isn’t a feature', () => {
		const list = [{ key: 'procy_storage', enabled: true, operator_controlled: true, settings: { limit_bytes: 5 } }, { nope: 1 }, null];
		assert.equal(featureStatesOf(list).length, 1);
		assert.equal(featureStatesOf({ data: list })[0]!.settings!.limit_bytes, 5);
		assert.deepEqual(featureStatesOf(null), []);
		assert.equal(featureOf(featureStatesOf(list), 'procy_storage')!.enabled, true);
		assert.equal(featureOf(featureStatesOf(list), 'desktop_recordings'), null);
	});
	it('reads the operators’ request list', () => {
		const rows = featureRequestsOf({ data: [{ id: 'r1', key: 'procy_storage', organization_id: 'acme', status: 'open', created_at: 'x', created_by: 'y' }, { id: 2 }] });
		assert.equal(rows.length, 1);
		assert.equal(rows[0]!.organization_id, 'acme');
		// As the server sends it: the tenant id as `organization`.
		const server = featureRequestsOf({ data: [{ id: 'r2', organization: 'beta', organization_name: 'Beta', key: 'procy_storage', status: 'open', message: '', answer: '', created_at: 'x', created_by: 'y' }] });
		assert.equal(server.length, 1);
		assert.equal(server[0]!.organization_id, 'beta');
		assert.equal(server[0]!.organization_name, 'Beta');
	});
	it('knows the refusal of a feature that is off', () => {
		const err = { data: { errors: [{ code: FEATURE_OFF, title: 'x' }], feature: 'desktop_recordings' } };
		assert.equal(featureErrorKey(err), 'desktop_recordings');
		assert.equal(featureErrorKey({ data: { errors: [{ code: FEATURE_OFF, meta: { feature: 'procy_storage' } }] } }), 'procy_storage');
		assert.equal(featureErrorKey({ data: { code: FEATURE_OFF, feature: 'procy_storage' } }), 'procy_storage');
		assert.equal(featureErrorKey({ data: { errors: [{ code: 'other' }] } }), null);
	});
});

describe('operator limits', () => {
	it('reads a size limit in decimal units, as the server', () => {
		assert.equal(parseLimit('50GB'), 50_000_000_000);
		assert.equal(parseLimit(' 1.5 TB '), 1_500_000_000_000);
		assert.equal(parseLimit('500 mb'), 500_000_000);
		assert.equal(parseLimit('50'), 50_000_000_000);
		assert.equal(parseLimit('50GiB'), 50 * 1024 ** 3);
		assert.equal(parseLimit('2 kib'), 2048);
		assert.equal(parseLimit(''), null);
		assert.equal(parseLimit('lots'), undefined);
		assert.equal(parseLimit('0GB'), undefined);
	});
	it('writes a limit in decimal units that reads back unchanged', () => {
		assert.equal(limitText(50_000_000), '50 MB');
		assert.equal(limitText(50_000_000_000), '50 GB');
		assert.equal(limitText(1_500_000_000_000), '1.5 TB');
		assert.equal(limitText(50 * 1024 ** 3), '50 GiB');
		assert.equal(limitText(123_456_789), '123.46 MB');
		assert.equal(limitText(500), '500 B');
		assert.equal(limitText(null), 'server default');
		for (const bytes of [50_000_000, 50_000_000_000, 1_500_000_000_000, 50 * 1024 ** 3, 2048]) {
			assert.equal(parseLimit(limitText(bytes)), bytes);
		}
	});
	it('sends the limit only for Procy storage', () => {
		assert.deepEqual(operatorFeatureInput('procy_storage', true, 1024), { enabled: true, limit_bytes: 1024 });
		assert.deepEqual(operatorFeatureInput('procy_storage', true, null), { enabled: true, limit_bytes: null });
		assert.deepEqual(operatorFeatureInput('desktop_recordings', false, 1024), { enabled: false });
	});
});

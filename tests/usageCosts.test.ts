import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	NO_TRIES,
	csvCell,
	effectiveRates,
	egressBytesOf,
	estimateCosts,
	fixedCostLabel,
	fixedTotal,
	hasServerCosts,
	storageGiBMonths,
	sumCosts,
	triedInvalid,
	usageCostsCsv,
} from '../utils/usageCosts.ts';

const GiB = 1024 ** 3;

describe('server with or without the estimates', () => {
	it('knows a new server by its rates', () => {
		assert.equal(hasServerCosts({ rates: { egress_per_gib: null } }), true);
		assert.equal(hasServerCosts({}), false, 'an older server sends no rates');
		assert.equal(hasServerCosts(null), false);
	});
	it('counts egress once on a new server, the transfer only on an older one', () => {
		const t = { transfer_bytes: 10, api_bytes_out: 8, stream_bytes_to_user: 4, egress_bytes: 14 };
		assert.equal(egressBytesOf(t, true), 14);
		assert.equal(egressBytesOf({ transfer_bytes: 10, api_bytes_out: 8 }, false), 10);
		assert.equal(egressBytesOf({ tunnel_bytes_to_user: 3, upload_bytes_to_devices: 2 }, true), 5, 'no egress_bytes: the transfer');
	});
});

describe('rates', () => {
	it('takes the server rates, a valid tried one first', () => {
		const server = { egress_per_gib: 0.12, database_per_gib_month: null, object_per_gib_month: 0.02 };
		assert.deepEqual(effectiveRates(server, NO_TRIES, true), { egress: 0.12, database: null, object: 0.02 });
		assert.deepEqual(effectiveRates(server, { egress: '0.05', database: '$0.17', object: 'abc' }, true),
			{ egress: 0.05, database: 0.17, object: 0.02 });
		assert.equal(triedInvalid('abc'), true);
		assert.equal(triedInvalid(' '), false);
		assert.equal(triedInvalid('0'), false);
	});
	it('keeps the former egress default for an older server, and knows no storage rate there', () => {
		assert.deepEqual(effectiveRates(undefined, NO_TRIES, false), { egress: 0.13, database: null, object: null });
	});
});

describe('estimateCosts', () => {
	const t = { egress_bytes: 10 * GiB, recording_terminal_byte_months: 2 * GiB, recording_desktop_byte_months: 4 * GiB };
	it('prices each part', () => {
		const c = estimateCosts(t, { egress: 0.1, database: 0.2, object: 0.02 }, true);
		assert.ok(Math.abs(c.egress! - 1) < 1e-9);
		assert.ok(Math.abs(c.database! - 0.4) < 1e-9);
		assert.ok(Math.abs(c.object! - 0.08) < 1e-9);
		assert.ok(Math.abs(c.total! - 1.48) < 1e-9);
	});
	it('prices Procy storage as object storage, with the desktop recordings (as the server)', () => {
		const c = estimateCosts({ ...t, shared_storage_byte_months: 6 * GiB }, { egress: 0.1, database: 0.2, object: 0.02 }, true);
		assert.ok(Math.abs(c.object! - 0.2) < 1e-9);
		assert.ok(Math.abs(c.total! - 1.6) < 1e-9);
		// Procy storage alone needs the object rate too.
		assert.equal(estimateCosts({ shared_storage_byte_months: GiB }, { egress: 0.1, database: 0.2, object: null }, true).object, null);
	});
	it('shows no cost without a rate, never a wrong 0, and no total that leaves a part out', () => {
		const c = estimateCosts(t, { egress: 0.1, database: null, object: 0.02 }, true);
		assert.equal(c.database, null);
		assert.equal(c.total, null);
	});
	it('costs nothing without usage, whatever the rate', () => {
		assert.deepEqual(estimateCosts({}, { egress: null, database: null, object: null }, true), { egress: 0, database: 0, object: 0, total: 0 });
		assert.deepEqual(storageGiBMonths(null), { terminal: 0, desktop: 0, total: 0 });
	});
	it('adds up, unknown when a part is', () => {
		const s = sumCosts([{ egress: 1, database: 0, object: 0, total: 1 }, { egress: 2, database: null, object: 0, total: null }]);
		assert.deepEqual(s, { egress: 3, database: null, object: 0, total: null });
		assert.deepEqual(sumCosts([]), { egress: 0, database: 0, object: 0, total: 0 });
	});
	it('adds up the fixed costs', () => {
		assert.equal(fixedTotal([{ name: 'servers', monthly_usd: 26 }, { name: 'load_balancer', monthly_usd: 18.5 }]), 44.5);
		assert.equal(fixedTotal(null), 0);
		assert.equal(fixedCostLabel('load_balancer'), 'Load balancer');
	});
});

describe('CSV', () => {
	it('never lets a spreadsheet run a cell as a formula', () => {
		for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx', '=HYPERLINK("http://x","y")',
			' =1+1', '  +1', '\u00a0-1', '\n=1', ' \t@x', '＝1+1', '＋1', '－1', '＠SUM(A1)', ' ＝1']) {
			const cell = csvCell(bad);
			assert.ok(/^"?'/.test(cell), `${bad} -> ${cell}`);
		}
		assert.equal(csvCell('Acme, Inc. "West"'), '"Acme, Inc. ""West"""');
		assert.equal(csvCell('a\nb'), '"a\nb"');
		assert.equal(csvCell(' Acme'), ' Acme', 'a space alone is no formula');
		assert.equal(csvCell('a=b'), 'a=b');
		assert.equal(csvCell(12.5), '12.5');
		assert.equal(csvCell(null), '');
		assert.equal(csvCell(Number.NaN), '');
	});
	it('has one line per organization, then the rates and the fixed costs apart', () => {
		const csv = usageCostsCsv([
			{ id: 'a', name: '=cmd|"/c calc"!A0', status: 'active', totals: { transfer_bytes: GiB, api_bytes_out: 2, egress_bytes: GiB, recording_terminal_byte_months: GiB, desktop_seconds: 5400, agent_calls: 3, storage_up_bytes: 5 * GiB, storage_down_bytes: 7, shared_storage_byte_months: 9, shared_storage_download_bytes: 4, shared_storage_requests: 30 } },
			{ id: 'b', name: 'B', totals: null },
		], { egress: 0.1, database: null, object: null }, [{ name: 'servers', monthly_usd: 26 }], '2026-11', true);
		const lines = csv.split('\r\n');
		assert.ok(lines[0]!.startsWith('organization_id,organization,status,transfer_bytes,api_bytes_out,egress_bytes,'));
		assert.ok(lines[0]!.endsWith(',total_usd,storage_up_bytes,storage_down_bytes,shared_storage_byte_months,shared_storage_download_bytes,shared_storage_requests'));
		// Cloud storage costs the platform nothing: no estimate counts it. Procy storage is object storage: no rate, no object_usd.
		assert.equal(lines[1], `a,"'=cmd|""/c calc""!A0",active,${GiB},2,${GiB},1,0,1.5,3,0,0,0.1,,,,${5 * GiB},7,9,4,30`);
		assert.equal(lines[2], 'b,B,,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0');
		assert.ok(lines.includes('egress_per_gib,0.1'));
		assert.ok(lines.includes('database_per_gib_month,'));
		assert.ok(lines.includes('servers,26'));
		assert.ok(csv.endsWith('\r\n'));
	});
});

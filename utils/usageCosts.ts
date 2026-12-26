/**
 * The operators' cost estimates of the platform usage page: rates from the server ([metering]) or tried on the page,
 * an estimate per organization, and a CSV export. Estimates for the platform operators only: nothing is billed
 * with them and organizations never see them.
 * Pure functions with no Vue or Nuxt imports, so they run under `node --test` (see tests/usageCosts.test.ts).
 */
import { DEFAULT_COST_PER_GIB, parseCostPerGiB, transferOf } from './usage.ts';
import type { OrgUsageRow, UsageTotals } from './usage.ts';

/** The rates of GET /operator/usage (USD); null where the server sets none. */
export interface CostRates {
	egress_per_gib?: number | null;
	database_per_gib_month?: number | null;
	object_per_gib_month?: number | null;
}

/** A cost per month that is not any organization's. */
export interface FixedCost {
	name: string;
	monthly_usd: number;
}

/** An estimated cost: a part is null when it has usage but no rate, and the total then too. */
export interface CostEstimate {
	egress: number | null;
	database: number | null;
	object: number | null;
	total: number | null;
}

/** Rates as the page uses them: a number, or null for none. */
export interface Rates {
	egress: number | null;
	database: number | null;
	object: number | null;
}

/** What the operator typed to try other rates; '' uses the server's. */
export interface RateTries {
	egress: string;
	database: string;
	object: string;
}

export const NO_TRIES: RateTries = { egress: '', database: '', object: '' };

const GIB = 1024 ** 3;

/** The summary comes from a server that knows the cost estimates (it sends rates). */
export const hasServerCosts = (summary: { rates?: CostRates | null } | null | undefined): boolean =>
	!!summary && typeof summary.rates === 'object' && summary.rates !== null;

/** Website and API traffic: what the server sent for the organization's requests. */
export const apiBytesOf = (t: UsageTotals | null | undefined): number => t?.api_bytes_out ?? 0;

/**
 * The bytes the servers sent out, each once. A server that knows the estimates sends egress_bytes (transfer and API
 * bytes without the stream bytes that went on as API bytes); for an older one this is the transfer only, as the page
 * estimated before.
 */
export const egressBytesOf = (t: UsageTotals | null | undefined, newServer: boolean): number => {
	if (newServer && typeof t?.egress_bytes === 'number') return t.egress_bytes;
	return transferOf(t);
};

/**
 * Cloud storage traffic: devices to their organization's own buckets (up) and back (down). Information only: it goes
 * directly between the device and Google, so it costs the platform nothing and no estimate counts it.
 */
export const cloudStorageBytes = (t: UsageTotals | null | undefined): { up: number; down: number; total: number } => {
	const up = t?.storage_up_bytes ?? 0;
	const down = t?.storage_down_bytes ?? 0;
	return { up, down, total: up + down };
};

/** Recordings stored, in GiB-months. */
export const storageGiBMonths = (t: UsageTotals | null | undefined): { terminal: number; desktop: number; total: number } => {
	const terminal = (t?.recording_terminal_byte_months ?? 0) / GIB;
	const desktop = (t?.recording_desktop_byte_months ?? 0) / GIB;
	return { terminal, desktop, total: terminal + desktop };
};

const valid = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * The rates the page estimates with: a valid tried rate, otherwise the server's. An older server has no rates: its
 * egress keeps the page's former default, the storage rates are unknown.
 */
export const effectiveRates = (server: CostRates | null | undefined, tries: RateTries, newServer: boolean): Rates => {
	const tried = (s: string): number | null => (s.trim() === '' ? null : parseCostPerGiB(s));
	return {
		egress: tried(tries.egress) ?? (newServer ? valid(server?.egress_per_gib) : DEFAULT_COST_PER_GIB),
		database: tried(tries.database) ?? (newServer ? valid(server?.database_per_gib_month) : null),
		object: tried(tries.object) ?? (newServer ? valid(server?.object_per_gib_month) : null),
	};
};

/** Whether a tried rate is entered but can't be read. */
export const triedInvalid = (s: string): boolean => s.trim() !== '' && parseCostPerGiB(s) === null;

const part = (units: number, rate: number | null): number | null => {
	if (!(units > 0)) return 0; // nothing used costs nothing, whatever the rate
	return rate === null ? null : units * rate;
};

/** An organization's estimated cost at rates (the same rules as the server's). */
export const estimateCosts = (t: UsageTotals | null | undefined, rates: Rates, newServer: boolean): CostEstimate => {
	const storage = storageGiBMonths(t);
	const egress = part(egressBytesOf(t, newServer) / GIB, rates.egress);
	const database = part(storage.terminal, rates.database);
	// Object storage holds desktop recordings and Procy storage (server/metering EstimateCost).
	const object = part(storage.desktop + (t?.shared_storage_byte_months ?? 0) / GIB, rates.object);
	const total = egress === null || database === null || object === null ? null : egress + database + object;
	return { egress, database, object, total };
};

/** Adds up estimates; a sum with an unknown part is unknown. */
export const sumCosts = (costs: CostEstimate[]): CostEstimate => {
	const add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);
	return costs.reduce<CostEstimate>((s, c) => ({
		egress: add(s.egress, c.egress),
		database: add(s.database, c.database),
		object: add(s.object, c.object),
		total: add(s.total, c.total),
	}), { egress: 0, database: 0, object: 0, total: 0 });
};

/** The fixed costs a month, added up. */
export const fixedTotal = (fixed: FixedCost[] | null | undefined): number =>
	(fixed ?? []).reduce((s, f) => s + (valid(f.monthly_usd) ?? 0), 0);

/** "load_balancer" as "Load balancer". */
export const fixedCostLabel = (name: string): string => {
	const text = name.replace(/[_-]+/g, ' ').trim();
	return text ? text[0]!.toUpperCase() + text.slice(1) : name;
};

// ---- CSV ----

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (starting with =, +, -, @, their full-width forms, a tab
 * or a carriage return, also after leading white space, which some spreadsheets skip) gets a leading apostrophe; cells
 * with a comma, a quote or a line break are quoted.
 */
export const csvCell = (v: string | number | null | undefined): string => {
	if (v === null || v === undefined) return '';
	if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
	let s = v;
	if (/^[\t\r]|^\s*[=+\-@\uff1d\uff0b\uff0d\uff20]/.test(s)) s = `'${s}`;
	if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
	return s;
};

const csvLine = (cells: (string | number | null | undefined)[]): string => cells.map(csvCell).join(',');

const round = (v: number | null, digits: number): number | null =>
	v === null ? null : Math.round(v * 10 ** digits) / 10 ** digits;

/**
 * The page as CSV, for working out prices in a spreadsheet: one line per organization with its usage and estimated
 * cost, then the rates and the fixed costs (apart, never spread over organizations). Costs without a rate are empty.
 */
export const usageCostsCsv = (
	rows: OrgUsageRow[],
	rates: Rates,
	fixed: FixedCost[] | null | undefined,
	period: string,
	newServer: boolean,
): string => {
	const lines = [csvLine([
		'organization_id', 'organization', 'status', 'transfer_bytes', 'api_bytes_out', 'egress_bytes',
		'recording_terminal_gib_months', 'recording_desktop_gib_months', 'desktop_hours', 'agent_calls',
		'devices_billable', 'jobs_run', 'egress_usd', 'database_usd', 'object_usd', 'total_usd',
		// Last, so that the columns before keep their places: information without a cost.
		'storage_up_bytes', 'storage_down_bytes',
		// Procy storage (shared storage in the operator's bucket), its byte-months in object_usd.
		'shared_storage_byte_months', 'shared_storage_download_bytes', 'shared_storage_requests',
	])];
	for (const r of rows) {
		const t = r.totals;
		const storage = storageGiBMonths(t);
		const c = estimateCosts(t, rates, newServer);
		lines.push(csvLine([
			r.id, r.name ?? '', r.status ?? '', transferOf(t), apiBytesOf(t), egressBytesOf(t, newServer),
			round(storage.terminal, 6), round(storage.desktop, 6), round((t?.desktop_seconds ?? 0) / 3600, 3),
			t?.agent_calls ?? 0, t?.devices_billable ?? 0, t?.jobs_run ?? 0,
			round(c.egress, 4), round(c.database, 4), round(c.object, 4), round(c.total, 4),
			cloudStorageBytes(t).up, cloudStorageBytes(t).down,
			t?.shared_storage_byte_months ?? 0, t?.shared_storage_download_bytes ?? 0, t?.shared_storage_requests ?? 0,
		]));
	}
	lines.push('');
	lines.push(csvLine(['period', period]));
	lines.push(csvLine(['estimate', 'for the platform operators only; not billed']));
	lines.push(csvLine(['rate', 'usd']));
	lines.push(csvLine(['egress_per_gib', rates.egress]));
	lines.push(csvLine(['database_per_gib_month', rates.database]));
	lines.push(csvLine(['object_per_gib_month', rates.object]));
	lines.push('');
	lines.push(csvLine(['fixed_cost', 'monthly_usd']));
	for (const f of fixed ?? []) lines.push(csvLine([f.name, valid(f.monthly_usd)]));
	return `${lines.join('\r\n')}\r\n`;
};

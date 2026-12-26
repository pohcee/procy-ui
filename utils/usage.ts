/**
 * Usage metering logic for the Usage and operator pages: byte formatting, the estimated egress cost,
 * month ranges (UTC, as the server meters) and shaping a usage report into chart series.
 * Pure functions with no Vue or Nuxt imports, so they run under `node --test` (see tests/usage.test.ts).
 */
import { intlLocale, t } from './i18n.ts';

/** The usage of a period or a whole range (UsageTotals in the server's OpenAPI spec). Missing fields are 0. */
export interface UsageTotals {
	tunnel_bytes_to_user?: number;
	tunnel_bytes_to_device?: number;
	upload_bytes_to_devices?: number;
	transfer_bytes?: number;
	api_bytes_out?: number;
	jobs_run?: number;
	jobs_command?: number;
	jobs_script?: number;
	jobs_library?: number;
	device_hours?: number;
	devices_avg?: number;
	devices_peak?: number;
	device_days?: number;
	devices_billable?: number;
	devices_peak_day?: number;
	monitoring_rows?: number;
	// From servers with the operators' cost estimates (absent on older ones):
	/** The part of tunnel_bytes_to_user that ended at the server and went on as api_bytes_out. */
	stream_bytes_to_user?: number;
	/** Bytes sent out, each once: transfer and API bytes without the stream bytes. */
	egress_bytes?: number;
	desktop_seconds?: number;
	recording_terminal_seconds?: number;
	recording_desktop_seconds?: number;
	agent_calls?: number;
	/** Recordings stored in byte-months: 2^30 is one GiB kept for a whole month. */
	recording_terminal_byte_months?: number;
	recording_desktop_byte_months?: number;
	/** Cloud storage: bytes devices sent to and read from their organization's own buckets. Never through Procy, no cost. */
	storage_up_bytes?: number;
	storage_down_bytes?: number;
	/**
	 * Procy storage (shared storage in the operator's bucket): what was kept in it in byte-months (10^9 is one GB kept
	 * for a whole month), bytes read from it, and requests to it. Absent on older servers.
	 */
	shared_storage_byte_months?: number;
	shared_storage_download_bytes?: number;
	shared_storage_requests?: number;
}

export interface UsagePeriod extends UsageTotals {
	start: string;
}

export interface UsageTopDevice {
	client_id: string;
	tunnel_bytes_to_user?: number;
	tunnel_bytes_to_device?: number;
	upload_bytes_to_devices?: number;
	transfer_bytes?: number;
}

/** GET /usage and GET /operator/organizations/{id}/usage. */
export interface UsageReport {
	from: string;
	to: string;
	granularity: 'hour' | 'day' | 'month';
	periods?: UsagePeriod[] | null;
	totals?: UsageTotals | null;
	top_devices?: UsageTopDevice[] | null;
}

/** One row of GET /operator/usage. */
export interface OrgUsageRow {
	id: string;
	name?: string;
	status?: string;
	totals?: UsageTotals | null;
}

/** The egress cost per GiB the estimate uses unless the operator sets another (USD). */
export const DEFAULT_COST_PER_GIB = 0.13;

const GIB = 1024 ** 3;
const UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']; // i18n-ignore

/**
 * Bytes in binary units ("1.5 GiB", "312 MiB", "0 B"). Three significant digits from KiB up,
 * whole bytes below. Negative, missing or non-finite input counts as 0.
 */
export const formatBytes = (bytes: number | null | undefined): string => {
	const n = typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	if (n < 1024) return `${Math.round(n)} B`;
	let unit = 0;
	let value = n;
	while (value >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit++;
	}
	const digits = (v: number) => (v >= 100 ? 0 : v >= 10 ? 1 : 2);
	// 1023.7 KiB would print as "1024 KiB": move up a unit instead.
	if (Number(value.toFixed(digits(value))) >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${Number(value.toFixed(digits(value)))} ${UNITS[unit]}`;
};

const SI_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']; // i18n-ignore

/**
 * Bytes in decimal units ("50 MB" for 50,000,000 bytes, "1.5 GB"), as storage limits are set and storage is sold.
 * Three significant digits from KB up, whole bytes below. Negative, missing or non-finite input counts as 0.
 * Data transfer keeps binary units ({@link formatBytes}): tunnel traffic is billed per GiB.
 */
export const formatStorageBytes = (bytes: number | null | undefined): string => {
	const n = typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	if (n < 1000) return `${Math.round(n)} B`;
	let unit = 0;
	let value = n;
	while (value >= 1000 && unit < SI_UNITS.length - 1) {
		value /= 1000;
		unit++;
	}
	const digits = (v: number) => (v >= 100 ? 0 : v >= 10 ? 1 : 2);
	// 999.7 KB would print as "1000 KB": move up a unit instead.
	if (Number(value.toFixed(digits(value))) >= 1000 && unit < SI_UNITS.length - 1) {
		value /= 1000;
		unit++;
	}
	return `${Number(value.toFixed(digits(value)))} ${SI_UNITS[unit]}`;
};

/** Bytes as GiB (for cost estimates). */
export const bytesToGiB = (bytes: number | null | undefined): number =>
	(typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : 0) / GIB;

/** Estimated egress cost in USD of `bytes` at `costPerGiB` (invalid or negative prices count as the default). */
export const estimateEgressCost = (bytes: number | null | undefined, costPerGiB: number = DEFAULT_COST_PER_GIB): number => {
	const price = Number.isFinite(costPerGiB) && costPerGiB >= 0 ? costPerGiB : DEFAULT_COST_PER_GIB;
	return bytesToGiB(bytes) * price;
};

/** USD with cents; amounts above 0 that round to $0.00 show as "< $0.01". */
export const formatUsd = (amount: number): string => {
	if (!Number.isFinite(amount) || amount <= 0) return '$0.00';
	if (amount < 0.005) return '< $0.01';
	return `$${amount.toLocaleString(intlLocale('en-US'), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/** Parses a $/GiB input; returns null for anything that isn't a non-negative number. */
export const parseCostPerGiB = (input: string | number | null | undefined): number | null => {
	if (input === null || input === undefined) return null;
	const text = String(input).trim().replace(/^\$/, '');
	if (!/^\d*\.?\d+$|^\d+\.$/.test(text)) return null;
	const value = Number(text);
	return Number.isFinite(value) && value >= 0 ? value : null;
};

/** Counts with thousands separators; fractions to one decimal place. */
export const formatCount = (n: number | null | undefined): string => {
	const v = typeof n === 'number' && Number.isFinite(n) ? n : 0;
	return v.toLocaleString(intlLocale('en-US'), { maximumFractionDigits: Number.isInteger(v) ? 0 : 1 });
};

// ---- Months (UTC, the server's metering calendar) ----

const MONTH_RE = /^(\d{4})-(\d{2})$/;

/** The UTC month of `now` as YYYY-MM. */
export const currentMonth = (now: Date = new Date()): string =>
	`${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

export const isMonth = (month: string | null | undefined): month is string => {
	const m = MONTH_RE.exec(month ?? '');
	return !!m && Number(m[2]) >= 1 && Number(m[2]) <= 12;
};

/** The month `delta` months after (or before) `month`. */
export const shiftMonth = (month: string, delta: number): string => {
	const m = MONTH_RE.exec(month);
	if (!m) return month;
	const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + delta, 1));
	return currentMonth(d);
};

/** "November 2026". */
export const monthLabel = (month: string): string => {
	const m = MONTH_RE.exec(month);
	if (!m) return month;
	return new Intl.DateTimeFormat(intlLocale('en-US'), { month: 'long', year: 'numeric', timeZone: 'UTC' })
		.format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)));
};

/**
 * Query parameters for GET /usage over a month. The current month leaves `to` out, so the server ends the
 * range now; a past month ends at the first day of the next month (excluded).
 */
export const monthQuery = (month: string, now: Date = new Date()): { from: string; to?: string } => {
	const from = `${month}-01`;
	if (month >= currentMonth(now)) return { from };
	return { from, to: `${shiftMonth(month, 1)}-01` };
};

/** The days (YYYY-MM-DD) of `month`, up to and including today for the current month, none for a future one. */
export const daysOfMonth = (month: string, now: Date = new Date()): string[] => {
	const m = MONTH_RE.exec(month);
	if (!m) return [];
	const year = Number(m[1]);
	const mon = Number(m[2]) - 1;
	const last = new Date(Date.UTC(year, mon + 1, 0)).getUTCDate();
	const cur = currentMonth(now);
	const until = month === cur ? now.getUTCDate() : month > cur ? 0 : last;
	return Array.from({ length: until }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
};

// ---- Chart data ----

export interface DailyTransferSeries {
	/** YYYY-MM-DD, one per day of the month so far. */
	days: string[];
	toUser: number[];
	toDevice: number[];
	uploads: number[];
	/** The largest daily total (all three stacked). */
	max: number;
}

/**
 * The daily transfer of a month for a stacked chart: one entry per day (days without usage are 0), tunnel bytes
 * to users, tunnel bytes to devices and upload bytes read by devices. Periods outside the month are ignored;
 * several periods of the same UTC day (hourly reports) are added up.
 */
export const dailyTransferSeries = (periods: UsagePeriod[] | null | undefined, month: string, now: Date = new Date()): DailyTransferSeries => {
	const days = daysOfMonth(month, now);
	const index = new Map(days.map((d, i) => [d, i]));
	const toUser = days.map(() => 0);
	const toDevice = days.map(() => 0);
	const uploads = days.map(() => 0);
	for (const p of periods ?? []) {
		const at = new Date(p.start);
		if (Number.isNaN(at.getTime())) continue;
		const i = index.get(at.toISOString().slice(0, 10));
		if (i === undefined) continue;
		// i comes from `days`, and each series has one slot per day.
		toUser[i]! += p.tunnel_bytes_to_user ?? 0;
		toDevice[i]! += p.tunnel_bytes_to_device ?? 0;
		uploads[i]! += p.upload_bytes_to_devices ?? 0;
	}
	const max = days.reduce((m, _, i) => Math.max(m, toUser[i]! + toDevice[i]! + uploads[i]!), 0);
	return { days, toUser, toDevice, uploads, max };
};

/** A tidy byte axis: the smallest 1/2/5 × 1024^k bound ≥ max, as `steps` equal ticks. */
export const byteAxis = (max: number, steps = 4): { max: number; ticks: number[] } => {
	if (!Number.isFinite(max) || max <= 0) return { max: 0, ticks: [0] };
	const rawStep = max / steps;
	let unit = 1;
	while (unit * 1024 <= rawStep) unit *= 1024;
	const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1024].map(f => f * unit).find(s => s >= rawStep) ?? unit * 1024;
	return { max: step * steps, ticks: Array.from({ length: steps + 1 }, (_, i) => i * step) };
};

/** Organizations heaviest first by transfer, then by name/id; rows without totals count as 0. */
export const sortByTransfer = <T extends OrgUsageRow>(rows: T[]): T[] =>
	[...rows].sort((a, b) => (b.totals?.transfer_bytes ?? 0) - (a.totals?.transfer_bytes ?? 0)
		|| (a.name || a.id).localeCompare(b.name || b.id));

/** The transfer of a set of totals: the server's sum, or the parts when an older report lacks it. */
export const transferOf = (totals: UsageTotals | null | undefined): number =>
	totals?.transfer_bytes ?? ((totals?.tunnel_bytes_to_user ?? 0) + (totals?.tunnel_bytes_to_device ?? 0) + (totals?.upload_bytes_to_devices ?? 0));

/** "12.4 MiB ↓ · 1.1 MiB ↑" for a metered tunnel's bytes, null when the tunnel isn't metered. */
export const tunnelBytesLabel = (bytes: { to_user?: number; to_device?: number } | null | undefined): { toUser: string; toDevice: string; total: string } | null => {
	if (!bytes || (typeof bytes.to_user !== 'number' && typeof bytes.to_device !== 'number')) return null;
	return {
		toUser: formatBytes(bytes.to_user),
		toDevice: formatBytes(bytes.to_device),
		total: formatBytes((bytes.to_user ?? 0) + (bytes.to_device ?? 0)),
	};
};

// ---- Operator forms ----

/** Organization ids the server accepts: 1–63 lower-case letters, digits, '-' or '_', starting with a letter or digit. */
export const ORG_ID_RE = /^[a-z0-9][a-z0-9_-]{0,62}$/;

/** Why an organization id can't be used, or null when it can. */
export const orgIdError = (id: string): string | null => {
	const v = id.trim();
	if (!v) return t('Enter an ID.');
	if (v === 'default' || v.startsWith('_')) return t('This ID is reserved.');
	if (!ORG_ID_RE.test(v)) return t('Use 1–63 lower-case letters, digits, “-” or “_”, starting with a letter or digit.');
	return null;
};

/** A device limit input: empty is unlimited (null), otherwise a whole number ≥ 0. */
export const parseDeviceLimit = (input: string | number | null | undefined): { value: number | null; error: string | null } => {
	const text = input === null || input === undefined ? '' : String(input).trim();
	if (text === '') return { value: null, error: null };
	if (!/^\d+$/.test(text)) return { value: null, error: t('Enter a whole number, or leave it empty for no limit.') };
	const value = Number(text);
	if (!Number.isSafeInteger(value)) return { value: null, error: t('That number is too large.') };
	return { value, error: null };
};

/** "12 / 50", "12 / no limit". */
export const deviceLimitLabel = (count: number | null | undefined, limit: number | null | undefined): string =>
	(limit === null || limit === undefined
		? t('{count} / no limit', { count: formatCount(count ?? 0) })
		: `${formatCount(count ?? 0)} / ${formatCount(limit)}`);

/** Share of the device limit in use (0–1+), null when unlimited. */
export const deviceLimitUse = (count: number | null | undefined, limit: number | null | undefined): number | null => {
	if (limit === null || limit === undefined) return null;
	if (limit === 0) return (count ?? 0) > 0 ? Infinity : 1;
	return (count ?? 0) / limit;
};

/** The operator console page of one organization. */
export const orgLink = (id: string): string => `/operator/organizations/${encodeURIComponent(id)}`;

/** Procy storage usage of a period (what was kept in byte-months, downloads, requests), and whether there is any. */
export const procyStorageOf = (t: UsageTotals | null | undefined): { byteMonths: number; downloads: number; requests: number; any: boolean } => {
	const byteMonths = t?.shared_storage_byte_months ?? 0;
	const downloads = t?.shared_storage_download_bytes ?? 0;
	const requests = t?.shared_storage_requests ?? 0;
	return { byteMonths, downloads, requests, any: byteMonths > 0 || downloads > 0 || requests > 0 };
};

/** Byte-months in decimal units: "1.5 GB-months" (1.5 GB kept for a month, or 3 GB for half of one). */
export const formatStorageMonths = (byteMonths: number | null | undefined): string =>
	t('{size}-months', { size: formatStorageBytes(byteMonths) });

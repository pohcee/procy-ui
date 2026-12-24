/**
 * The public plan catalog (GET /api/v1/plans, no session; 404 when the server has no `[billing]` plans) as the home
 * page shows it: parsing (shape of the server's billing.PlanInfo: USD cents, bytes), prices, the features of a plan
 * in plain words, and the free trial card that always comes first (also the fallback when there is no catalog).
 * Pure functions, tested in tests/plans.test.ts.
 */
import { intlLocale, t, tn } from './i18n.ts';
import { formatBytes } from './usage.ts';

export interface PublicPlan {
	id: string;
	name: string;
	/** The monthly price including includedDevices. */
	monthlyPriceCents: number;
	includedDevices: number;
	/** Monthly, for each device above includedDevices (0: none). */
	pricePerDeviceCents: number;
	/** null: unlimited. */
	maxClients: number | null;
	transferBaseBytes: number;
	transferPerDeviceBytes: number;
	overage: 'bill' | 'cap' | string;
	overagePricePerGibCents: number;
	free: boolean;
	trial: boolean;
	trialDays: number;
	purchasable: boolean;
}

/** The trial length the home page promises when the server doesn't say. */

const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

const toPlan = (r: unknown): PublicPlan | null => {
	if (!r || typeof r !== 'object') return null;
	const o = r as Record<string, unknown>;
	const id = str(o.id).trim();
	if (!id) return null;
	return {
		id,
		name: str(o.name).trim() || id,
		monthlyPriceCents: int(o.monthly_price_cents),
		includedDevices: int(o.included_devices),
		pricePerDeviceCents: int(o.price_per_device_cents),
		maxClients: typeof o.max_clients === 'number' && Number.isFinite(o.max_clients) ? Math.max(0, Math.floor(o.max_clients)) : null,
		transferBaseBytes: int(o.transfer_base_bytes),
		transferPerDeviceBytes: int(o.transfer_per_device_bytes),
		overage: str(o.overage),
		overagePricePerGibCents: int(o.overage_price_per_gib_cents),
		free: o.free === true,
		trial: o.trial === true,
		trialDays: int(o.trial_days),
		purchasable: o.purchasable === true,
	};
};

/** `{ data: PlanInfo[] }` or a bare list; rows without an id are dropped. */
export const parsePlans = (raw: unknown): PublicPlan[] => {
	const list = Array.isArray(raw) ? raw : Array.isArray((raw as { data?: unknown })?.data) ? (raw as { data: unknown[] }).data : [];
	return list.map(toPlan).filter((p): p is PublicPlan => !!p);
};

/** The trial plan's days, else the fallback (e.g. the signup settings' trial_days), else 14. */
export const trialDaysOf = (plans: PublicPlan[], fallback = 0): number =>
	plans.find(p => p.trial && p.trialDays > 0)?.trialDays || int(fallback) || 0;

/** "$29", "$2.50": whole dollars without cents. */
export const formatPlanPrice = (cents: number): string => {
	const n = int(cents);
	return new Intl.NumberFormat(intlLocale('en-US'), {
		style: 'currency', currency: 'USD', minimumFractionDigits: n % 100 === 0 ? 0 : 2, maximumFractionDigits: 2,
	}).format(n / 100);
};

/** What a plan includes, one short line each. */
export const planFeatures = (p: PublicPlan): string[] => {
	const out: string[] = [];
	const included = p.includedDevices > 0 && (p.maxClients === null || p.includedDevices < p.maxClients);
	if (included) out.push(tn('{n} device included', '{n} devices included', p.includedDevices));
	if (p.pricePerDeviceCents > 0) out.push(t('{price} a month for each device after that', { price: formatPlanPrice(p.pricePerDeviceCents) }));
	out.push(p.maxClients === null ? t('No device limit') : tn('Up to {n} device', 'Up to {n} devices', p.maxClients));
	if (p.transferBaseBytes > 0 || p.transferPerDeviceBytes > 0) {
		const base = formatBytes(p.transferBaseBytes);
		const each = formatBytes(p.transferPerDeviceBytes);
		if (p.transferPerDeviceBytes <= 0) out.push(t('{size} of tunnel traffic a month', { size: base }));
		else if (p.transferBaseBytes > 0) out.push(t('{size} of tunnel traffic a month, plus {each} per device', { size: base, each }));
		else out.push(t('Tunnel traffic {each} per device', { each }));
		if (p.overage === 'bill' && p.overagePricePerGibCents > 0) out.push(t('Extra traffic {price} per GiB', { price: formatPlanPrice(p.overagePricePerGibCents) }));
		else if (p.overage === 'cap') out.push(t('Tunnels pause when the month\'s traffic is used up'));
	}
	return out;
};

export interface HomePlanCard {
	id: string;
	name: string;
	/** "Free" or "$29". */
	price: string;
	/** "a month", or "" for a free plan. */
	period: string;
	features: string[];
	/** New organizations try this plan. */
	trial: boolean;
}

export interface HomePlans {
	trial: { title: string; summary: string; detail: string };
	plans: HomePlanCard[];
	/** The trial's length in days, 0 when the server doesn't say (never promise a number then). */
	trialDays: number;
	/** No catalog (billing off, an older server, or unreachable): only the trial card and a note show. */
	fallback: boolean;
}

/** The plans section of the home page: the free trial first, then the catalog in its order. */
export const homePlans = (plans: PublicPlan[] | null, trialDaysFallback = 0): HomePlans => {
	const list = plans ?? [];
	const days = trialDaysOf(list, trialDaysFallback);
	const trialPlan = list.find(p => p.trial);
	return {
		trial: {
			title: t('Free trial'),
			// no number of days unless the server says so (no trial configured: never promise one)
			summary: days > 0 ? tn('{n} days, no card', '{n} days, no card', days) : t('No card needed'),
			detail: days > 0
				? trialPlan
					? tn('Every new organization starts on {plan} for {n} days. Add a payment method only if you stay.', 'Every new organization starts on {plan} for {n} days. Add a payment method only if you stay.', days, { plan: trialPlan.name })
					: tn('Every new organization starts with a {n}-day trial. No payment method needed to start.', 'Every new organization starts with a {n}-day trial. No payment method needed to start.', days)
				: t('Try every feature with your whole team before you decide.'),
		},
		plans: list.map(p => ({
			id: p.id,
			name: p.name,
			price: p.free ? t('Free') : formatPlanPrice(p.monthlyPriceCents),
			period: p.free ? '' : t('a month'),
			features: planFeatures(p),
			trial: p.trial,
		})),
		trialDays: days,
		fallback: list.length === 0,
	};
};

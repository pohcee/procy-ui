/**
 * Operator-enabled features: features that cost the server's operator per organization (Procy storage, desktop
 * recordings). On a server with platform operators only they turn such a feature on for an organization; its
 * administrators see "Turned on by Procy's operators" and can ask for it. A standalone server has every feature on and
 * never asks. Pure functions, tested in tests/featureGate.test.ts; components/features/FeatureGate.vue shows them.
 */
import type { FeatureKey, FeatureRequest, FeatureState, OperatorFeatureRequest } from '../types';
import { intlLocale, t } from './i18n.ts';

/** The error code of a change refused because an operator-enabled feature is off (403). */
export const FEATURE_OFF = 'feature_off';

/** What the gate in front of a feature shows. */
export type GateView
	= | { kind: 'on' }
		| { kind: 'ask' }
		| { kind: 'asked'; request: FeatureRequest }
		| { kind: 'declined'; request: FeatureRequest };

/**
 * The gate of a feature from its state. Without a state (a standalone server, or one without operator-enabled
 * features) and for a feature no operator controls, what it guards is shown.
 */
export const gateView = (state: FeatureState | null | undefined): GateView => {
	if (!state || state.enabled || !state.operator_controlled) return { kind: 'on' };
	const request = state.request;
	if (request?.status === 'open') return { kind: 'asked', request };
	if (request?.status === 'declined') return { kind: 'declined', request };
	return { kind: 'ask' };
};

const dateText = (iso: string): string => {
	const at = new Date(iso);
	if (Number.isNaN(at.getTime())) return iso;
	return new Intl.DateTimeFormat(intlLocale('en-US'), { dateStyle: 'medium' }).format(at);
};

/** The texts of a gate that is closed: its title, what happened, and the button. */
export const gateLines = (view: GateView): { title: string; detail: string; action: string } => {
	const title = t('Turned on by Procy’s operators');
	switch (view.kind) {
		case 'asked':
			return {
				title,
				detail: view.request.created_by
					? t('Asked on {date} by {name}.', { date: dateText(view.request.created_at), name: view.request.created_by })
					: t('Asked on {date}.', { date: dateText(view.request.created_at) }),
				action: t('Withdraw'),
			};
		case 'declined':
			return {
				title,
				detail: view.request.answer?.trim()
					? t('Procy’s operators declined the request: {answer}', { answer: view.request.answer.trim() })
					: t('Procy’s operators declined the request.'),
				action: t('Ask again'),
			};
		default:
			return { title, detail: t('An administrator can ask for it; the operators are told and answer by email.'), action: t('Ask for it') };
	}
};

// ---- From the server ----

const unwrap = (raw: unknown): unknown => (raw && typeof raw === 'object' && !Array.isArray(raw) && 'data' in raw ? (raw as { data: unknown }).data : raw);

const isRequest = (v: unknown): v is FeatureRequest => {
	const r = v as Partial<FeatureRequest> | null;
	return !!r && typeof r === 'object' && (typeof r.id === 'string' || typeof r.id === 'number') && (r.status === 'open' || r.status === 'declined');
};

/** GET /features, with or without its envelope; entries that aren't features are left out. */
export const featureStatesOf = (raw: unknown): FeatureState[] => {
	const list = unwrap(raw);
	if (!Array.isArray(list)) return [];
	return list.flatMap((v): FeatureState[] => {
		const f = v as Partial<FeatureState> | null;
		if (!f || typeof f !== 'object' || typeof f.key !== 'string' || typeof f.enabled !== 'boolean') return [];
		return [{
			key: f.key,
			enabled: f.enabled,
			operator_controlled: f.operator_controlled === true,
			settings: f.settings && typeof f.settings === 'object' ? f.settings : null,
			request: isRequest(f.request) ? { ...f.request, id: String(f.request.id) } : null,
		}];
	});
};

export const featureOf = (list: FeatureState[], key: FeatureKey): FeatureState | null => list.find(f => f.key === key) ?? null;

/** GET /operator/feature-requests. */
export const featureRequestsOf = (raw: unknown): OperatorFeatureRequest[] => {
	const list = unwrap(raw);
	if (!Array.isArray(list)) return [];
	return list.flatMap((v): OperatorFeatureRequest[] => {
		// The server names the organization `organization`; `organization_id` is taken too.
		const raw = v as (Partial<OperatorFeatureRequest> & { organization?: unknown }) | null;
		const org = raw?.organization_id ?? raw?.organization;
		const r = raw ? { ...raw, organization_id: org } : null;
		if (!r || typeof r.key !== 'string' || typeof org !== 'string' || !org || !isRequest(r)) return [];
		return [{ ...r, id: String(r.id), organization_id: org } as OperatorFeatureRequest];
	});
};

/** The feature a 403 feature_off names, or null for any other error. */
export const featureErrorKey = (err: unknown): string | null => {
	const data = (err as { data?: Record<string, unknown> } | null)?.data;
	if (!data || typeof data !== 'object') return null;
	const first = (Array.isArray(data.errors) ? data.errors[0] : null) as Record<string, unknown> | null;
	const code = first?.code ?? data.code;
	if (code !== FEATURE_OFF) return null;
	const meta = first?.meta as Record<string, unknown> | undefined;
	const key = data.feature ?? first?.feature ?? meta?.feature;
	return typeof key === 'string' ? key : '';
};

// ---- Operator console (English only, as the rest of it) ----

/** The operator console's names of the features. */
export const FEATURE_NAMES: Record<FeatureKey, string> = {
	procy_storage: 'Procy storage', // i18n-ignore
	desktop_recordings: 'Desktop recordings', // i18n-ignore
};

export const featureName = (key: string): string => FEATURE_NAMES[key as FeatureKey] ?? key;

const UNITS: Record<string, number> = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 };

/** "50GB" as bytes (binary units, as the server's config); '' = the server's default (null); undefined when unreadable. */
export const parseLimit = (typed: string): number | null | undefined => {
	const s = typed.trim().toLowerCase().replace(',', '.');
	if (!s) return null;
	const m = /^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb|tb|kib|mib|gib|tib)?$/.exec(s);
	if (!m) return undefined;
	const n = Number(m[1]) * UNITS[(m[2] ?? 'gb').replace('ib', 'b')]!;
	return n >= 1 ? Math.round(n) : undefined;
};

/** A limit as the operator typed it: "50 GB". */
export const limitText = (bytes: number | null | undefined): string => {
	if (bytes === null || bytes === undefined) return 'server default'; // i18n-ignore
	for (const [unit, size] of [['TB', 1024 ** 4], ['GB', 1024 ** 3], ['MB', 1024 ** 2], ['KB', 1024]] as const) {
		if (bytes >= size) return `${Number((bytes / size).toFixed(2))} ${unit}`;
	}
	return `${bytes} B`;
};

/** PUT /operator/organizations/{id}/features/{key}: the limit only for Procy storage (null = the server's default). */
export const operatorFeatureInput = (key: string, enabled: boolean, limit: number | null): { enabled: boolean; limit_bytes?: number | null } =>
	(key === 'procy_storage' ? { enabled, limit_bytes: limit } : { enabled });

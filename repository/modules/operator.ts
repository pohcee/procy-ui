import { HttpFactory } from '~/repository/factory';
import { parseMembers, type OrgMember } from '~/utils/membership';
import { parseDeletion, parseDeletions, parseSignups, type OrgDeletion, type SignupRow } from '~/utils/signup';
import type { OrgUsageRow, UsageReport } from '~/utils/usage';
import type { CostRates, FixedCost } from '~/utils/usageCosts';
import {
	parseActivity, parseConsoleInvitation, parseConsoleInvitations, parseConsoleMembers, parseConsoleOrgs, parseOrgDevices,
	parseOverview, parseStatsReport,
	type ActivityKind, type ActivityPage, type ConsoleInvitation, type ConsoleMember, type ConsoleOrg, type OrgDevices,
	type OrgStatsReport, type Overview, type StatsRange,
} from '~/utils/operatorConsole';
import {
	operatorActivityParams, parseConnectionPage, parsePortUse, parseCrossOrg, parseOpenTunnels, parseOperatorSummary,
	type ConnectionPage, type CrossOrgSource, type OpenTunnel, type OperatorActivityFilters, type OperatorTunnelSummary, type PortUse,
} from '~/utils/tunnelActivity';
import {
	parseServerDetail, parseServerDevices, parseServerList,
	type ServerDetail, type ServerDevicePage, type ServerList,
} from '~/utils/servers';
import type { FeatureState, OperatorFeatureRequest } from '~/types';
import { featureRequestsOf, featureStatesOf } from '~/utils/features';

/** An organization as platform operators see it (GET /operator/organizations). */
export interface Organization {
	id: string;
	name: string;
	status: 'active' | 'suspended' | string;
	created_at: string;
	device_count: number;
	/** null: unlimited */
	device_limit: number | null;
	user_count: number;
	/** Members must sign in with a provider (Postgres servers with [oidc]). */
	require_oidc?: boolean;
	/** Its public ports setting: a mode, or { mode, effective } (utils/operatorConsole.ts orgPublicPorts). */
	public_ports?: unknown;
	public_ports_effective?: unknown;
}

/** A created administrator; the password is shown once. */
export interface OrganizationAdmin {
	organization: string;
	username: string;
	password?: string;
	password_expired: boolean;
	new_account?: boolean;
	/** An existing account was invited: an administrator once it accepts. */
	pending?: boolean;
	/** An existing account that is an administrator at once (the operator adding itself). */
	joined?: boolean;
	/** The new account has no password: it signs in with a provider. */
	no_password?: boolean;
}

export interface OperatorUsage {
	from: string;
	to: string;
	sort?: string;
	organizations: OrgUsageRow[];
	/** The rates of the cost estimates ([metering]); absent from servers without the estimates. */
	rates?: CostRates | null;
	/** Costs per month that are not any organization's. */
	fixed_costs?: FixedCost[] | null;
}

const node = (id: string) => `/api/v1/operator/nodes/${encodeURIComponent(id)}`;
const org = (id: string) => `/api/v1/operator/organizations/${encodeURIComponent(id)}`;
const query = (params: Record<string, string | undefined>) => {
	const q = new URLSearchParams();
	for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
	const s = q.toString();
	return s ? `?${s}` : '';
};

/** Platform operator API (capability `operator`). */
class OperatorModule extends HttpFactory {
	async list(): Promise<Organization[]> {
		const res = await this.call<{ data: Organization[] }>('GET', '/api/v1/operator/organizations');
		return res?.data ?? [];
	}

	async get(id: string): Promise<Organization> {
		return (await this.call<{ data: Organization }>('GET', org(id))).data;
	}

	async create(body: { id: string; name?: string; device_limit?: number | null }): Promise<Organization> {
		return (await this.call<{ data: Organization }>('POST', '/api/v1/operator/organizations', body)).data;
	}

	async suspend(id: string): Promise<Organization> {
		return (await this.call<{ data: Organization }>('POST', `${org(id)}/suspend`)).data;
	}

	async activate(id: string): Promise<Organization> {
		return (await this.call<{ data: Organization }>('POST', `${org(id)}/activate`)).data;
	}

	async setDeviceLimit(id: string, deviceLimit: number | null): Promise<Organization> {
		return (await this.call<{ data: Organization }>('PUT', `${org(id)}/device-limit`, { device_limit: deviceLimit })).data;
	}

	/** PUT …/sign-in { require_oidc } → the organization. */
	async setSignIn(id: string, requireOidc: boolean): Promise<Organization> {
		return (await this.call<{ data: Organization }>('PUT', `${org(id)}/sign-in`, { require_oidc: requireOidc })).data;
	}

	/** POST …/admins; `reason` (optional) is shown to the organization's administrators when the login is an operator. */
	async addAdmin(id: string, body: { username: string; two_fa_send_to?: string; reason?: string }): Promise<OrganizationAdmin> {
		return (await this.call<{ data: OrganizationAdmin }>('POST', `${org(id)}/admins`, body)).data;
	}

	/** The organization's members, with their groups and how many organizations each belongs to. */
	async members(id: string): Promise<OrgMember[]> {
		return parseMembers(await this.call<unknown>('GET', `${org(id)}/members`));
	}

	async orgUsage(id: string, params: { from?: string; to?: string; granularity?: 'hour' | 'day' | 'month' }): Promise<UsageReport> {
		return (await this.call<{ data: UsageReport }>('GET', `${org(id)}/usage${query(params)}`)).data;
	}

	// ---- Operator console (read-only metadata, except the invitation resend/revoke) ----

	/** GET /operator/overview: tiles, the attention list and 30 days of platform series. */
	async overview(): Promise<Overview> {
		return parseOverview(await this.call<unknown>('GET', '/api/v1/operator/overview'));
	}

	/** GET /operator/organizations?stats=…: the list with each organization's stats (and billing with [billing]). */
	async listWithStats(range: StatsRange = '30d'): Promise<ConsoleOrg[]> {
		return parseConsoleOrgs(await this.call<unknown>('GET', `/api/v1/operator/organizations${query({ stats: range })}`));
	}

	/** GET …/stats?from&to&granularity: zero-filled periods with in/out/devices. */
	async orgStats(id: string, params: { from: string; to: string; granularity: 'hour' | 'day' }): Promise<OrgStatsReport> {
		return parseStatsReport(await this.call<unknown>('GET', `${org(id)}/stats${query(params)}`));
	}

	/** GET …/devices: the devices counted for the limit (metadata only). */
	async orgDevices(id: string): Promise<OrgDevices> {
		return parseOrgDevices(await this.call<unknown>('GET', `${org(id)}/devices`));
	}

	/** GET …/members with sign-in details (has_password, oidc_linked, two_fa, last_login_at). */
	async consoleMembers(id: string): Promise<ConsoleMember[]> {
		return parseConsoleMembers(await this.call<unknown>('GET', `${org(id)}/members`));
	}

	/** GET /operator/invitations[?organization]: pending invitations, newest first. */
	async invitations(organization?: string): Promise<ConsoleInvitation[]> {
		return parseConsoleInvitations(await this.call<unknown>('GET', `/api/v1/operator/invitations${query({ organization })}`));
	}

	/** Renews a pending invitation (no email is sent); returns it, or null when the response has none. */
	async resendInvitation(id: string, username: string): Promise<ConsoleInvitation | null> {
		return parseConsoleInvitation(await this.call<unknown>('POST', `${org(id)}/invitations/${encodeURIComponent(username)}/resend`));
	}

	/** DELETE …/admins/{username}: never the last administrator (409). Servers with capability `operator_members`. */
	async removeAdmin(id: string, username: string): Promise<void> {
		await this.call<unknown>('DELETE', `${org(id)}/admins/${encodeURIComponent(username)}`);
	}

	async revokeInvitation(id: string, username: string): Promise<void> {
		await this.call<unknown>('DELETE', `${org(id)}/invitations/${encodeURIComponent(username)}`);
	}

	/** GET …/activity?kind&limit&before: audit metadata, newest first, with a cursor for more. */
	async activity(id: string, params: { kind?: ActivityKind; limit?: number; before?: string | null } = {}): Promise<ActivityPage> {
		return parseActivity(await this.call<unknown>('GET', `${org(id)}/activity${query({
			kind: params.kind ?? 'all',
			limit: params.limit ? String(params.limit) : undefined,
			before: params.before ?? undefined,
		})}`));
	}

	// ---- Servers (cluster nodes; Postgres servers) ----

	/** GET /operator/nodes?days: every node with its status, devices online and traffic, live first. */
	async nodes(days: number): Promise<ServerList> {
		return parseServerList(await this.call<unknown>('GET', `/api/v1/operator/nodes${query({ days: String(days) })}`), days);
	}

	/** GET /operator/nodes/{id}?days: the node, its daily traffic and connects, organizations and latest events. */
	async node(id: string, days: number): Promise<ServerDetail> {
		return parseServerDetail(await this.call<unknown>('GET', `${node(id)}${query({ days: String(days) })}`), days);
	}

	/** GET /operator/nodes/{id}/devices?page[limit]&page[offset]: the devices with a live session on the node. */
	async nodeDevices(id: string, params: { limit: number; offset: number }): Promise<ServerDevicePage> {
		return parseServerDevices(await this.call<unknown>('GET', `${node(id)}/devices${query({
			'page[limit]': String(params.limit),
			'page[offset]': String(params.offset),
		})}`), params.offset);
	}

	// ---- Tunnel activity (clusters with capability `tunnel_activity`) ----

	/** GET /operator/tunnel-activity?org&node&client_id&status&state&source_ip&limit&offset, newest first. */
	async tunnelActivity(filters: Partial<OperatorActivityFilters>, params: { limit: number; offset: number }): Promise<ConnectionPage> {
		return parseConnectionPage(await this.call<unknown>('GET', `/api/v1/operator/tunnel-activity${query(operatorActivityParams(filters, params.limit, params.offset))}`));
	}

	/** GET /operator/tunnel-activity/summary?days (1–30): totals, per organization and per server. */
	async tunnelSummary(days: number): Promise<OperatorTunnelSummary> {
		return parseOperatorSummary(await this.call<unknown>('GET', `/api/v1/operator/tunnel-activity/summary${query({ days: String(days) })}`), days);
	}

	/** GET /operator/tunnel-activity/cross-org?days (1–30): addresses that reached one organization's tunnels but signed in only to others. */
	async tunnelCrossOrg(days: number): Promise<CrossOrgSource[]> {
		return parseCrossOrg(await this.call<unknown>('GET', `/api/v1/operator/tunnel-activity/cross-org${query({ days: String(days) })}`));
	}

	/** GET /operator/port-use?limit: which public ports organizations open and use. Older servers answer 404. */
	async portUse(limit = 200): Promise<PortUse[]> {
		return parsePortUse(await this.call<unknown>('GET', `/api/v1/operator/port-use${query({ limit: String(limit) })}`));
	}

	/** GET /operator/tunnel-activity/open-tunnels: tunnels without an ACL on connected devices. */
	async openTunnels(): Promise<OpenTunnel[]> {
		return parseOpenTunnels(await this.call<unknown>('GET', '/api/v1/operator/tunnel-activity/open-tunnels'));
	}

	// ---- Signups and deletions (servers with [signup] enabled) ----

	/** GET /operator/signups?status&limit, newest first. */
	async signups(params: { status?: string; limit?: number } = {}): Promise<SignupRow[]> {
		return parseSignups(await this.call<unknown>('GET', `/api/v1/operator/signups${query({ status: params.status, limit: params.limit ? String(params.limit) : undefined })}`));
	}

	async approveSignup(id: string): Promise<void> {
		await this.call<unknown>('POST', `/api/v1/operator/signups/${encodeURIComponent(id)}/approve`);
	}

	async denySignup(id: string, reason?: string): Promise<void> {
		await this.call<unknown>('POST', `/api/v1/operator/signups/${encodeURIComponent(id)}/deny`, reason ? { reason } : {});
	}

	/** GET /operator/deletions?state&limit, newest first. */
	async deletions(params: { state?: string; limit?: number } = {}): Promise<OrgDeletion[]> {
		return parseDeletions(await this.call<unknown>('GET', `/api/v1/operator/deletions${query({ state: params.state, limit: params.limit ? String(params.limit) : undefined })}`));
	}

	/** DELETE …/deletion: cancels a pending deletion (the organization gets its previous status back). */
	async cancelDeletion(id: string): Promise<OrgDeletion | null> {
		return parseDeletion(await this.call<unknown>('DELETE', `${org(id)}/deletion`));
	}

	/** Ends the hold and deletes the organization at once. Irreversible. */
	async expediteDeletion(id: string): Promise<void> {
		await this.call<unknown>('POST', `${org(id)}/deletion/expedite`);
	}

	/** GET …/export: the organization's configuration without secrets. Each one is in the audit log. */
	async exportOrg(id: string): Promise<unknown> {
		return (await this.call<{ data?: unknown }>('GET', `${org(id)}/export`, undefined, { retry: false }))?.data ?? null;
	}

	/** Every organization's totals for a month (YYYY-MM), heaviest first. */
	async usage(month?: string): Promise<OperatorUsage> {
		return (await this.call<{ data: OperatorUsage }>('GET', `/api/v1/operator/usage${query({ month })}`)).data;
	}

	// ---- Operator-enabled features (Procy storage, desktop recordings) ----

	/** GET …/features: the organization's operator-enabled features, with its open or declined requests. */
	async orgFeatures(id: string): Promise<FeatureState[]> {
		return featureStatesOf(await this.call<unknown>('GET', `${org(id)}/features`));
	}

	/** PUT …/features/{key} { enabled, limit_bytes? }: also closes an open request as approved. */
	async setOrgFeature(id: string, key: string, body: { enabled: boolean; limit_bytes?: number | null }): Promise<void> {
		await this.call('PUT', `${org(id)}/features/${encodeURIComponent(key)}`, body);
	}

	/** GET /operator/feature-requests?status=open: the organizations' requests, oldest first as the server sends them. */
	async featureRequests(status: 'open' | '' = 'open'): Promise<OperatorFeatureRequest[]> {
		return featureRequestsOf(await this.call<unknown>('GET', `/api/v1/operator/feature-requests${query({ status })}`));
	}

	/** POST /operator/feature-requests/{id}/decline { answer }: the organization's administrators are emailed the answer. */
	async declineFeatureRequest(id: string, answer: string): Promise<void> {
		await this.call('POST', `/api/v1/operator/feature-requests/${encodeURIComponent(id)}/decline`, { answer });
	}
}

export default OperatorModule;

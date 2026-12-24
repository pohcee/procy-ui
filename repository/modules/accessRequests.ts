import { HttpFactory, HttpMethod } from '~/repository/factory';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	parseClosedPublicTunnels, parseDevices, parseDoorsInto, parseHeld, parseKindChoices, parsePolicies, parsePolicy, parseRequest, parseRequests,
	type AccessDevice, type AccessKind, type AccessPolicy, type AccessRequest, type ClosedPublicTunnel, type DoorInto, type HeldDevice,
	type KindChoice, type RecordedKind,
} from '~/utils/accessRequests';

const isObjectWithData = (v: unknown): v is { data: unknown } => !!v && typeof v === 'object' && 'data' in v;

const noFeature = () => Object.assign(new Error('This server doesn’t have access requests'), { status: 404 });

/**
 * Access requests (pohcee/procy#46). Every route answers 404 on an older server. Approving and denying take the
 * signed-in session: the server refuses API tokens there.
 */
class AccessRequestsModule extends HttpFactory {
	private RESOURCE = '/api/v1/access-requests';

	private one(id: string) {
		return `${this.RESOURCE}/${encodeURIComponent(id)}`;
	}

	private request(raw: unknown): AccessRequest {
		const r = parseRequest(raw);
		if (!r) throw noFeature();
		return r;
	}

	/**
	 * The client groups that need approved requests, or null on a server without the feature (404, or an answer that
	 * is no list). One try: the pages work without an answer.
	 */
	async policies(): Promise<AccessPolicy[] | null> {
		try {
			return parsePolicies(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/policies`, undefined, { retry: false, timeout: 10_000 }));
		}
		catch (e) {
			if (httpStatusOf(e) === 404) return null;
			throw e;
		}
	}

	/**
	 * Turns the setting on, or changes it. The answer names the public ports the server closed on the group's devices,
	 * and the tunnels between devices into devices that need approval, which keep working.
	 */
	async savePolicy(groupId: string, body: { approver_group: string; max_minutes: number; recorded_terminal_only?: boolean; recorded_kind?: RecordedKind }): Promise<{ policy: AccessPolicy | null; closedPublicTunnels: ClosedPublicTunnel[]; doorsIntoDevices: DoorInto[] }> {
		const raw = await this.call<{ data?: { policy?: unknown; closed_public_tunnels?: unknown; doors_into_devices?: unknown } }>(HttpMethod.PUT, `${this.RESOURCE}/policies/${encodeURIComponent(groupId)}`, body);
		return {
			policy: parsePolicy(raw?.data?.policy),
			closedPublicTunnels: parseClosedPublicTunnels(raw?.data?.closed_public_tunnels),
			doorsIntoDevices: parseDoorsInto(raw?.data?.doors_into_devices),
		};
	}

	/**
	 * The kinds of approval and whether they can be chosen now, with the reason, or null on a server without them
	 * (404, or an answer that is no list). One try: the pages work without an answer, and the server decides.
	 */
	async kinds(): Promise<KindChoice[] | null> {
		try {
			return parseKindChoices(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/kinds`, undefined, { retry: false, timeout: 10_000 }));
		}
		catch (e) {
			if (httpStatusOf(e) === 404) return null;
			throw e;
		}
	}

	/**
	 * The tunnels between devices into devices that need approval (administrators), or null on a server without them
	 * or for someone else (404, 403). One try: the pages work without an answer.
	 */
	async doorsInto(): Promise<DoorInto[] | null> {
		try {
			const raw = await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/doors`, undefined, { retry: false, timeout: 10_000 });
			const list = isObjectWithData(raw) ? raw.data : raw;
			return Array.isArray(list) ? parseDoorsInto(list) : null;
		}
		catch (e) {
			const status = httpStatusOf(e);
			if (status === 404 || status === 403) return null;
			throw e;
		}
	}

	/**
	 * The devices that no longer match a group that needs approval and are still held in it (administrators), or null
	 * on a server without them or for someone else (404, 403). One try: the pages work without an answer.
	 */
	async held(): Promise<HeldDevice[] | null> {
		try {
			return parseHeld(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/held`, undefined, { retry: false, timeout: 10_000 }));
		}
		catch (e) {
			const status = httpStatusOf(e);
			if (status === 404 || status === 403) return null;
			throw e;
		}
	}

	/** Releases a held device from a group (administrators): it then needs approval only while it matches the group. */
	async release(groupId: string, clientId: string): Promise<void> {
		await this.call(HttpMethod.POST, `${this.RESOURCE}/held/${encodeURIComponent(groupId)}/${encodeURIComponent(clientId)}/release`, {});
	}

	async deletePolicy(groupId: string): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.RESOURCE}/policies/${encodeURIComponent(groupId)}`);
	}

	/** The devices this user sees that need approval, with the user's running approval. */
	async devices(): Promise<AccessDevice[]> {
		const list = parseDevices(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/devices`));
		if (!list) throw noFeature();
		return list;
	}

	async list(state: 'pending' | 'active' | 'all' = 'all'): Promise<AccessRequest[]> {
		const list = parseRequests(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}?${new URLSearchParams({ state })}`));
		if (!list) throw noFeature();
		return list;
	}

	async get(id: string): Promise<AccessRequest> {
		return this.request(await this.call<unknown>(HttpMethod.GET, this.one(id)));
	}

	async create(body: { client_id: string; service: { host: string; port: number } | null; reason: string; minutes: number; kind?: AccessKind }): Promise<AccessRequest> {
		return this.request(await this.call<unknown>(HttpMethod.POST, this.RESOURCE, body));
	}

	/** details_hash: for an agent's request, the hash of the details the page showed (the server needs it). */
	async approve(id: string, body: { minutes?: number; comment?: string; kind?: AccessKind; details_hash?: string } = {}): Promise<AccessRequest | null> {
		return parseRequest(await this.call<unknown>(HttpMethod.POST, `${this.one(id)}/approve`, body));
	}

	async deny(id: string, body: { comment?: string } = {}): Promise<AccessRequest | null> {
		return parseRequest(await this.call<unknown>(HttpMethod.POST, `${this.one(id)}/deny`, body));
	}

	/** Cancels a pending request, or ends a running approval (the requester, or an approver who revokes it). */
	async end(id: string): Promise<AccessRequest | null> {
		return parseRequest(await this.call<unknown>(HttpMethod.POST, `${this.one(id)}/end`, {}));
	}
}

export default AccessRequestsModule;

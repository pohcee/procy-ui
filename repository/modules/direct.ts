import { HttpFactory, HttpMethod } from '~/repository/factory';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	parseCheck, parseDirectDevice, parseDirectDevices, parseDirectStatus, parseOrgDirect,
	type DirectCheck, type DirectDevice, type DirectDeviceInput, type DirectKey, type DirectOutlook, type OrgDirect, type Path,
} from '~/utils/direct';
import type { ApplicationRequest } from '~/utils/directApplication';

const unexpected = () => Object.assign(new Error('This server doesn’t answer for direct connections'), { status: 404 });

/** Direct connections (the capability direct_connections). */
class DirectModule extends HttpFactory {
	private device(id: string, sub = '') {
		return `/api/v1/clients/${encodeURIComponent(id)}/direct${sub}`;
	}

	private read(raw: unknown): DirectDevice {
		const d = parseDirectDevice((raw as { data?: unknown } | null)?.data);
		if (!d) throw unexpected();
		return d;
	}

	/** The devices with a tunnel from web pages or a forwarded port that the user may see. */
	async list(): Promise<DirectDevice[]> {
		const list = parseDirectDevices(await this.call<unknown>(HttpMethod.GET, '/api/v1/direct-tunnels'));
		if (!list) throw unexpected();
		return list;
	}

	/** What to expect of the devices that use direct connections, by ID; none from a server that doesn't say it. */
	async status(): Promise<Record<string, DirectOutlook>> {
		try {
			return parseDirectStatus(await this.call<unknown>(HttpMethod.GET, '/api/v1/direct-status'));
		}
		catch (e) {
			if (httpStatusOf(e) === 404) return {};
			throw e;
		}
	}

	async get(id: string): Promise<DirectDevice> {
		return this.read(await this.call<unknown>(HttpMethod.GET, this.device(id)));
	}

	/** What is left out of `input` stays. */
	async set(id: string, input: DirectDeviceInput): Promise<DirectDevice> {
		return this.read(await this.call<unknown>(HttpMethod.PUT, this.device(id), input));
	}

	/** Checks the device now, which takes some seconds. */
	async check(id: string): Promise<DirectCheck> {
		return parseCheck((await this.call<{ data?: unknown }>(HttpMethod.POST, this.device(id, '/check')))?.data);
	}

	/** Brings the offers of this browser to the device (administrators): see utils/directTest.ts. */
	async test(id: string, ...offers: string[]): Promise<{ answers: string[]; code: string }> {
		try {
			const data = (await this.call<{ data?: { answers?: unknown; code?: unknown } }>(HttpMethod.POST, this.device(id, '/test'), { offers }))?.data;
			return {
				answers: Array.isArray(data?.answers) ? data.answers.filter((a): a is string => typeof a === 'string') : [],
				code: typeof data?.code === 'string' ? data.code : '',
			};
		}
		catch (e) {
			if (httpStatusOf(e) === 429) return { answers: [], code: 'rate_limited' };
			throw e;
		}
	}

	/** The organization's setting (administrators). */
	async organization(): Promise<OrgDirect> {
		const setting = parseOrgDirect(await this.call<unknown>(HttpMethod.GET, '/api/v1/organization/direct'));
		if (!setting) throw unexpected();
		return setting;
	}

	/** Replaces the keys and pages, and the path if it is given. */
	async setOrganization(input: { keys: DirectKey[]; origins: string[]; procyPath?: Path }): Promise<OrgDirect> {
		const { keys, origins, procyPath } = input;
		const setting = parseOrgDirect(await this.call<unknown>(HttpMethod.PUT, '/api/v1/organization/direct', { keys, origins, ...(procyPath ? { procy_path: procyPath } : {}) }));
		if (!setting) throw unexpected();
		return setting;
	}

	private async applications(method: HttpMethod, id: string, body?: object): Promise<OrgDirect> {
		const setting = parseOrgDirect(await this.call<unknown>(method, `/api/v1/organization/direct/applications${id ? `/${encodeURIComponent(id)}` : ''}`, body));
		if (!setting) throw unexpected();
		return setting;
	}

	/** Lets an application set up its tunnels; one with the same ID is replaced. */
	approveApplication(a: ApplicationRequest): Promise<OrgDirect> {
		const { id, name, keys, origins, targets, path } = a;
		return this.applications(HttpMethod.POST, '', { id, name, keys, origins, targets, path });
	}

	turnApplication(id: string, enabled: boolean): Promise<OrgDirect> {
		return this.applications(HttpMethod.PUT, id, { enabled });
	}

	/** With its tunnels. */
	removeApplication(id: string): Promise<OrgDirect> {
		return this.applications(HttpMethod.DELETE, id);
	}
}

export default DirectModule;

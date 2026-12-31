import { HttpFactory, HttpMethod } from '~/repository/factory';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	parseCheck, parseDirectDevice, parseDirectDevices, parseOrgDirect, type DirectCheck, type DirectDevice, type DirectDeviceInput, type DirectKey, type OrgDirect, type Path,
} from '~/utils/direct';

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

	/** Brings the offer of this browser to the device (administrators): see utils/directTest.ts. */
	async test(id: string, offer: string): Promise<{ answers: string[]; code: string }> {
		try {
			const data = (await this.call<{ data?: { answers?: unknown; code?: unknown } }>(HttpMethod.POST, this.device(id, '/test'), { offers: [offer] }))?.data;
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
}

export default DirectModule;

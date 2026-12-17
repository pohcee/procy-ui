import { HttpFactory, HttpMethod, type CallOptions } from '~/repository/factory';
import type { Drive } from '~/types';

/** Drives that are mapped now (capability `drives`, permission `tunnels`). */
class DrivesModule extends HttpFactory {
	/** Those of all devices the user has access to. */
	async all(options?: CallOptions): Promise<Drive[]> {
		const response = await this.call<{ data: Drive[] | null }>(HttpMethod.GET, '/api/v1/drives', undefined, options);
		return response?.data ?? [];
	}

	async ofDevice(clientId: string, options?: CallOptions): Promise<Drive[]> {
		const response = await this.call<{ data: Drive[] | null }>(HttpMethod.GET, this.base(clientId), undefined, options);
		return response?.data ?? [];
	}

	/** The user's own drives, or any as an administrator. */
	async disconnect(clientId: string, id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.base(clientId)}/${encodeURIComponent(id)}`);
	}

	private base(clientId: string) {
		return `/api/v1/clients/${encodeURIComponent(clientId)}/drives`;
	}
}

export default DrivesModule;

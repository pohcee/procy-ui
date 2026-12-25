import { HttpFactory, HttpMethod, type CallOptions } from '~/repository/factory';
import type {
	DeviceStorage, StorageCheck, StorageCopy, StorageCopyInput, StorageDrive, StorageDriveInput, StorageLocation, StorageLocationInput,
	StorageOverview,
} from '~/types';

/**
 * Cloud storage (capability `storage`): the organization's storage locations (buckets), and each device's copies and
 * cloud drives. File contents never pass through Procy: the device works with the bucket itself.
 */
class StorageModule extends HttpFactory {
	// ---- Storage locations: everyone reads, administrators with the vault permission change them ----

	async locations(options?: CallOptions): Promise<StorageLocation[]> {
		const response = await this.call<{ data: StorageLocation[] | null }>(HttpMethod.GET, '/api/v1/storage/locations', undefined, options);
		return response?.data ?? [];
	}

	async createLocation(input: StorageLocationInput): Promise<StorageLocation> {
		return (await this.call<{ data: StorageLocation }>(HttpMethod.POST, '/api/v1/storage/locations', input)).data;
	}

	async updateLocation(id: string, input: StorageLocationInput): Promise<StorageLocation> {
		return (await this.call<{ data: StorageLocation }>(HttpMethod.PUT, this.location(id), input)).data;
	}

	/** Refused (409) while a copy or cloud drive uses it; the error lists them. */
	async deleteLocation(id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.location(id));
	}

	/** Lists one object and writes and deletes a 1-byte one under the folder, with the stored key. */
	async checkLocation(id: string): Promise<StorageCheck> {
		return (await this.call<{ data: StorageCheck }>(HttpMethod.POST, `${this.location(id)}/check`)).data;
	}

	// ---- Everything, for the Tunnels page ----

	async overview(options?: CallOptions): Promise<StorageOverview> {
		const response = await this.call<{ data: Partial<StorageOverview> | null }>(HttpMethod.GET, '/api/v1/storage', undefined, options);
		return { locations: response?.data?.locations ?? [], copies: response?.data?.copies ?? [], drives: response?.data?.drives ?? [] };
	}

	// ---- One device ----

	async ofDevice(clientId: string, options?: CallOptions): Promise<DeviceStorage> {
		const response = await this.call<{ data: Partial<DeviceStorage> | null }>(HttpMethod.GET, this.device(clientId), undefined, options);
		const data = response?.data;
		return { device: data?.device ?? { supported: false }, copies: data?.copies ?? [], drives: data?.drives ?? [] };
	}

	async createCopy(clientId: string, input: StorageCopyInput): Promise<StorageCopy> {
		return (await this.call<{ data: StorageCopy }>(HttpMethod.POST, `${this.device(clientId)}/copies`, input)).data;
	}

	async updateCopy(clientId: string, id: string, input: StorageCopyInput & { paused?: boolean }): Promise<StorageCopy> {
		return (await this.call<{ data: StorageCopy }>(HttpMethod.PUT, this.copy(clientId, id), input)).data;
	}

	/** Stops the copy; nothing is deleted in the bucket or on the device. */
	async deleteCopy(clientId: string, id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.copy(clientId, id));
	}

	/** run: now; pause and resume; continue: a run held by the safety check goes on. */
	async copyAction(clientId: string, id: string, action: 'run' | 'pause' | 'resume' | 'continue'): Promise<void> {
		await this.call(HttpMethod.POST, `${this.copy(clientId, id)}/${action}`);
	}

	async createDrive(clientId: string, input: StorageDriveInput): Promise<StorageDrive> {
		return (await this.call<{ data: StorageDrive }>(HttpMethod.POST, `${this.device(clientId)}/drives`, input)).data;
	}

	async updateDrive(clientId: string, id: string, input: StorageDriveInput): Promise<StorageDrive> {
		return (await this.call<{ data: StorageDrive }>(HttpMethod.PUT, this.drive(clientId, id), input)).data;
	}

	/** The device unmounts it once every waiting file is uploaded. */
	async deleteDrive(clientId: string, id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.drive(clientId, id));
	}

	private location(id: string) {
		return `/api/v1/storage/locations/${encodeURIComponent(id)}`;
	}

	private device(clientId: string) {
		return `/api/v1/clients/${encodeURIComponent(clientId)}/storage`;
	}

	private copy(clientId: string, id: string) {
		return `${this.device(clientId)}/copies/${encodeURIComponent(id)}`;
	}

	private drive(clientId: string, id: string) {
		return `${this.device(clientId)}/drives/${encodeURIComponent(id)}`;
	}
}

export default StorageModule;

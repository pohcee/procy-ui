import { HttpFactory, HttpMethod } from '~/repository/factory';
import {
	parseDeviceSettings, parseProfile, parseProfiles, type DeviceProfile, type DeviceProfileInput, type DeviceSettings, type DeviceSettingsView,
} from '~/utils/deviceProfiles';

const noAnswer = () => Object.assign(new Error('The server sent no device settings'), { status: 502 });
const dataOf = (raw: unknown): unknown => (raw as { data?: unknown } | null)?.data;

/** Device profiles (administrators) and a device's settings. Only servers with the `device_profiles` capability have them. */
class DeviceProfilesModule extends HttpFactory {
	private RESOURCE = '/api/v1/device-profiles';

	private one(id: string) {
		return `${this.RESOURCE}/${encodeURIComponent(id)}`;
	}

	private settingsOf(clientId: string) {
		return `/api/v1/clients/${encodeURIComponent(clientId)}/settings`;
	}

	private read(raw: unknown): DeviceProfile {
		const profile = parseProfile(dataOf(raw));
		if (!profile) throw noAnswer();
		return profile;
	}

	private readAll(raw: unknown): DeviceProfile[] {
		const profiles = parseProfiles(raw);
		if (!profiles) throw noAnswer();
		return profiles;
	}

	private readSettings(raw: unknown): DeviceSettingsView {
		const view = parseDeviceSettings(dataOf(raw));
		if (!view) throw noAnswer();
		return view;
	}

	/** Every profile, in the order in which they count. */
	async list(): Promise<DeviceProfile[]> {
		return this.readAll(await this.call<unknown>(HttpMethod.GET, this.RESOURCE));
	}

	/** One profile, with the devices it is for and how their settings are. */
	async get(id: string): Promise<DeviceProfile> {
		return this.read(await this.call<unknown>(HttpMethod.GET, this.one(id)));
	}

	async create(profile: DeviceProfileInput): Promise<DeviceProfile> {
		return this.read(await this.call<unknown>(HttpMethod.POST, this.RESOURCE, profile));
	}

	/** Replaces the whole profile. */
	async update(id: string, profile: DeviceProfileInput): Promise<DeviceProfile> {
		return this.read(await this.call<unknown>(HttpMethod.PUT, this.one(id), profile));
	}

	async delete(id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.one(id));
	}

	/** Puts the profiles in the order of `ids`, which must be all of them (else 409 `order_changed`). */
	async setOrder(ids: string[]): Promise<DeviceProfile[]> {
		return this.readAll(await this.call<unknown>(HttpMethod.PUT, `${this.RESOURCE}-order`, { ids }));
	}

	/** A device's settings, where each comes from, and whether the device runs with them. */
	async deviceSettings(clientId: string): Promise<DeviceSettingsView> {
		return this.readSettings(await this.call<unknown>(HttpMethod.GET, this.settingsOf(clientId)));
	}

	/** Replaces the device's own settings; `{}` removes them. */
	async saveDeviceSettings(clientId: string, own: DeviceSettings): Promise<DeviceSettingsView> {
		return this.readSettings(await this.call<unknown>(HttpMethod.PUT, this.settingsOf(clientId), own));
	}
}

export default DeviceProfilesModule;

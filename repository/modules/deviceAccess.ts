import { HttpFactory, HttpMethod } from '~/repository/factory';
import { ownListPayload, parseDeviceAccess, type DeviceAccess } from '~/utils/deviceAccess';

const noAnswer = () => Object.assign(new Error('The server sent no access information for this device'), { status: 502 });

/**
 * Who can reach a device, and the device's place in device groups (pohcee/procy#107). `access`, `addToGroup` and
 * `removeFromGroup` need the server's `device_access` capability; the device's own list (`setOwnList`) is older.
 */
class DeviceAccessModule extends HttpFactory {
	/** Who can reach the device and why; for others than administrators, only what concerns their own user groups. */
	async access(clientId: string): Promise<DeviceAccess> {
		const raw = await this.call<unknown>(HttpMethod.GET, `/api/v1/clients/${encodeURIComponent(clientId)}/access`);
		const access = parseDeviceAccess(raw);
		if (!access) throw noAnswer();
		return access;
	}

	/** Replaces the device's own list of allowed user groups (administrators). */
	async setOwnList(clientId: string, userGroups: string[]): Promise<void> {
		await this.call(HttpMethod.POST, `/api/v1/clients/${encodeURIComponent(clientId)}/acl`, ownListPayload(userGroups));
	}

	/** Puts the device on a device-list group (409 `group_has_rules` for a group with other rules). */
	async addToGroup(groupId: string, clientId: string): Promise<void> {
		await this.call(HttpMethod.POST, `/api/v1/client-groups/${encodeURIComponent(groupId)}/clients`, { client_id: clientId });
	}

	/** Takes the device off a device-list group. */
	async removeFromGroup(groupId: string, clientId: string): Promise<void> {
		await this.call(HttpMethod.DELETE, `/api/v1/client-groups/${encodeURIComponent(groupId)}/clients/${encodeURIComponent(clientId)}`);
	}
}

export default DeviceAccessModule;

import { HttpFactory, HttpMethod, type CallOptions } from '~/repository/factory';
import type { Client, ClientGroup, ClientsResponse, User, UserListResponse } from '~/types';

/**
 * Device groups and user groups together (servers with `capabilities.device_access`): the preview of a device group's
 * rules, what a user group reaches, and setting a user group's members and device groups.
 */

/** One rule's result for one device. */
export interface RuleResult {
	rule: string;
	/** The label key, for label rules. */
	key: string;
	/** `and` / `or` for tag rules, '' otherwise. */
	operator: string;
	patterns: string[];
	/** The device's values for the rule. */
	values: string[] | null;
	matched: boolean;
	matched_values: string[] | null;
}

export interface PreviewDevice {
	id: string;
	name: string;
	hostname: string;
	connection_state: string;
	rules: RuleResult[] | null;
}

export interface GroupPreview {
	total: number;
	connected: number;
	clients: PreviewDevice[] | null;
	truncated: boolean;
	/** Current members of the edited group that the new rules drop. */
	leaving: { id: string; name: string }[] | null;
}

export interface UserGroupAccess {
	members: string[] | null;
	client_groups: { id: string; description: string; num_clients: number }[] | null;
	/** Devices whose own list has the group. */
	devices: { id: string; name: string }[] | null;
	/** Distinct devices the group reaches, by either path. */
	num_devices: number;
}

/** The device fields that rule suggestions draw from. */
const RULE_FIELDS = 'id,name,hostname,os,os_family,os_kernel,os_arch,ipv4,ipv6,address,version,client_auth_id,connection_state,tags,labels';

class GroupAccessModule extends HttpFactory {
	/** Which devices the rules match. Invalid rules: 400 with the message a save would give. */
	async preview(params: Record<string, unknown>, groupId?: string, options?: CallOptions): Promise<GroupPreview> {
		const body: Record<string, unknown> = { params };
		if (groupId) body.group_id = groupId;
		const response = await this.call<{ data: GroupPreview }>(HttpMethod.POST, '/api/v1/client-groups/preview', body, options);
		return response.data;
	}

	async userGroupAccess(name: string): Promise<UserGroupAccess> {
		const response = await this.call<{ data: UserGroupAccess }>('GET', `/api/v1/user-groups/${encodeURIComponent(name)}/access`, undefined);
		return response.data;
	}

	/** Sets exactly who is in the group. */
	async setMembers(name: string, users: string[]): Promise<void> {
		await this.call(HttpMethod.PUT, `/api/v1/user-groups/${encodeURIComponent(name)}/members`, { users });
	}

	/** Sets exactly which device groups allow the user group. */
	async setClientGroups(name: string, clientGroups: string[]): Promise<void> {
		await this.call(HttpMethod.PUT, `/api/v1/user-groups/${encodeURIComponent(name)}/client-groups`, { client_groups: clientGroups });
	}

	/** Every device group with its rules, members count and allowed user groups. */
	async allClientGroups(): Promise<ClientGroup[]> {
		const all: ClientGroup[] = [];
		for (let offset = 0; offset < 10000; offset += 500) {
			const response = await this.call<{ data: ClientGroup[]; meta?: { count?: number } }>('GET',
				`/api/v1/client-groups?page[limit]=500&page[offset]=${offset}`
				+ '&fields[client_groups]=id,description,params,allowed_user_groups,num_clients,num_clients_connected', undefined);
			const page = response?.data ?? [];
			all.push(...page);
			if (page.length < 500 || all.length >= (response?.meta?.count ?? 0)) break;
		}
		return all;
	}

	/** Every user of the organization (the server sends them all at once). */
	async allUsers(): Promise<User[]> {
		const response = await this.call<UserListResponse>('GET', '/api/v1/users', undefined);
		return response?.data ?? [];
	}

	/** Every device with the values rules match on, for the device picker and suggestions. */
	async devicesForRules(): Promise<Client[]> {
		const all: Client[] = [];
		for (let offset = 0; offset < 20000; offset += 500) {
			const response = await this.call<ClientsResponse>('GET',
				`/api/v1/clients?sort=name&fields[clients]=${RULE_FIELDS}&page[limit]=500&page[offset]=${offset}`, undefined);
			const page = response?.data ?? [];
			all.push(...page);
			if (page.length < 500 || all.length >= (response?.meta?.count ?? 0)) break;
		}
		return all;
	}
}

export default GroupAccessModule;

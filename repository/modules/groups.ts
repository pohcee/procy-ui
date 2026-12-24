import { HttpFactory, HttpMethod } from '~/repository/factory';
import type { ClientGroup, ClientGroupResponse } from '~/types';

class GroupsModule extends HttpFactory {
	private RESOURCE = '/api/v1/client-groups';

	async listGroups(): Promise<ClientGroupResponse> {
		return this.call<ClientGroupResponse>(
			'GET',
			`${this.RESOURCE}?page[limit]=20&page[offset]=0&fields[client_groups]=id,description,num_clients`, undefined);
	}

	/** Up to `limit` groups including their member ids. */
	async listWithMembers(limit = 500): Promise<ClientGroupResponse> {
		return this.call<ClientGroupResponse>(
			'GET',
			`${this.RESOURCE}?page[limit]=${limit}&page[offset]=0&fields[client_groups]=id,num_clients,client_ids`, undefined);
	}

	async paginate(offset = 0, itemPerPage = 20): Promise<ClientGroupResponse> {
		return this.call<ClientGroupResponse>(
			'GET',
			`${this.RESOURCE}?page[limit]=${itemPerPage}&page[offset]=${offset}&fields[client_groups]=id,description,params,allowed_user_groups,num_clients,num_clients_connected`, undefined);
	}

	async create(payload: Partial<ClientGroup>): Promise<void> {
		return this.call(
			HttpMethod.POST,
			`${this.RESOURCE}`,
			payload,
		);
	}

	async show(group_id: string): Promise<{ data: ClientGroup }> {
		return this.call(
			'GET',
			`${this.RESOURCE}/${group_id}`,
			undefined,
		);
	}

	async update(group_id: string, payload: Partial<ClientGroup>): Promise<void> {
		return this.call(
			'PUT',
			`${this.RESOURCE}/${group_id}`,
			payload,
		);
	}

	async delete(group_id: string): Promise<void> {
		return this.call(
			'DELETE',
			`${this.RESOURCE}/${group_id}`,
			undefined,
		);
	}
}

export default GroupsModule;

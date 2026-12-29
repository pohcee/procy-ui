import { HttpFactory } from '~/repository/factory';
import type { AuditLogResponse } from '~/types';
import { parseAuditValues, type AuditValues } from '~/utils/filterValues';

export interface AuditLogFilters {
	username?: string;
	application?: string;
	action?: string;
	client_id?: string;
	client_hostname?: string;
}

class AuditLogModule extends HttpFactory {
	private RESOURCE = '/api/v1/auditlog';

	async paginate(page = 0, itemsPerPage = 20, filters: AuditLogFilters = {}): Promise<AuditLogResponse> {
		let params = `?sort=-timestamp&page[limit]=${itemsPerPage}&page[offset]=${page * itemsPerPage}`;
		for (const [key, value] of Object.entries(filters)) {
			if (value) {
				params += `&filter[${key}]=${encodeURIComponent(value)}`;
			}
		}
		return this.call<AuditLogResponse>('GET', `${this.RESOURCE}${params}`, undefined);
	}

	/** GET /auditlog/values (capability `filter_values`): what the entries the user may see can be filtered by. */
	async values(): Promise<AuditValues> {
		return parseAuditValues(await this.call<unknown>('GET', `${this.RESOURCE}/values`));
	}
}

export default AuditLogModule;

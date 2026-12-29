import { HttpFactory } from '~/repository/factory';
import {
	activityParams, parseActivitySummary, parseConnectionPage,
	type ActivityFilters, type ActivitySummary, type ConnectionPage,
} from '~/utils/tunnelActivity';
import { parseConnectionValues, type ConnectionValues } from '~/utils/filterValues';

const query = (params: Record<string, string>) => {
	const s = new URLSearchParams(params).toString();
	return s ? `?${s}` : '';
};

/** Tunnel activity of the signed-in organization (capability `tunnel_activity`, permission `auditlog`). */
class TunnelActivityModule extends HttpFactory {
	private RESOURCE = '/api/v1/tunnel-activity';

	/** GET /tunnel-activity: connections matching the filters, newest first, with meta.count. */
	async list(filters: ActivityFilters, limit = 50): Promise<ConnectionPage> {
		return parseConnectionPage(await this.call<unknown>('GET', `${this.RESOURCE}${query(activityParams(filters, limit))}`));
	}

	/** GET /tunnel-activity/summary?hours: counts of the last `hours` (1–720), by server. */
	async summary(hours = 24): Promise<ActivitySummary> {
		return parseActivitySummary(await this.call<unknown>('GET', `${this.RESOURCE}/summary${query({ hours: String(hours) })}`));
	}

	/** GET /tunnel-activity/values (capability `filter_values`): the people, addresses and servers of the connections. */
	async values(): Promise<ConnectionValues> {
		return parseConnectionValues(await this.call<unknown>('GET', `${this.RESOURCE}/values`));
	}
}

export default TunnelActivityModule;

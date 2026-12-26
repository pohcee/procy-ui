import { HttpFactory, HttpMethod, type CallOptions } from '~/repository/factory';
import type { FeatureKey, FeatureState } from '~/types';
import { featureStatesOf } from '~/utils/features';

/**
 * Operator-enabled features of the organization (GET /features): whether each is on, whether only the operators turn
 * it on, and the organization's request for it. Administrators ask for one and withdraw the request.
 */
class FeaturesModule extends HttpFactory {
	async list(options?: CallOptions): Promise<FeatureState[]> {
		return featureStatesOf(await this.call<unknown>(HttpMethod.GET, '/api/v1/features', undefined, options));
	}

	/** POST /features/{key}/requests (administrators): the operators are emailed. */
	async request(key: FeatureKey, message: string): Promise<void> {
		await this.call(HttpMethod.POST, `${this.base(key)}/requests`, { message });
	}

	/** DELETE /features/{key}/requests: withdraws the open request. */
	async withdraw(key: FeatureKey): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.base(key)}/requests`);
	}

	private base(key: FeatureKey) {
		return `/api/v1/features/${encodeURIComponent(key)}`;
	}
}

export default FeaturesModule;

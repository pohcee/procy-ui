import type { FeatureKey, FeatureState } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import { featureOf, gateView } from '~/utils/features';

/**
 * The organization's operator-enabled features (GET /features), loaded once and shared by every gate. A server
 * without them (404) has every feature on, as a standalone server does.
 */
export const useFeatures = () => {
	const { $api } = useNuxtApp();
	const list = useState<FeatureState[] | null>('procy-features', () => null);
	const error = useState<string>('procy-features-error', () => '');
	const loading = useState<Promise<void> | null>('procy-features-loading', () => null);

	const load = (force = false): Promise<void> => {
		if (loading.value && !force) return loading.value;
		if (list.value && !force) return Promise.resolve();
		const p = $api.features.list({ retry: false }).then((l) => {
			list.value = l;
			error.value = '';
		}, (e: unknown) => {
			// An older server, or one without operator-enabled features: everything is on.
			if (httpStatusOf(e) === 404) list.value = [];
			else error.value = apiErrorMessage(e);
		}).finally(() => {
			if (loading.value === p) loading.value = null;
		});
		loading.value = p;
		return p;
	};
	if (import.meta.client) void load();

	const stateOf = (key: FeatureKey) => featureOf(list.value ?? [], key);
	/** On, or not known to be off. */
	const isOn = (key: FeatureKey) => gateView(stateOf(key)).kind === 'on';
	const ready = computed(() => list.value !== null);

	return { features: list, ready, error, load, stateOf, isOn };
};

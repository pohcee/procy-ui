import { HttpFactory, HttpMethod } from '~/repository/factory';

type PreferencesDocument = Record<string, unknown>;

/** The signed-in user's preferences on the server (capability `credentials`). */
class PreferencesModule extends HttpFactory {
	private RESOURCE = '/api/v1/me/preferences';

	async get(): Promise<PreferencesDocument> {
		const response = await this.call<{ data: PreferencesDocument | null }>(HttpMethod.GET, this.RESOURCE);
		return response.data ?? {};
	}

	/** Replaces the given top-level keys and answers with the whole document. Also finishes while the page closes. */
	async merge(patch: PreferencesDocument): Promise<PreferencesDocument> {
		const response = await this.call<{ data: PreferencesDocument | null }>(HttpMethod.PUT, this.RESOURCE, patch, { keepalive: true });
		return response.data ?? {};
	}
}

export default PreferencesModule;

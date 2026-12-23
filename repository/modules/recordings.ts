import { HttpFactory } from '~/repository/factory';
import {
	parseEnded, parseEventsPage, parseRecording, parseRecordingIndex, parseRecordingPage, parseRecordingSettings, parseUnrecorded, recordingParams,
	type EventsPage, type Recording, type RecordingFilters, type RecordingPage, type RecordingSettings, type RecordingSettingsMode, type Unrecorded,
} from '~/utils/recordings';

/**
 * Recordings of terminal sessions in the browser (capability `session_recording`). The whole API contract of
 * recordings is here; the parsers (utils/recordings.ts) take older servers' answers too.
 */
class RecordingsModule extends HttpFactory {
	private RESOURCE = '/api/v1/recordings';

	/** GET /recordings/settings: any member. Null when the server answers with something else. */
	async settings(): Promise<RecordingSettings | null> {
		return parseRecordingSettings(await this.call<unknown>('GET', `${this.RESOURCE}/settings`));
	}

	/**
	 * PUT /recordings/settings: administrators. Turning recording off or shortening the retention needs `confirm`
	 * (else 409 confirmation_required); the page asks the administrator first.
	 */
	async saveSettings(mode: RecordingSettingsMode, retentionDays: number, confirm = false): Promise<RecordingSettings | null> {
		const body = { mode, retention_days: retentionDays, ...(confirm ? { confirm: true } : {}) };
		return parseRecordingSettings(await this.call<unknown>('PUT', `${this.RESOURCE}/settings`, body));
	}

	/** GET /recordings/unrecorded: administrators; the organization's open terminal sessions that aren't recorded. */
	async unrecorded(): Promise<Unrecorded> {
		return parseUnrecorded(await this.call<unknown>('GET', `${this.RESOURCE}/unrecorded`));
	}

	/** POST /recordings/unrecorded/end: administrators, while recording is required (409 otherwise). How many ended. */
	async endUnrecorded(): Promise<number> {
		return parseEnded(await this.call<unknown>('POST', `${this.RESOURCE}/unrecorded/end`));
	}

	/** GET /recordings: permission `recordings`, newest first, with meta.count. */
	async list(filters: RecordingFilters, limit = 50): Promise<RecordingPage> {
		const query = new URLSearchParams(recordingParams(filters, limit)).toString();
		return parseRecordingPage(await this.call<unknown>('GET', `${this.RESOURCE}?${query}`));
	}

	async show(id: string): Promise<Recording | null> {
		const raw = await this.call<{ data?: unknown }>('GET', `${this.RESOURCE}/${encodeURIComponent(id)}`);
		return parseRecording(raw?.data);
	}

	/** GET /recordings/{id}/index: when each chunk starts (not audited); null from a server without it. */
	async index(id: string, signal?: AbortSignal): Promise<{ seq: number; t: number }[] | null> {
		try {
			return parseRecordingIndex(await this.call<unknown>('GET', `${this.RESOURCE}/${encodeURIComponent(id)}/index`, undefined, { retry: false, signal }));
		}
		catch {
			return null;
		}
	}

	/** GET /recordings/{id}/events?from: the server writes the viewing to the audit log. */
	async events(id: string, from: number, signal?: AbortSignal): Promise<EventsPage> {
		return parseEventsPage(await this.call<unknown>('GET', `${this.RESOURCE}/${encodeURIComponent(id)}/events?from=${from}`, undefined, { retry: false, signal }));
	}

	/** DELETE /recordings/{id}: administrators; refused (409) while it is still recording. */
	async remove(id: string): Promise<void> {
		await this.call<unknown>('DELETE', `${this.RESOURCE}/${encodeURIComponent(id)}`);
	}
}

export default RecordingsModule;

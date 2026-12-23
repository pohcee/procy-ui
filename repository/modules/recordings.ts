import { HttpFactory } from '~/repository/factory';
import {
	parseEventsPage, parseRecording, parseRecordingPage, parseRecordingSettings, recordingParams,
	type EventsPage, type Recording, type RecordingFilters, type RecordingPage, type RecordingSettings, type RecordingSettingsMode,
} from '~/utils/recordings';

/** Recordings of terminal sessions in the browser (capability `session_recording`). */
class RecordingsModule extends HttpFactory {
	private RESOURCE = '/api/v1/recordings';

	/** GET /recordings/settings: any member. Null when the server answers with something else. */
	async settings(): Promise<RecordingSettings | null> {
		return parseRecordingSettings(await this.call<unknown>('GET', `${this.RESOURCE}/settings`));
	}

	/** PUT /recordings/settings: administrators. */
	async saveSettings(mode: RecordingSettingsMode, retentionDays: number): Promise<RecordingSettings | null> {
		return parseRecordingSettings(await this.call<unknown>('PUT', `${this.RESOURCE}/settings`, { mode, retention_days: retentionDays }));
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

	/** GET /recordings/{id}/events?from: once, as the server writes the viewing to the audit log. */
	async events(id: string, from: number, signal?: AbortSignal): Promise<EventsPage> {
		return parseEventsPage(await this.call<unknown>('GET', `${this.RESOURCE}/${encodeURIComponent(id)}/events?from=${from}`, undefined, { retry: false, signal }));
	}

	/** DELETE /recordings/{id}: administrators; refused (409) while it is still recording. */
	async remove(id: string): Promise<void> {
		await this.call<unknown>('DELETE', `${this.RESOURCE}/${encodeURIComponent(id)}`);
	}
}

export default RecordingsModule;

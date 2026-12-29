import { HttpFactory } from '~/repository/factory';
import { parseRecordingValues, type RecordingValues } from '~/utils/filterValues';
import type { DownloadFormat } from '~/utils/recordingDownload';
import { parseDesktopIndex, parsePicturesPage, type DesktopPart, type PictureQuery, type PicturesPage } from '~/utils/desktopReplay';
import {
	parseEnded, parseEventsPage, parseRecording, parseRecordingIndex, parseRecordingPage, parseRecordingSettings, parseUnrecorded, recordingParams,
	type EventsPage, type Recording, type RecordingFilters, type RecordingPage, type RecordingSettings, type RecordingSettingsMode, type Unrecorded,
} from '~/utils/recordings';

/**
 * Recordings of terminals and remote desktops in the browser (capability `session_recording`; desktops on servers
 * whose settings have `desktop`). The whole API contract of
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
	async saveSettings(mode: RecordingSettingsMode, retentionDays: number, confirm = false, desktopMode?: RecordingSettingsMode): Promise<RecordingSettings | null> {
		// Without desktop_mode the server leaves desktops as they are.
		const body = { mode, retention_days: retentionDays, ...(desktopMode ? { desktop_mode: desktopMode } : {}), ...(confirm ? { confirm: true } : {}) };
		return parseRecordingSettings(await this.call<unknown>('PUT', `${this.RESOURCE}/settings`, body));
	}

	/**
	 * GET /recordings/unrecorded: administrators; the organization's open terminal sessions that aren't recorded, and
	 * with `desktops` (a server that has recorded_desktop_access) its remote desktops too.
	 */
	async unrecorded(desktops = false): Promise<Unrecorded> {
		return parseUnrecorded(await this.call<unknown>('GET', `${this.RESOURCE}/unrecorded${desktops ? '?kind=all' : ''}`));
	}

	/**
	 * POST /recordings/unrecorded/end: administrators, while recording is required (409 otherwise). How many ended.
	 * `desktops`: the remote desktops too, where they are required to be recorded (only to a server that takes it).
	 */
	async endUnrecorded(desktops = false): Promise<number> {
		return parseEnded(await this.call<unknown>('POST', `${this.RESOURCE}/unrecorded/end${desktops ? '?desktops=true' : ''}`));
	}

	/** GET /recordings: permission `recordings`, newest first, with meta.count. `desktops`: the server records them too. */
	async list(filters: RecordingFilters, limit = 50, desktops = false): Promise<RecordingPage> {
		const query = new URLSearchParams(recordingParams(filters, limit, desktops)).toString();
		return parseRecordingPage(await this.call<unknown>('GET', `${this.RESOURCE}?${query}`));
	}

	/** GET /recordings/values (capability `filter_values`): the people and devices of the recordings the user may see. */
	async values(): Promise<RecordingValues> {
		return parseRecordingValues(await this.call<unknown>('GET', `${this.RESOURCE}/values`));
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

	/** GET /recordings/{id}/index of a desktop: its parts (not audited); null when it can't be read. */
	async desktopIndex(id: string, signal?: AbortSignal): Promise<DesktopPart[] | null> {
		try {
			return parseDesktopIndex(await this.call<unknown>('GET', `${this.RESOURCE}/${encodeURIComponent(id)}/index`, undefined, { retry: false, signal }));
		}
		catch {
			return null;
		}
	}

	/** GET /recordings/{id}/pictures?from | ?at: a desktop's pictures; the server writes the viewing to the audit log. */
	async pictures(id: string, q: PictureQuery, signal?: AbortSignal): Promise<PicturesPage> {
		const param = 'from' in q ? `from=${Math.max(0, Math.floor(q.from))}` : `at=${Math.max(0, Math.floor(q.at))}`;
		return parsePicturesPage(await this.call<unknown>('GET', `${this.RESOURCE}/${encodeURIComponent(id)}/pictures?${param}`, undefined, { retry: false, signal }));
	}

	/** GET /recordings/{id}/events?from: the server writes the viewing to the audit log. */
	async events(id: string, from: number, signal?: AbortSignal): Promise<EventsPage> {
		return parseEventsPage(await this.call<unknown>('GET', `${this.RESOURCE}/${encodeURIComponent(id)}/events?from=${from}`, undefined, { retry: false, signal }));
	}

	/**
	 * POST /recordings/{id}/download: administrators; the server writes the download to the audit log. The page then
	 * makes the file itself (utils/recordingDownload.ts). 404 also from a server that doesn't have it yet.
	 */
	async download(id: string, format: DownloadFormat, signal?: AbortSignal): Promise<void> {
		await this.call<unknown>('POST', `${this.RESOURCE}/${encodeURIComponent(id)}/download`, { format }, { signal });
	}

	/**
	 * DELETE /recordings/{id}: administrators; refused (409) while it is still recording. 'later': a desktop's parts
	 * couldn't all be deleted now (202); it is gone from the list and the server finishes within hours.
	 */
	async remove(id: string): Promise<'done' | 'later'> {
		let status = 0;
		await this.call<unknown>('DELETE', `${this.RESOURCE}/${encodeURIComponent(id)}`, undefined, {
			onResponse: ({ response }) => {
				status = response.status;
			},
		});
		return status === 202 ? 'later' : 'done';
	}
}

export default RecordingsModule;

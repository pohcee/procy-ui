import { HttpFactory, HttpMethod } from '~/repository/factory';
import type { Folder } from '~/utils/sessionFiles';
import type { UploadResult } from '~/utils/uploadQueue';

/** The terminal session whose files are meant, with the token of its last `ready` frame. */
export interface FilesAddress {
	sessionId: string;
	token: string;
}

export interface PreparedDownload {
	/** Where the browser gets the file, once and within a minute. It needs no sign-in. */
	url: string;
	name: string;
	/** 0 also if the device doesn't know, as for files in /proc. */
	size: number;
}

/** Files of the device of a terminal session (capability `session_files`). */
class SessionFilesModule extends HttpFactory {
	private base = (sessionId: string) => `/api/v1/remote-sessions/${encodeURIComponent(sessionId)}/files`;

	private async post<T>(at: FilesAddress, what: string, data: object, signal?: AbortSignal): Promise<T> {
		const response = await this.call<{ data: T } | undefined>(
			HttpMethod.POST, `${this.base(at.sessionId)}/${what}`, data, { headers: { 'X-Files-Token': at.token }, signal });
		return response?.data as T;
	}

	/** An empty path is the home folder. */
	list(at: FilesAddress, path: string, signal?: AbortSignal): Promise<Folder> {
		return this.post(at, 'list', { path }, signal);
	}

	createFolder(at: FilesAddress, path: string): Promise<void> {
		return this.post(at, 'folders', { path });
	}

	rename(at: FilesAddress, from: string, to: string): Promise<void> {
		return this.post(at, 'rename', { from, to });
	}

	/** A file, a link or an empty folder. */
	delete(at: FilesAddress, path: string): Promise<void> {
		return this.post(at, 'delete', { path });
	}

	/** Returns the address to send the file to. */
	async prepareUpload(at: FilesAddress, path: string, size: number, overwrite: boolean): Promise<string> {
		const { id } = await this.post<{ id: string }>(at, 'uploads', { path, size, overwrite });
		return `${this.base(at.sessionId)}/uploads/${encodeURIComponent(id)}`;
	}

	async uploadResult(address: string): Promise<UploadResult> {
		const response = await this.call<{ data: UploadResult }>(HttpMethod.GET, address);
		return response.data;
	}

	async prepareDownload(at: FilesAddress, path: string): Promise<PreparedDownload> {
		const { id, name, size } = await this.post<{ id: string; name: string; size: number }>(at, 'downloads', { path });
		return { url: `${this.base(at.sessionId)}/downloads/${encodeURIComponent(id)}`, name, size };
	}
}

export default SessionFilesModule;

import type { FilesAddress } from '~/repository/modules/sessionFiles';
import { apiBaseUrl } from '~/utils/apiBase';
import { readAuthToken } from '~/utils/authToken';
import { apiErrorCode } from '~/utils/billing';
import { t } from '~/utils/i18n';
import {
	CODE_NO_SFTP, CODE_SESSION_GONE, filesErrorMessage, joinPath, sortEntries, type Folder,
} from '~/utils/sessionFiles';
import { UploadQueue, type UploadItem } from '~/utils/uploadQueue';

const ended = (): string => t('The terminal has ended.');
const sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms));

/** Sends a file with its progress, which fetch can't tell. It is read from the disk while it is sent. */
const put = (url: string, file: File, onProgress: (sent: number) => void, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
	const xhr = new XMLHttpRequest();
	xhr.open('PUT', url);
	xhr.setRequestHeader('Authorization', `Bearer ${readAuthToken() ?? ''}`); // i18n-ignore
	xhr.setRequestHeader('Content-Type', 'application/octet-stream'); // i18n-ignore
	xhr.upload.onprogress = e => onProgress(e.loaded);
	xhr.onload = () => {
		if (xhr.status >= 200 && xhr.status < 300) {
			resolve();
			return;
		}
		let data: unknown = null;
		try {
			data = JSON.parse(xhr.responseText);
		}
		catch {
			// Not from the API.
		}
		reject(Object.assign(new Error(`HTTP ${xhr.status}`), { status: xhr.status, data }));
	};
	xhr.onerror = xhr.onabort = () => reject(new Error('No answer'));
	signal.addEventListener('abort', () => xhr.abort());
	if (signal.aborted) xhr.abort();
	else xhr.send(file);
});

/** The files of the device of a terminal session. `address` is null while there is no session. */
export const useSessionFiles = (address: Ref<FilesAddress | null>) => {
	const { $api } = useNuxtApp();
	const api = $api.sessionFiles;
	const origin = apiBaseUrl(useRuntimeConfig().public.apiUrl).origin;

	/** Calls the API. The token changes when the terminal reconnects, which may happen meanwhile. */
	async function ask<T>(what: (at: FilesAddress) => Promise<T>): Promise<T> {
		const at = address.value;
		if (!at) throw apiError(ended());
		try {
			return await what(at);
		}
		catch (e) {
			if (apiErrorCode(e) !== CODE_SESSION_GONE) throw e;
			for (let i = 0; i < 10 && address.value?.token === at.token; i++) await sleep(200);
			const now = address.value;
			if (!now) throw apiError(ended());
			if (now.token === at.token) throw e;
			return what(now);
		}
	}
	const apiError = (title: string) => Object.assign(new Error(title), { status: 404, data: { errors: [{ title }] } });

	// ---- Folder ----

	const folder = shallowRef<Folder | null>(null);
	const home = ref('');
	const loading = ref(false);
	const error = ref('');
	/** The device has no file transfer. */
	const unsupported = ref(false);
	let request = 0;
	let listing: AbortController | undefined;

	/** Opens a folder; the one on the screen stays if that fails. An empty path is the home folder. */
	async function open(path: string): Promise<boolean> {
		const mine = ++request;
		// One that hangs, on a network drive for example, would hold up everything else.
		listing?.abort();
		const abort = listing = new AbortController();
		loading.value = true;
		error.value = '';
		try {
			const got = await ask(at => api.list(at, path, abort.signal));
			if (mine !== request) return false;
			folder.value = { path: got.path, entries: sortEntries(got.entries ?? []) };
			if (!path) home.value = got.path;
			unsupported.value = false;
			return true;
		}
		catch (e) {
			if (mine !== request) return false;
			unsupported.value = apiErrorCode(e) === CODE_NO_SFTP;
			error.value = filesErrorMessage(e);
			return false;
		}
		finally {
			if (mine === request) loading.value = false;
		}
	}
	/** Loads the folder again, or the home folder. */
	const refresh = () => open(folder.value?.path ?? '');

	// What follows gets the folder along: the one on the screen may be another one by the time somebody has answered a
	// question. It returns why it failed, or ''.
	async function change(what: (at: FilesAddress) => Promise<unknown>): Promise<string> {
		try {
			await ask(what);
		}
		catch (e) {
			return filesErrorMessage(e);
		}
		void refresh();
		return '';
	}
	const createFolder = (inside: string, name: string) => change(at => api.createFolder(at, joinPath(inside, name)));
	const rename = (inside: string, name: string, to: string) =>
		change(at => api.rename(at, joinPath(inside, name), joinPath(inside, to)));
	const remove = (path: string) => change(at => api.delete(at, path));

	// ---- Downloads ----

	/** Hands a file to the browser's own downloads. Returns whether that worked. */
	async function download(path: string): Promise<boolean> {
		error.value = '';
		try {
			const file = await ask(at => api.prepareDownload(at, path));
			const a = document.createElement('a');
			a.href = origin + file.url;
			a.download = file.name;
			a.rel = 'noopener noreferrer';
			// A browser ignores `download` for another server. The new tab closes by itself then.
			if (origin !== window.location.origin) a.target = '_blank';
			document.body.appendChild(a);
			a.click();
			a.remove();
			return true;
		}
		catch (e) {
			error.value = filesErrorMessage(e);
			return false;
		}
	}

	// ---- Uploads ----

	const uploads = shallowRef<readonly UploadItem[]>([]);
	const question = shallowRef<UploadItem | null>(null);
	let refreshTimer: ReturnType<typeof setTimeout> | undefined;
	const queue: UploadQueue = new UploadQueue({
		prepare: (path, size, overwrite) => ask(at => api.prepareUpload(at, path, size, overwrite)),
		send: (path, file, onProgress, signal) => put(origin + path, file, onProgress, signal),
		result: path => api.uploadResult(path),
		sleep,
		now: () => Date.now(),
		onChange() {
			uploads.value = queue.items.map(item => ({ ...item }));
			question.value = queue.question && { ...queue.question };
		},
		onUploaded(path) {
			// Not after each of many small files
			if (folder.value?.path === path) refreshTimer ??= setTimeout(() => {
				refreshTimer = undefined;
				if (folder.value?.path === path && !loading.value) void refresh();
			}, 1000);
		},
	});
	const upload = (inside: string, files: File[]) => {
		if (files.length) queue.add(inside, files);
	};

	watch(() => address.value?.sessionId, (now, before) => {
		if (before) queue.end(ended());
		request++;
		listing?.abort();
		loading.value = false;
		error.value = '';
		unsupported.value = false;
		if (now && now !== before) {
			home.value = '';
			folder.value = null;
		}
	});
	onScopeDispose(() => {
		clearTimeout(refreshTimer);
		listing?.abort();
		queue.cancelAll();
	});

	return {
		folder, home, loading, error, unsupported, open, refresh, createFolder, rename, remove, download,
		uploads, question, upload, queue,
	};
};
export type SessionFiles = ReturnType<typeof useSessionFiles>;

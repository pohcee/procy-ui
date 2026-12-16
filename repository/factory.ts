import type {
	$Fetch,
	FetchOptions,
} from 'ofetch';
import { readAuthToken } from '~/utils/authToken';
import { retryRead } from '~/utils/retry';

class ApiResponse<T> {
	data: T;
	error: unknown;
	status: unknown;
	constructor(data: T, error: unknown, status: unknown) {
		this.data = data;
		this.status = status;
		this.error = error;
	}
}
export enum HttpMethod {
	GET = 'GET',
	POST = 'POST',
	PUT = 'PUT',
	DELETE = 'DELETE',
}
/** `retry` is about GET only: false for a single try, a number for at most that many more. */
export type CallOptions = FetchOptions<'json'>;

class HttpFactory {
	private $fetch: $Fetch;

	constructor(fetcher: $Fetch) {
		this.$fetch = fetcher;
	}

	/**
	 * A GET is sent again if the server fails briefly (utils/retry.ts), everything else once. A GET that does something
	 * on the server (signs in, writes to the audit log) needs `retry: false`.
	 */
	async call<T>(
		method: string | HttpMethod,
		url: string,
		data?: object,
		fetchOptions?: CallOptions,
	): Promise<T> {
		const send = () => this.$fetch<T>(
			url,
			{
				method,
				body: data,
				...fetchOptions,
				// ofetch's own retries come at once, and also after 429.
				retry: false,
			},
		);
		const retry = fetchOptions?.retry;
		if (method !== HttpMethod.GET || retry === false) return send();
		// The answer for another user or organization would be wrong here, and without a token it is only refused.
		const token = readAuthToken();
		return retryRead(send, { retries: retry, signal: fetchOptions?.signal, wanted: () => readAuthToken() === token });
	}

	protected async httpGet<T>(url: string, data?: object, fetchOptions?: CallOptions): Promise<T> {
		return this.call<T>(HttpMethod.GET, url, data, fetchOptions);
	}

	protected async httpPost<T>(url: string, data?: object, fetchOptions?: CallOptions): Promise<T> {
		return this.call<T>(HttpMethod.POST, url, data, fetchOptions);
	}

	protected async httpPut<T>(url: string, data?: object, fetchOptions?: CallOptions): Promise<T> {
		return this.call<T>(HttpMethod.PUT, url, data, fetchOptions);
	}

	protected async httpDelete<T>(url: string, data?: object, fetchOptions?: CallOptions): Promise<T> {
		return this.call<T>(HttpMethod.DELETE, url, data, fetchOptions);
	}
}
export { HttpFactory, ApiResponse };

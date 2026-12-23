import { useEventListener } from '@vueuse/core';
import { apiBaseUrl } from '~/utils/apiBase';
import { ACCESS_REQUEST_REQUIRED } from '~/utils/accessRequests';
import { apiErrorMessage, apiErrorTitle } from '~/utils/apiError';
import { apiErrorCode } from '~/utils/billing';
import { readAuthToken } from '~/utils/authToken';
import { RemoteSession, type DesktopOptions, type ReadyInfo, type SessionState, type SocketLike } from '~/utils/remoteSessionProtocol';
import type { SessionKind } from '~/utils/ownApp';
import { browserClaims } from '~/utils/sessionClaim';

interface Options {
	storageKey: () => string;
	/** A terminal unless it says otherwise. */
	kind?: SessionKind;
	size?: () => { cols: number; rows: number };
	desktop?: () => DesktopOptions;
	onOutput: (bytes: Uint8Array, done: () => void, replay: boolean) => void;
	onReady: (info: ReadyInfo) => void;
	onKeyAdded?: (ok: boolean, message: string) => void;
	onRecording?: (state: 'stopped', message: string) => void;
}

/** A RemoteSession (utils/remoteSessionProtocol.ts) with this browser's socket, storage and events. */
export const useRemoteSession = (options: Options) => {
	const config = useRuntimeConfig();
	const { $api } = useNuxtApp();
	const state = shallowRef<SessionState>({ kind: 'idle' });

	let store: Storage | null = null;
	try {
		store = window.sessionStorage;
	}
	catch {
		// Blocked: a reload opens a new session.
	}

	const address = () => `${apiBaseUrl(config.public.apiUrl).origin}/api/v1/ws/remote-sessions?access_token=${encodeURIComponent(readAuthToken() ?? '')}`;
	const session = new RemoteSession({
		...options,
		url: () => address().replace(/^http/, 'ws'),
		openSocket: url => new WebSocket(url) as unknown as SocketLike,
		store,
		claims: browserClaims(),
		onState: (s) => {
			state.value = s;
		},
		// If the sign-in has expired, the first request gets a 401, and the API client then goes to the sign-in page and
		// back here (plugins/api.ts). The second asks for the same address without a websocket: what stands in the way of
		// one (the plan, a permission) answers that with its reason, and otherwise the server only misses the upgrade (400).
		onUnreachable: async () => {
			// Once: the session asks again after its next try.
			await $api.profile.get({ retry: false });
			const response = await fetch(address());
			if (![402, 403, 404].includes(response.status)) return null;
			const error = { data: await response.json() };
			if (apiErrorCode(error) === ACCESS_REQUEST_REQUIRED) return { code: 'access_request_required' as const, message: apiErrorTitle(error) };
			return apiErrorTitle(error) && apiErrorMessage(error);
		},
	});

	const wake = () => {
		if (document.visibilityState === 'visible') session.wake();
	};
	useEventListener(document, 'visibilitychange', wake);
	useEventListener(window, ['online', 'pageshow'], wake);
	onScopeDispose(() => session.dispose());

	return { session, state: readonly(state) as Readonly<Ref<SessionState>> };
};

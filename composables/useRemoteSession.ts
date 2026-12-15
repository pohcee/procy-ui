import { useEventListener } from '@vueuse/core';
import { apiBaseUrl } from '~/utils/apiBase';
import { readAuthToken } from '~/utils/authToken';
import { RemoteSession, type ReadyInfo, type SessionState, type SocketLike } from '~/utils/remoteSessionProtocol';
import { browserClaims } from '~/utils/sessionClaim';

interface Options {
	storageKey: () => string;
	size: () => { cols: number; rows: number };
	onOutput: (bytes: Uint8Array, done: () => void) => void;
	onReady: (info: ReadyInfo) => void;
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

	const session = new RemoteSession({
		...options,
		url: () => {
			const url = apiBaseUrl(config.public.apiUrl);
			return `${url.protocol === 'http:' ? 'ws:' : 'wss:'}//${url.host}/api/v1/ws/remote-sessions?access_token=${encodeURIComponent(readAuthToken() ?? '')}`;
		},
		openSocket: url => new WebSocket(url) as unknown as SocketLike,
		store,
		claims: browserClaims(),
		onState: (s) => {
			state.value = s;
		},
		// A refused websocket doesn't say why. If the sign-in has expired, this request gets a 401, and the API client
		// then goes to the sign-in page and back here (plugins/api.ts).
		onUnreachable: () => {
			$api.profile.get().catch(() => {});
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

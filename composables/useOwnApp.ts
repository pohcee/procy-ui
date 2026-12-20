import { createGlobalState, useLocalStorage } from '@vueuse/core';
import { tunnelHostOf, useTunnelConnect, useTunnelHost } from '~/composables/useTunnelConnect';
import {
	chooseUsername, createTunnelOpener, deviceCredential, OwnAppError, problemText, procyCommand, sessionMethod, sshCommandLine, usableUsername,
	type DeviceRef, type Problem, type ReadyTunnel, type RememberedUsername, type SessionKind, type SessionMethod,
} from '~/utils/ownApp';
import { mainSessionKind } from '~/utils/connectSession';
import { portsProblem, refusesPeople as deviceRefusesPeople } from '~/utils/publicPorts';
import { usePublicPorts } from '~/composables/usePublicPorts';

/** "Open sessions in" of Settings → Profile → Preferences, kept in this browser: 'browser' or 'app'. */
export const useOpenSessionsIn = createGlobalState(() => ({
	ssh: useLocalStorage<string>('profile_open_ssh_in', 'browser'),
	rdp: useLocalStorage<string>('profile_open_rdp_in', 'browser'),
}));

/** Which ways there are to open a session on a device, and which one its main button takes. */
export const useSessionMethods = () => {
	const statusStore = useStatusStore();
	const { has, browserTerminal, remoteDesktop } = useCapabilities();
	const { mayConnect } = useConnect();
	const openIn = useOpenSessionsIn();

	// Until the status is loaded nothing is known about tunnels, so nothing is offered.
	const appOffered = computed(() => mayConnect.value && !!statusStore.status?.version && has('port_tunnels'));
	const offered = (kind: SessionKind) => ({
		browser: mayConnect.value && (kind === 'rdp' ? remoteDesktop.value : browserTerminal.value),
		app: appOffered.value,
	});
	const methodFor = (kind: SessionKind): SessionMethod | null => sessionMethod(openIn[kind].value, offered(kind));
	/** The main button of a device: null without a known device or a way to connect. */
	const mainSession = (device: Parameters<typeof mainSessionKind>[0]): { kind: SessionKind; method: SessionMethod } | null => {
		const kind = mainSessionKind(device);
		const method = kind && methodFor(kind);
		return kind && method ? { kind, method } : null;
	};
	return { appOffered, offered, methodFor, mainSession };
};

/** What the focus returns to after the dialog: the button that was used, also when it was an entry of its menu. */
const openerOf = (active: Element | null): HTMLElement | null => {
	const trigger = active?.closest('[role="menu"]')?.getAttribute('aria-labelledby');
	return trigger ? document.getElementById(trigger) : active as HTMLElement | null;
};

/** After this long the tunnel may have closed itself, so "Open" looks for it again. */
const STALE_MS = 4.5 * 60_000;

/**
 * Opens a session in the user's own app: the state of the one dialog for it (components/device/OwnAppDialog.vue),
 * which any button or menu can open. The device is the one given with the click, never a later one.
 */
export const useOwnApp = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const { credentials: hasCredentials } = useCapabilities();
	const { appOffered } = useSessionMethods();
	const { connect, prefs } = useTunnelConnect();
	const serverHost = useTunnelHost();
	const remembered = useLocalStorage<Record<string, RememberedUsername>>('own_app_usernames', {});
	const publicPorts = usePublicPorts();

	const openTunnel = createTunnelOpener({
		ip: async () => (await $api.profile.ip()).data?.ip ?? '',
		tunnels: async id => (await $api.clients.tunnels(id))?.tunnels ?? [],
		credentials: async id => (hasCredentials.value ? $api.credentials.list(id) : []),
		sshUsername: async id => (hasCredentials.value ? (await $api.credentials.sshUsername(id)).username : ''),
		createTunnel: async (id, payload) => (await $api.clients.createTunnel(id, payload)).data,
	});

	const device = ref<DeviceRef | null>(null);
	const kind = ref<SessionKind>('ssh');
	/** 'procy': public ports are off, so procy is the only way and no tunnel is opened. */
	const state = ref<'closed' | 'working' | 'ready' | 'problem' | 'procy'>('closed');
	/** The device doesn't accept connections from people's procy (its [connections] accept_people setting). */
	const refusesPeople = ref(false);
	const ready = shallowRef<ReadyTunnel | null>(null);
	const problem = ref<Problem | null>(null);
	const username = ref('');
	/** The app was asked to open. Whether one did, a website can't see. */
	const launched = ref(false);
	/** The username filled in unless the user types another one. */
	let suggested = '';
	let readyAt = 0;
	let opener: HTMLElement | null = null;
	/** Counts the requests: an answer for a closed dialog or another device is dropped. */
	let asked = 0;

	const deviceName = computed(() => device.value?.name || device.value?.id || '');
	const usable = computed(() => usableUsername(username.value));
	const invalidUsername = computed(() => !!username.value.trim() && !usable.value);
	const host = computed(() => (ready.value ? tunnelHostOf(ready.value.tunnel, serverHost.value) : ''));
	const address = computed(() => (ready.value ? `${host.value}:${ready.value.tunnel.lport}` : ''));
	/** What to copy: the SSH command, or the address for a remote desktop app. */
	const command = computed(() => {
		if (!ready.value) return '';
		return kind.value === 'rdp' ? address.value : sshCommandLine(host.value, ready.value.tunnel.lport, usable.value);
	});
	/** The same session through procy, without a tunnel; the port is known once the tunnel is found. */
	const procy = computed(() => (device.value
		? procyCommand(kind.value, device.value.name ?? '', { id: device.value.id, port: Number(ready.value?.tunnel.rport) || undefined })
		: null));
	const downloadsFile = computed(() => kind.value === 'rdp' && prefs.rdpConnectionMethod.value !== 'schema_link');

	/** Keeps a username typed instead of the saved one, for the next time. */
	const rememberUsername = () => {
		if (!device.value || !ready.value || invalidUsername.value) return;
		const key = `${kind.value}|${device.value.id}`;
		const { [key]: _, ...others } = remembered.value;
		remembered.value = usable.value && usable.value !== suggested
			? { ...others, [key]: { saved: ready.value.username, used: usable.value } }
			: others;
	};

	const launch = () => {
		if (!ready.value || !device.value || invalidUsername.value) return;
		rememberUsername();
		connect({
			// The scheme of a reused tunnel may not say what it is used for now.
			tunnel: { ...ready.value.tunnel, scheme: kind.value },
			host: host.value,
			deviceName: device.value.name,
			clientId: device.value.id,
		}, { sshUser: usable.value, rdpUser: usable.value });
		launched.value = true;
	};

	const start = async ({ keepUsername = false } = {}) => {
		const target = device.value;
		if (!target) return;
		const current = ++asked;
		const sessionKind = kind.value;
		state.value = 'working';
		ready.value = null;
		problem.value = null;
		launched.value = false;
		try {
			await publicPorts.load();
			if (current !== asked) return;
			if (publicPorts.portsOff.value) {
				state.value = 'procy';
				return;
			}
			if (!appOffered.value) throw new OwnAppError('unavailable');
			const result = await openTunnel(target, sessionKind);
			if (current !== asked) return;
			ready.value = result;
			readyAt = Date.now();
			if (!keepUsername) {
				const last = sessionKind === 'rdp' ? '' : prefs.sshUsernames.value[target.id];
				suggested = chooseUsername(result.username, undefined, last);
				username.value = chooseUsername(result.username, remembered.value[`${sessionKind}|${target.id}`], last);
			}
			state.value = 'ready';
			// Browsers open an app or a download only close to a click. When that was too long ago, the button does it.
			const allowed = navigator.userActivation?.isActive ?? true;
			// Without a username most SSH apps would try the name of the local account.
			if (allowed && (sessionKind === 'rdp' || usable.value)) launch();
		}
		catch (err) {
			if (current !== asked) return;
			problem.value = portsProblem(err) ?? problemText(err, { kind: sessionKind, deviceName: deviceName.value });
			state.value = 'problem';
		}
	};

	const open = (target: { id?: string; name?: string; connections?: unknown } | null | undefined, sessionKind: SessionKind) => {
		if (!target?.id || state.value === 'working') return;
		device.value = { id: target.id, name: target.name };
		refusesPeople.value = deviceRefusesPeople(target);
		kind.value = sessionKind;
		username.value = '';
		opener = openerOf(document.activeElement);
		void start();
	};

	const close = () => {
		asked++;
		state.value = 'closed';
		ready.value = null;
		problem.value = null;
	};

	/** The button of the dialog. */
	const openAgain = () => {
		if (Date.now() - readyAt > STALE_MS) void start({ keepUsername: true });
		else launch();
	};

	/** The other way to open a remote desktop app, also the next time. */
	const switchRdpMethod = () => {
		prefs.rdpConnectionMethod.value = downloadsFile.value ? 'schema_link' : 'microsoft_remote_desktop';
		launched.value = false;
		openAgain();
	};

	return {
		state, kind, deviceName, ready, problem, username, invalidUsername, launched, command, procy, downloadsFile, refusesPeople,
		open, close, openAgain, switchRdpMethod, rememberUsername, retry: () => void start(),
		focusOpener: () => opener?.focus(),
	};
});

const RECHECK_MS = 30_000;

/**
 * Which credentials of its own a device has. They make it offer more than its main session: a remote desktop on a device
 * other than Windows, SSH on Windows. Asked when someone is about to open the device's menu.
 */
export const useSavedSessions = createGlobalState(() => {
	const { $api } = useNuxtApp();
	const { credentials } = useCapabilities();
	const { mayConnect } = useConnect();
	const found = ref<Record<string, Record<SessionKind, boolean>>>({});
	const askedAt = new Map<string, number>();

	const check = async (id: string | undefined) => {
		if (!id || !credentials.value || !mayConnect.value) return;
		if (Date.now() - (askedAt.get(id) ?? 0) < RECHECK_MS) return;
		askedAt.set(id, Date.now());
		try {
			const list = await $api.credentials.list(id);
			found.value = { ...found.value, [id]: { ssh: !!deviceCredential(list, 'ssh'), rdp: !!deviceCredential(list, 'rdp') } };
		}
		catch {
			askedAt.delete(id);
		}
	};
	const has = (id: string | undefined, kind: SessionKind) => !!id && found.value[id]?.[kind] === true;
	return { check, has };
});

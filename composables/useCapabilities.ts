import type { ServerCapabilities } from '~/types';

export type Capability = keyof ServerCapabilities;

/**
 * Features the connected server offers, from GET /api/v1/status → capabilities.
 * Components hide entry points for features that are not offered. Servers that don't
 * report capabilities offer everything, so nothing is hidden for them.
 */
export const useCapabilities = () => {
	const statusStore = useStatusStore();
	statusStore.ensureStatus();

	/** Whether the server offers the feature (reactive inside computed/templates). */
	const has = (name: Capability): boolean => statusStore.hasCapability(name);

	/** Some kind of tunnel can be created (a server port, or the built-in HTTP proxy). */
	const canCreateTunnels = computed(() => has('port_tunnels') || has('http_proxy_tunnels'));

	/** The user is a platform operator (opt-in: only an explicit `operator: true` counts). */
	const operator = computed(() => statusStore.isEnabled('operator'));
	/** Usage metering is on (opt-in: only an explicit `usage: true` counts). */
	const usage = computed(() => statusStore.isEnabled('usage'));

	/** Logins may belong to several organizations: invitations and members (opt-in, Postgres servers). */
	const organizations = computed(() => statusStore.isEnabled('organizations'));

	/** Billing plans and limits are on (opt-in: only an explicit `billing: true` counts). */
	const billing = computed(() => statusStore.isEnabled('billing'));

	/** Self-service signup, email confirmation, organization export and deletion (opt-in: only an explicit `signup: true` counts). */
	const signup = computed(() => statusStore.isEnabled('signup'));

	/** Tunnel connections are recorded: the Tunnel activity page, operator tunnel security (opt-in: only an explicit `tunnel_activity: true` counts). */
	const tunnelActivity = computed(() => statusStore.isEnabled('tunnel_activity'));

	/** Device credentials, and preferences kept on the server (opt-in: only an explicit `credentials: true` counts). */
	const credentials = computed(() => statusStore.isEnabled('credentials'));
	/** A terminal in the browser (opt-in: only an explicit `browser_terminal: true` counts). */
	const browserTerminal = computed(() => statusStore.isEnabled('browser_terminal'));
	/** Files of the device in a terminal window (opt-in: only an explicit `session_files: true` counts). */
	const sessionFiles = computed(() => statusStore.isEnabled('session_files'));
	/** The user's own SSH keys (opt-in: only an explicit `ssh_keys: true` counts). */
	const sshKeys = computed(() => statusStore.isEnabled('ssh_keys'));
	/** `procy ssh` can use the user's SSH keys, signed on the server (opt-in: only an explicit `ssh_key_signing: true` counts). */
	const sshKeySigning = computed(() => statusStore.isEnabled('ssh_key_signing'));
	/** A remote desktop in the browser (opt-in: only an explicit `remote_desktop: true` counts). */
	const remoteDesktop = computed(() => statusStore.isEnabled('remote_desktop'));
	/** Folders and shared drives mapped on people's computers (opt-in: only an explicit `drives: true` counts). */
	const drives = computed(() => statusStore.isEnabled('drives'));
	/** Terminal sessions in the browser can be recorded (opt-in: only an explicit `session_recording: true` counts). */
	const sessionRecording = computed(() => statusStore.isEnabled('session_recording'));
	/** Approvals of a recorded terminal only (opt-in: only an explicit `recorded_terminal_access: true` counts). */
	const recordedTerminalAccess = computed(() => statusStore.isEnabled('recorded_terminal_access'));
	/** Approvals of a recorded remote desktop or both (opt-in: only an explicit `recorded_desktop_access: true` counts). */
	const recordedDesktopAccess = computed(() => statusStore.isEnabled('recorded_desktop_access'));
	/** AI agents can be given tools (opt-in: only an explicit `agent_access: true` counts). */
	const agentAccess = computed(() => statusStore.isEnabled('agent_access'));
	/** Several entry and exit devices per tunnel (opt-in: only an explicit `door_members: true` counts; an older server refuses the lists). */
	const doorMembers = computed(() => statusStore.isEnabled('door_members'));
	/** Procy sets tunnels between devices up on the devices; an older server needs lines in every device's config. */
	const doorsFromServer = computed(() => statusStore.isEnabled('doors_from_server'));
	/** The operators manage themselves through the operator API: invitations and removal (opt-in: only an explicit `operator_members: true` counts). */
	const operatorMembers = computed(() => statusStore.isEnabled('operator_members'));
	/** The other operators are emailed when an operator is added, invited or removed (opt-in: only an explicit `operator_change_emails: true` counts; older servers don't). */
	const operatorChangeEmails = computed(() => statusStore.isEnabled('operator_change_emails'));
	/** Device group previews, who can reach a device, and user groups' members and device groups (opt-in: only an explicit `device_access: true` counts). */
	const deviceAccess = computed(() => statusStore.isEnabled('device_access'));

	/** Tags and labels are kept by the server, editable while the device is offline (opt-in: only an explicit `server_attributes: true` counts). */
	const serverAttributes = computed(() => statusStore.isEnabled('server_attributes'));

	/** Copies of device folders to Google Cloud Storage and cloud drives on devices (opt-in: only an explicit `storage: true` counts). */
	const storage = computed(() => statusStore.isEnabled('storage'));

	/** Settings of devices kept on the server: device profiles and a device's own (opt-in: only an explicit `device_profiles: true` counts). */
	const deviceProfiles = computed(() => statusStore.isEnabled('device_profiles'));

	/** Tunnels between devices in device profiles (opt-in: only an explicit `profile_tunnels: true` counts). */
	const profileTunnels = computed(() => statusStore.isEnabled('profile_tunnels'));

	/** Copies and cloud drives in device profiles (opt-in: only an explicit `profile_storage: true` counts). */
	const profileStorage = computed(() => statusStore.isEnabled('profile_storage'));

	/** Direct connections: tunnels from web pages, and the path of the others (opt-in: only an explicit `direct_connections: true` counts). */
	const directConnections = computed(() => statusStore.isEnabled('direct_connections'));

	/** The values that lists can be filtered by (opt-in: only an explicit `filter_values: true` counts). */
	const filterValues = computed(() => statusStore.isEnabled('filter_values'));

	/** Backups of device folders to add-only locations (opt-in: only an explicit `backups: true` counts). */
	const backups = computed(() => statusStore.isEnabled('backups'));
	/** Procy's own Google account that storage locations may use instead of a key; '' when the server doesn't offer it. */
	const procyStorageAccount = computed(() => {
		const status = statusStore.status as { storage_procy_account?: unknown; capabilities?: { storage_procy_account?: unknown } };
		const account = status?.storage_procy_account ?? status?.capabilities?.storage_procy_account;
		return typeof account === 'string' ? account : '';
	});

	return {
		backups, procyStorageAccount,
		has, canCreateTunnels, operator, usage, organizations, billing, signup, tunnelActivity,
		credentials, browserTerminal, sessionFiles, sshKeys, sshKeySigning, remoteDesktop, drives, sessionRecording, recordedTerminalAccess,
		recordedDesktopAccess, agentAccess, doorMembers, doorsFromServer, operatorMembers, operatorChangeEmails,
		deviceAccess, serverAttributes, storage, deviceProfiles, profileTunnels, profileStorage, filterValues, directConnections,
	};
};

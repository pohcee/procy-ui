export interface ILoginInput {
	username: string;
	password: string;
	remember_me: string;
	/** The organization picked at login when the user belongs to several (Postgres servers). */
	organization?: string;
	/** A new password, when the server says the current one has expired (sent with POST /login). */
	new_password?: string;
}
export interface UpdateSummary {
	title: string;
	description: string;
	reboot_required: boolean;
	is_security_update: boolean;
}
export interface UpdatesStatus {
	refreshed: Date;
	updates_available: number;
	security_updates_available: number;
	update_summaries: UpdateSummary[];
	reboot_pending: boolean;
}
export interface VaultStatus {
	init: 'uninitialized' | 'setup-completed';
	status: 'locked' | 'unlocked' | '';
	/** True when the server manages the vault key: no passphrase is needed. Absent otherwise. */
	managed?: boolean;
}

export interface ClientAuth {
	id: string;
	password: string;
}

export interface ClientAuthResponse {
	data: ClientAuth[];
	meta: Meta;
}
export interface Client {
	id: string;
	name: string;
	address?: string;
	/** Hostname the client connected with (Host header of its connection). */
	connected_host?: string;
	hostname?: string;
	os: string;
	os_full_name: string;
	os_version?: string;
	os_arch?: string;
	os_family: string;
	os_kernel: string;
	os_virtualization_system?: string;
	os_virtualization_role?: string;
	num_cpus?: number;
	cpu_family?: string;
	cpu_model?: string;
	cpu_model_name?: string;
	cpu_vendor?: string;
	mem_total?: number;
	timezone?: string;
	client_auth_id?: string;
	version?: string;
	disconnected_at: null;
	last_heartbeat_at?: Date;
	connection_state?: string;
	ipv4: string[];
	ipv6?: string[];
	tags: string[];
	/** The device's own list of allowed user groups (POST /clients/{id}/acl); null or absent for none. */
	allowed_user_groups?: string[] | null;
	tunnels?: Tunnel[];
	updates_status?: UpdatesStatus;
	client_configuration?: Record<string, unknown>;
	groups?: string[];
	labels?: Record<string, string>;
	/** What the device accepts (its [connections] settings); `reported` false for a client that said nothing. */
	connections?: { accept_from_server: boolean; accept_people: boolean; reported: boolean };
}
export interface ClientMetric {
	cpu_usage_percent: number;
	io_usage_percent: number;
	memory_usage_percent: number;
	timestamp: string;
}

export interface ClientMountpoint {
	mountpoints: Record<string, number>;
	timestamp: string;
}

export interface DiskUsage {
	mount: string;
	free: number;
	total: number;
	usedPercent: number;
}
export interface Meta {
	count: number;
}
export interface ClientsResponse {
	data: Client[];
	meta: Meta;
}
export interface ClientMetricsResponse {
	data: ClientMetric[];
	meta: Meta;
}
export interface ClientMountpointsResponse {
	data: ClientMountpoint[];
	meta: Meta;
}
/** Mirrors cgroups.ClientParams in the rport server. */
export interface ClientGroupParams {
	client_id?: string[] | null;
	name?: string[] | null;
	os?: string[] | null;
	os_arch?: string[] | null;
	os_family?: string[] | null;
	os_kernel?: string[] | null;
	hostname?: string[] | null;
	ipv4?: string[] | null;
	ipv6?: string[] | null;
	tag?: string[] | JobClientTags | null;
	version?: string[] | null;
	address?: string[] | null;
	client_auth_id?: string[] | null;
	connection_state?: string[] | null;
	/** Label key → patterns (servers with `device_access`). */
	label?: Record<string, string[]> | null;
}
export interface ClientGroup {
	id: string;
	description: string;
	num_clients: number;
	/** Members online now (when asked for in fields[client_groups]). */
	num_clients_connected?: number;
	clients_ids?: string[];
	client_ids?: string[];
	params?: ClientGroupParams | null;
	allowed_user_groups?: string[];
}
export interface ClientGroupResponse {
	data: ClientGroup[];
	meta: Meta;
}

export interface ClientResponse {
	data: Client;
}
export interface ServerStatus {
	auditlog: object;
	auth_header: boolean;
	caddy_integration_enabled: boolean;
	clients_auth_mode: string;
	clients_auth_source: string;
	clients_connected: number;
	clients_disconnected: number;
	connect_url: Array<string>;
	excluded_ports: Array<string>;
	fingerprint: string;
	group_permissions_enabled: boolean;
	monitoring_enabled: boolean;
	pairing_url: string;
	/** true when rportd serves pairing itself (pairing_url then needs the API token) */
	pairing_builtin?: boolean;
	/** Client version on the downloads site's stable channel (what the update script installs); '' or absent while unknown. */
	latest_client_version?: string;
	tunnel_host: string;
	tunnel_proxy_enabled: boolean;
	two_fa_delivery_method: string;
	two_fa_enabled: boolean;
	used_ports: Array<string>;
	users_auth_source: string;
	version: string;
	capabilities?: Partial<ServerCapabilities>;
	/** Sign in with a provider ([oidc]) is enabled on the server. */
	oidc_enabled?: boolean;
	/** Procy's own Google account that storage locations may use instead of a key (access "procy"); absent when not offered. */
	storage_procy_account?: string;
}
/**
 * Features the server offers (GET /api/v1/status → capabilities). A missing object or
 * field (older servers) means available; use useCapabilities() rather than reading it directly.
 */
export interface ServerCapabilities {
	vault_passphrase: boolean;
	port_tunnels: boolean;
	http_proxy_tunnels: boolean;
	subdomain_tunnels: boolean;
	browser_vnc: boolean;
	browser_rdp: boolean;
	monitoring: boolean;
	alerting: boolean;
	pairing: boolean;
	file_upload: boolean;
	scheduled_jobs: boolean;
	library: boolean;
	/** The requesting user is a platform operator (operator API). Reported only when true. */
	operator?: boolean;
	/** Usage metering is on (GET /usage). Reported only when true. */
	usage?: boolean;
	/** A login may belong to several organizations (Postgres): membership, invitations. Reported only when true. */
	organizations?: boolean;
	/** Self-service signup is on (Postgres with [signup] enabled). Reported only when true. */
	signup?: boolean;
	/** Billing plans and limits are on (Postgres with [billing] enabled): GET /billing, operator billing. Reported only when true. */
	billing?: boolean;
	/** Tunnel connections are recorded (GET /tunnel-activity; operator tunnel security in clusters). Reported only when true. */
	tunnel_activity?: boolean;
	/** Device credentials and preferences stored on the server. Reported only when true. */
	credentials?: boolean;
	/** A terminal in the browser (websocket remote sessions). Reported only when true. */
	browser_terminal?: boolean;
	/** Files of the device in a terminal window. Reported only when true. */
	session_files?: boolean;
	/** Personal SSH keys that terminals sign in with (GET /me/ssh-keys). Reported only when true. */
	ssh_keys?: boolean;
	/** The server signs with personal SSH keys for `procy ssh` (SshKey.cli). Reported only when true. */
	ssh_key_signing?: boolean;
	/** A remote desktop (RDP) in the browser. Reported only when true. */
	remote_desktop?: boolean;
	/** Folders of a device and shared drives on its network, mapped with `procy mount`. Reported only when true. */
	drives?: boolean;
	/** Copies of device folders to Google Cloud Storage and cloud drives on devices (GET /storage…). Reported only when true. */
	storage?: boolean;
	/** Terminal sessions in the browser can be recorded (GET /recordings). Reported only when true. */
	session_recording?: boolean;
	/** Devices whose connections need an administrator's approval (GET /access-requests/policies). Reported only when true. */
	access_requests?: boolean;
	/** The identities pinned to an account can be listed (GET /me/oidc-identities). Reported only when true. */
	oidc_identities?: boolean;
	/** Access requests may be for a recorded terminal only, and client groups may require it. Reported only when true. */
	recorded_terminal_access?: boolean;
	/**
	 * Access requests may also be for a recorded remote desktop or both, client groups may allow them, the kinds that
	 * can be chosen now are listed (GET /access-requests/kinds), and unrecorded desktops are listed and ended with the
	 * terminals on request. Reported only when true.
	 */
	recorded_desktop_access?: boolean;
	/** AI agents can be given tools (GET /agent-access/settings, the MCP endpoint /mcp). Reported only when true. */
	agent_access?: boolean;
	/** A tunnel between devices takes several entry and exit devices (entry_client_ids, exit_client_ids). Reported only when true. */
	door_members?: boolean;
	/** The server sets tunnels between devices up on devices with a new enough client, without lines in their config. */
	doors_from_server?: boolean;
	/** The operator API manages the platform operators too: their members, invitations and removal (opt-in). */
	operator_members?: boolean;
	/** The other operators (and one removed) are emailed when an operator is added, invited or removed (opt-in). */
	operator_change_emails?: boolean;
	/** Who can reach a device (GET /clients/{id}/access) and adding devices to device-list groups (pohcee/procy#107). Reported only when true. */
	device_access?: boolean;
	/** Tags and labels are kept by the server and can be edited while the device is offline. Reported only when true. */
	server_attributes?: boolean;
	/** Device profiles, and settings of devices kept on the server (GET /device-profiles, /clients/{id}/settings). Reported only when true. */
	device_profiles?: boolean;
	/** Tunnels between devices in device profiles. */
	profile_tunnels?: boolean;
	/** Copies and cloud drives in device profiles. */
	profile_storage?: boolean;
	/** What lists can be filtered by: GET /auditlog/values, /tunnel-activity/values and /recordings/values. */
	filter_values?: boolean;
	/** Backups: the newest set of a device's backup folder copied to an add-only location on a schedule (GET /backups). */
	backups?: boolean;
	/** Direct connections: `path` of tunnels between devices, /direct-tunnels, /clients/{id}/direct, /organization/direct. */
	direct_connections?: boolean;
}
export interface TwoFa {
	send_to: string;
	delivery_method: string;
	totp_key_status: string;
}
export interface ApiLoginResponse {
	data: ILoginResponse;
}
export interface ILoginResponse {
	token: string;
	two_fa: TwoFa;
	/** Several organizations and no token: the user must pick one (Postgres servers). */
	organizations?: { id: string; name: string }[];
}
export interface ProfileResponse {
	data: Profile;
}
export interface Profile {
	username: string;
	password_expired: boolean;
	groups: string[];
	two_fa_send_to: string;
	effective_user_permissions: Permissions;
	group_permissions_enabled: boolean;
	/** How this login may sign in here (Postgres servers; omitted standalone). */
	sign_in?: 'both' | 'password' | 'oidc' | 'service';
	/** How the current session signed in. */
	auth_method?: 'password' | 'oidc';
	/** The id of the provider the current session signed in with (auth_method oidc; newer servers). */
	auth_provider?: string;
	/** An identity of a sign-in provider (Google, Microsoft, …) is linked (pinned) to this login. */
	oidc_linked?: boolean;
	/** The account has a password (newer servers; missing: unknown). DELETE /me/password removes it. */
	has_password?: boolean;
}
export interface UserListResponse {
	data: User[];
}
export interface Permissions {
	commands: boolean;
	monitoring: boolean;
	scheduler: boolean;
	/** @deprecated Merged into `commands`; only present on older responses. */
	scripts?: boolean;
	tunnels: boolean;
	uploads: boolean;
	vault: boolean;
	auditlog: boolean;
	/** List and replay terminal recordings (servers with `session_recording`). */
	recordings?: boolean;
}
export interface EffectiveExtendedPermissions {
	tunnels_restricted: object;
	commands_restricted: object;
}
export interface User {
	username: string;
	password_expired: boolean;
	groups: string[];
	two_fa_send_to: string;
	effective_user_permissions: Permissions;
	effective_extended_permissions: EffectiveExtendedPermissions;
	/** How the user may sign in to this organization (Postgres servers; omitted standalone). */
	sign_in?: 'both' | 'password' | 'oidc' | 'service';
	/** An identity of a sign-in provider is linked (pinned) to this login (Postgres servers). */
	oidc_linked?: boolean;
	/** The ids of the providers linked to this login (newer servers with several providers). */
	oidc_providers?: string[];
	/** The member is a platform operator of the server (servers with operators; omitted otherwise). */
	operator?: boolean;
	/** A platform operator added the member through the operator API (servers with operators; omitted otherwise). */
	added_by_operator?: boolean;
	/** With `operator` or `added_by_operator`: a notice about the member went to other administrators. */
	operator_notice?: boolean;
}

export interface UserPayload {
	username: string;
	groups: string[];
	/** Optional where the user signs in with a provider only. */
	password?: string;
	sign_in?: 'both' | 'password' | 'oidc' | 'service';
}

export interface UserGroup {
	name: string;
	permissions: Permissions;
}

export interface UserGroupResponse {
	data: UserGroup[];
}

export interface Status {
	auditlog: Auditlog;
	auth_header: boolean;
	caddy_integration_enabled: boolean;
	clients_auth_mode: string;
	clients_auth_source: string;
	clients_connected: number;
	clients_disconnected: number;
	connect_url: string[];
	excluded_ports: string[];
	fingerprint: string;
	group_permissions_enabled: boolean;
	monitoring_enabled: boolean;
	pairing_url: string;
	/** true when rportd serves pairing itself (pairing_url then needs the API token) */
	pairing_builtin?: boolean;
	tunnel_host: string;
	tunnel_proxy_enabled: boolean;
	two_fa_delivery_method: string;
	two_fa_enabled: boolean;
	used_ports: string[];
	users_auth_source: string;
	version: string;
	capabilities?: Partial<ServerCapabilities>;
}

export interface Auditlog {
	enabled: boolean;
	rotation: string;
}
export interface StatusResponse {
	data: Status;
}
export interface Tunnel {
	name: string;
	protocol: string;
	lhost: string;
	lport: string;
	lport_random: boolean;
	rhost: string;
	rport: string;
	scheme: string;
	acl: string;
	idle_timeout_minutes: number;
	auto_close: number;
	http_proxy: boolean;
	host_header: string;
	auth_user: string;
	auth_password: string;
	tunnel_url: string;
	id: string;
	client_id: string;
	created_at: Date;
	/** The server holding the tunnel, when several share the devices; else the status says where tunnels are. */
	tunnel_host?: string;
	/** Payload bytes carried so far; only on servers with usage metering. */
	bytes?: { to_user: number; to_device: number };
}
export interface TunnelFurtherOptions {
	'idle-timeout-minutes': number;
	'is_service_forwarding': boolean;
	'protocol': string;
}
export interface StoredTunnel {
	id: string;
	name: string;
	acl: string;
	created_at: Date;
	public_port: number;
	remote_ip: string;
	remote_port: number;
	scheme: string;
	further_options: TunnelFurtherOptions;
}

export interface TunnelResponse {
	data: Tunnel[];
}

export interface StoredTunnelResponse {
	data: StoredTunnel[];
	meta: Meta;
}
export interface UserSession {
	expires_at: Date;
	ip_address: string;
	last_access_at: Date;
	session_id: number;
	user_agent: string;
	username: string;
}
export interface UserSessionResponse {
	data: UserSession[];
}

export interface APIToken {
	prefix: string;
	scope: string;
	name: string;
	created_at: Date;
	expires_at: Date;
	token?: string;
}
export interface APITokensResponse {
	data: APIToken[];
}

export interface APITokenResponse {
	data: APIToken;
}
export interface IpResponse {
	data: {
		ip: string;
	};
}
export interface APITokenPayload {
	expires_at: Date;
	name: string;
	scope: string;
	prefix?: string;
}

export interface AuditLog {
	timestamp: Date;
	username: string;
	remote_ip: string;
	application: string;
	action: string;
	affected_id: string;
	client_id: string;
	client_hostname: string;
	request: string;
	response: string;
}
export interface AuditLogResponse {
	data: AuditLog[];
	meta: Meta;
}

export interface FilePayload {
	upload: string;
	client_id: string;
	group_id?: string;
	tags?: JobClientTags;
	dest: string;
	force: string;
	sync: string;
	mode: string;
	user: string;
	group: string;
}
export type INstallerOptionId = 'remote' | 'sudoright' | 'filetransfer' | 'sudotransfer' | 'tacoscript';
export type TunnelOptionId = 'ssh' | 'rdp' | 'vnc' | 'realvnc' | 'http' | 'https' | 'other' | 'forwarding';
export interface InstallerOption {
	id: INstallerOptionId;
	label: string;
	flag: string;
	platformSupport?: 'all' | 'linux';
}
export interface TunnelOption {
	id: TunnelOptionId;
	label: string;
	ports: string;
}
export interface InstallerResponse {
	installers: {
		linux: string;
		windows: string;
	};
	pairing_code: string;
}

export interface TunnelFormState {
	service: string;
	forwardingService?: string;
	forwardDestination?: string;
	port: number;
	storeInLibrary: boolean;
	protocol: 'tcp' | 'udp' | 'tcp+udp';
	name?: string;
	lport?: number;
	lport_random?: 'random' | 'specify';
	acl_model: 'current' | 'specific' | 'anyone';
	acl_risk: boolean;
	http_proxy?: boolean;
	auth_user?: string;
	auth_password?: string;
	host_header?: string;
	acl: string;
	skip_idle_timeout: boolean;
	idle_timeout_minutes: number;
	autoclose_enable: boolean;
	autoclose_hour: number;
	autoclose_minute: number;
}

export interface TunnelPayload {
	'local'?: string;
	'remote': string;
	'scheme': string;
	'acl': string;
	'check_port'?: string;
	'idle-timeout-minutes'?: number;
	'auto-close'?: string;
	'protocol': 'tcp' | 'udp' | 'tcp+udp';
	'skip-idle-timeout'?: number;
	'http_proxy'?: boolean;
	'host_header'?: string;
	'auth_user'?: string;
	'auth_password'?: string;
}

/** The OS keys of a library entry: the client's `os_kernel` values. */
export type LibraryOS = 'linux' | 'windows' | 'darwin';

/** How an implementation runs; `auto` resolves like `utils/runKind.ts` does. */
export type EntryImplementationKind = 'auto' | 'command' | 'script';

export interface EntryImplementation {
	kind: EntryImplementationKind;
	code: string;
	interpreter: string;
	is_sudo: boolean;
	cwd: string;
	timeout_sec: number;
}

export type EntryImplementations = Partial<Record<LibraryOS, EntryImplementation>>;

/** A library entry as the server returns it (`implementations` is missing from the list). */
export interface LibraryEntryRecord {
	id: string;
	name: string;
	description: string;
	tags: string[];
	active_version: number;
	builtin_key?: string | null;
	os: LibraryOS[];
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
	deleted_at?: string;
	deleted_by?: string;
	implementations?: EntryImplementations;
}

export interface EntryContent {
	name: string;
	description: string;
	tags: string[];
	implementations: EntryImplementations;
}

export interface LibraryEntryPayload {
	name: string;
	description: string;
	tags: string[];
	implementations: EntryImplementations;
	message?: string;
	/** Required when saving an existing entry. */
	base_version?: number;
}

export interface EntryVersion {
	entry_id: string;
	version: number;
	created_at: string;
	created_by: string;
	message: string;
	changed: string[];
	/** Only when reading a single version. */
	content?: EntryContent;
}

export interface LibraryEntriesResponse {
	data: LibraryEntryRecord[];
	meta: { count: number };
}

export type QueryParams = {
	[key: string]: string | number | boolean | undefined | null;
};

export interface TunnelOptionsState {
	skip_idle_timeout: boolean;
	idle_timeout_minutes: number;
	autoclose_enable: boolean;
	autoclose_hour: number;
	autoclose_minute: number;
}

export interface TunnelOptionsProps {
	modelValue: TunnelOptionsState;
	disabled?: boolean;
	errors?: Record<string, string>;
}
export interface CommandResult {
	jid: string;
	status?: string;
	finished_at?: Date;
	client_id: string;
	client_name: string;
	command?: string;
	cwd?: string;
	interpreter?: string;
	pid?: number;
	started_at?: Date;
	created_by?: string;
	timeout_sec?: number;
	multi_job_id?: string;
	schedule_id?: null;
	error?: string;
	result: Result;
	is_sudo?: boolean;
	is_script?: boolean;
	stream_result?: boolean;
	/** Set on runs of a library entry. */
	library_entry_id?: string;
	library_version?: number;
	/** The OS implementation that ran (a library `os_kernel` value). */
	os?: string;
}

export interface Result {
	stdout: string;
	stderr: string;
	summary: string;
}

export interface JobClientTags {
	tags: string[];
	operator: 'AND' | 'OR';
}

export interface ScheduleDetails {
	client_ids: string[];
	group_ids: string[];
	tags?: JobClientTags | null;
	command?: string;
	script?: string;
	/** Set on schedules of type 'library'; command, script, interpreter, cwd, is_sudo and timeout are then ignored. */
	library_entry_id?: string;
	/** Type 'backup': the backup it runs. */
	backup_id?: string;
	/** Type 'backup': a device profile's backup entry, run on each device of the profile. */
	profile_backup_id?: string;
	/** Type 'backup': the same two, as the server reads them. */
	details?: { backup_id?: string; profile_backup_id?: string } | null;
	interpreter?: string;
	cwd?: string;
	is_sudo: boolean;
	timeout_sec: number;
	execute_concurrently: boolean;
	abort_on_error?: boolean | null;
	overlaps: boolean;
}

export interface ScheduleExecution {
	started_at: Date | null;
	client_count: number | null;
	success_count: number | null;
	status: string | null;
	summary: string | null;
	/** Why the run failed before or instead of running (e.g. a deleted library entry). */
	error?: string | null;
}

export interface Schedule extends ScheduleDetails {
	id: string;
	created_at: Date;
	created_by: string;
	name: string;
	schedule: string;
	type: ScheduleType;
	last_execution?: ScheduleExecution | null;
}

export interface SchedulePayload extends ScheduleDetails {
	name: string;
	schedule: string;
	type: ScheduleType;
}

/** `backup` runs a backup (backup_id) or the backups of a device profile's entry on all its devices (profile_backup_id). */
export type ScheduleType = 'command' | 'script' | 'library' | 'backup';

/** A schedule that runs a library entry. */
export interface EntryUsedBy {
	id: string;
	name: string;
}

export interface ScheduleResponse {
	data: Schedule[];
	meta: Meta;
}

export interface VaultItem {
	id: number;
	client_id: string;
	required_group: string;
	key: string;
	value?: string;
	type: 'text' | 'secret' | 'markdown' | 'string';
	created_at: Date;
	updated_at: Date;
	created_by: string;
	updated_by?: string | null;
}

export interface VaultItemPayload {
	client_id: string;
	required_group: string;
	key: string;
	value: string;
	type: 'text' | 'secret' | 'markdown' | 'string';
}

export interface VaultItemResponse {
	data: VaultItem[];
	meta: Meta;
}

export type CredentialType = 'ssh' | 'rdp' | 'smb';
export type CredentialSecretKind = 'none' | 'password' | 'private_key';

/** Where a credential may be used and how. Missing fields mean the device itself and the usual port. */
export interface CredentialSettings {
	host?: string;
	port?: number;
	/** SSH: typed into the shell after signing in. */
	first_command?: string;
	/**
	 * RDP: whether the machine must offer network level authentication (NLA) before it gets the password. '' asks for it
	 * except on a device that isn't Windows, 'nla' always, 'tls' never.
	 */
	security?: '' | 'nla' | 'tls';
	/** RDP: one of DESKTOP_KEYBOARDS; wins over the user's own choice. */
	keyboard?: string;
	/** RDP: the machine's own screen instead of a new session. */
	console?: boolean;
	/** SMB: the name of the shared folder. */
	share?: string;
	/** SMB: nobody who uses it can change files. */
	read_only?: boolean;
}

/** A saved sign-in of a device (GET /clients/{id}/credentials). Never carries the secret. */
export interface Credential {
	id: number;
	client_id: string;
	type: CredentialType;
	username: string;
	domain: string;
	label: string;
	secret_kind: CredentialSecretKind;
	has_passphrase: boolean;
	/** SHA256:… of a private key's public half. */
	fingerprint: string;
	default: boolean;
	required_group: string;
	settings: CredentialSettings;
	created_at: string;
	updated_at: string;
	created_by: string;
	updated_by: string;
}

/** Body of POST and PUT. On PUT an empty `secret_kind` keeps the stored secret. */
export interface CredentialInput {
	type: CredentialType;
	username: string;
	domain: string;
	label: string;
	default: boolean;
	required_group: string;
	settings: CredentialSettings;
	secret_kind: CredentialSecretKind | '';
	password?: string;
	private_key?: string;
	passphrase?: string;
}

/** A mapped drive (GET /drives and /clients/{id}/drives). */
export interface Drive {
	id: string;
	client_id: string;
	kind: 'sftp' | 'smb';
	/** '' = the device itself. */
	host: string;
	port: number;
	/** SMB only. */
	share: string;
	/** SFTP: absolute, '' = the home folder. SMB: inside the share. */
	path: string;
	/** Signed in to the device or shared drive as. */
	account: string;
	/** Who mapped it. */
	user: string;
	computer: string;
	/** The drive letter or folder on that computer. */
	mounted_as: string;
	read_only: boolean;
	encrypted: boolean;
	started_at: string;
	bytes_read: number;
	bytes_written: number;
	unsaved_files: number;
	unsaved_bytes: number;
}

/** An own SSH key (GET /me/ssh-keys). The private half never leaves the server. */
export interface SshKey {
	id: number;
	name: string;
	/** The username it signs in with everywhere, or '' when that depends on the device. */
	username: string;
	/** A line for authorized_keys. */
	public_key: string;
	/** SHA256:… of the public half. */
	fingerprint: string;
	/** The passphrase is asked for when the key is used; the server doesn't have it. */
	has_passphrase: boolean;
	/** A password change in this session deletes the key. Missing when false. */
	ends_with_password_change?: boolean;
	default: boolean;
	/** `procy ssh` may sign in with it, from any computer the user is signed in on. Missing on older servers. */
	cli?: boolean;
	created_at: string;
	updated_at: string;
	last_used_at: string | null;
}

/**
 * Why a new key needs a passphrase (GET /me/ssh-keys meta.passphrase_reason): somebody else may know the account's
 * password, or how the user signs in changed after this session signed in. '' when it is optional.
 */
export type PassphraseReason = '' | 'password' | 'old_session';

/** Whether new keys need a passphrase here (optional on older servers). */
export interface PassphraseRule {
	required: boolean;
	reason: PassphraseReason;
}

export interface SshKeyOverview {
	keys: SshKey[];
	/** How many of the user's keys in other organizations a password change in this session deletes. */
	endElsewhere: number;
	passphrase: PassphraseRule;
}

/** What administrators see of somebody's SSH key (GET /users/{user}/ssh-keys). */
export type SshKeySummary = Pick<SshKey, 'id' | 'name' | 'fingerprint' | 'created_at' | 'last_used_at'>;

/** Body of POST /me/ssh-keys: either `generate` or a `private_key`. */
export interface SshKeyInput {
	name: string;
	username: string;
	default: boolean;
	generate?: boolean;
	private_key?: string;
	passphrase?: string;
	all_organizations?: boolean;
	/** Usable by `procy ssh`; the server's default is true for a generated key, false for an imported one. */
	cli?: boolean;
}

export type SshKeyChange = Pick<SshKeyInput, 'name' | 'username' | 'default' | 'cli'>;

/** A new key, and what became of it in the user's other organizations if that was asked for. */
export interface AddedSshKey extends SshKey {
	organizations?: { id: string; name: string; added: boolean; reason?: string }[];
}

/** GET /clients/{id}/ssh-username: the username to sign in with, and where it comes from. */
export interface SshUsername {
	username: string;
	source: 'credential' | 'ssh-user' | '';
}

export interface ConvertedCredential {
	client_id: string;
	client_name: string;
	username: string;
	has_password: boolean;
	required_group: string;
}

/** POST /credentials/convert-legacy: what was (or, in a dry run, would be) moved from ssh-user and ssh-pass. */
export interface ConvertLegacyResult {
	dry_run: boolean;
	converted: ConvertedCredential[] | null;
	skipped: { client_id: string; client_name: string; reason: string }[] | null;
}

export interface TotP {
	secret: string;
	qr: string;
}

/** Mirrors AuthProviderInfo in the rport server (GET /api/v1/auth/provider). */
export interface AuthProviderInfo {
	auth_provider: string;
	settings_uri: string;
	device_settings_uri?: string;
	max_token_lifetime: number;
	/**
	 * Sign in with a provider, when the server has [oidc] enabled: the first (default) provider, and on newer servers
	 * the list of all.
	 */
	oidc?: {
		enabled: boolean;
		button_label?: string;
		login_url?: string;
		providers?: { id: string; type: string; button_label?: string; login_url?: string }[];
	};
	/** Analytics of the public pages, when the server has [api] gtm_container_id (utils/analytics.ts). */
	analytics?: { gtm_container_id: string };
}

export interface AuthProviderResponse {
	data: AuthProviderInfo;
}

/** Mirrors api.ErrorPayload in the rport server (uniform error response body). */
export interface ApiErrorItem {
	code: string;
	title: string;
	detail: string;
}

export interface ApiErrorResponse {
	errors: ApiErrorItem[];
}

// ---- Cloud storage ----------------------------------------------------------------------------------------------
// Copies of a device's folders to a Google Cloud Storage bucket, and cloud drives on devices. The JSON of the server's
// /api/v1/storage… endpoints (server/storageapi.md); the logic is in utils/storage.ts.

/** `procy`: Procy's own Google account, offered when GET /status has storage_procy_account. */
export type StorageAccess = 'key' | 'device' | 'procy';

/** A bucket and how devices reach it (GET /storage/locations). */
export interface StorageLocation {
	id: string;
	name: string;
	kind: 'gcs';
	bucket: string;
	/** '' or ends with '/'. */
	prefix: string;
	access: StorageAccess;
	/** key access: the service account's e-mail address. The key itself is never sent back. */
	key_email?: string;
	/** GET /storage/locations (administrators): whether a key is stored, and what uses the location. */
	has_key?: boolean;
	used_by?: StorageUse[];
	/** Devices can only add and read files, never replace or delete them (backups need this). */
	add_only?: boolean;
	created_by?: string;
	created_at?: string;
	updated_at?: string;
}

/** POST /storage/locations, PUT /storage/locations/{id}. `key` (the JSON key file) only when given; empty keeps the one stored. */
export interface StorageLocationInput {
	name: string;
	bucket: string;
	prefix: string;
	access: StorageAccess;
	key?: string;
	add_only?: boolean;
}

/** POST /storage/locations/{id}/check (and /storage/locations/check for a location not saved yet). */
export interface StorageCheck {
	read: boolean;
	write: boolean;
	delete: boolean;
	/** Days deleted objects can be restored (the bucket's soft-delete policy); 0 = off, null = unknown. */
	soft_delete_days: number | null;
	/** Why something failed, as Google said it. */
	error?: string;
	/** An add-only location: whether a device's token could delete the check file (false is right); null untried. */
	add_only?: boolean;
	device_delete?: boolean | null;
	/** Access "procy": the bucket has the organization's label. When false, `error` is the command that sets it. */
	marked?: boolean;
}

/** What uses a location: `used_by` of a location, and of the 409 location_in_use of DELETE /storage/locations/{id}. */
export interface StorageUse { kind: 'copy' | 'drive' | 'backup'; id: string; client_id: string; client_name?: string; name?: string }

/** Path errors a device reported, at most 20. */
export interface StoragePathError { path: string; message: string }

export type StorageCopyState = 'waiting' | 'scanning' | 'copying' | 'up_to_date' | 'held' | 'paused' | 'error' | 'refused';

/** A copy as the device last reported it (share/storage CopyStatus). */
export interface StorageCopyStatus {
	state: StorageCopyState;
	held_reason?: 'source_missing' | 'source_empty' | 'too_many_deletes' | 'bucket_empty' | 'new_index' | 'storage_full' | string;
	held_deletes?: number;
	last_run_started?: string;
	last_run_finished?: string;
	next_run?: string;
	files: number;
	bytes: number;
	pending_files?: number;
	pending_bytes?: number;
	bytes_per_sec?: number;
	conflicts?: number;
	errors?: StoragePathError[];
	message?: string;
}

/**
 * The status of a copy or cloud drive (the server's ItemStatus): `pending` until the device answered, `refused` when
 * it or the server refused the item, else the device's last reported state with its report in `copy` or `drive`.
 */
export interface StorageItemStatus {
	state: 'pending' | 'refused' | StorageCopyState | StorageDriveState;
	/** The device isn't connected: this is what it said last. */
	stale?: boolean;
	seen_at?: string | null;
	/** "config", "disabled", "unsupported", "invalid", or "server" (the server couldn't send it; `message` says why). */
	refused?: string;
	message?: string;
	copy?: StorageCopyStatus | null;
	drive?: StorageDriveStatus | null;
}

export type StorageDirection = 'upload' | 'download' | 'both';
export type StorageDeletions = 'keep' | 'mirror';
export type StorageConflicts = 'keep_both' | 'newer' | 'device' | 'bucket';

/** The settings of a copy, as sent and as returned. */
export interface StorageCopyInput {
	location_id: string;
	/** Inside the location's folder: '' or ends with '/'. */
	prefix: string;
	source_kind: 'folder' | 'share';
	/** folder: absolute path on the device; share: the folder inside the shared drive ('' = all of it). */
	source_path: string;
	/** share: the saved shared drive (an smb credential of the device); 0 or absent for a folder. */
	credential_id?: number;
	direction: StorageDirection;
	/** One-way copies only. */
	deletions?: StorageDeletions;
	/** Both ways only. */
	conflicts?: StorageConflicts;
	interval_s: number;
	/** "HH:MM", device time; both empty = any time. */
	window_from?: string;
	window_to?: string;
	/** 0 = no limit. */
	rate_kbps?: number;
	skip: string[];
	max_delete_pct: number;
}

/** GET /clients/{id}/storage/copies, and in GET /storage. */
export interface StorageCopy extends StorageCopyInput {
	id: string;
	client_id: string;
	client_name?: string;
	location_name?: string;
	/** The device profile that made it and changes it; '' or absent for one that people keep. */
	profile_id?: string;
	profile_name?: string;
	paused: boolean;
	run_requested_at?: string;
	continue_requested_at?: string;
	created_by?: string;
	created_at?: string;
	updated_at?: string;
	status?: StorageItemStatus | null;
}

export type StorageDriveState = 'mounted' | 'mounting' | 'not_mounted' | 'stopping';

/** A cloud drive as the device last reported it (share/storage DriveStatus). */
export interface StorageDriveStatus {
	state: StorageDriveState;
	message?: string;
	cache_bytes: number;
	unsaved_files: number;
	unsaved_bytes: number;
	conflicts?: number;
	errors?: StoragePathError[];
}

export interface StorageDriveInput {
	location_id: string;
	prefix: string;
	/** "Z:" or an absolute, empty folder. */
	mount: string;
	read_only: boolean;
	all_users: boolean;
	cache_max_mb: number;
	cache_min_free_mb: number;
	cache_age_h: number;
	save_after_s: number;
	fresh_s: number;
}

export interface StorageDrive extends StorageDriveInput {
	id: string;
	client_id: string;
	client_name?: string;
	location_name?: string;
	profile_id?: string;
	profile_name?: string;
	created_by?: string;
	created_at?: string;
	updated_at?: string;
	status?: StorageItemStatus | null;
}

/** What the server knows of a device's cloud storage (its DeviceView), so that the tab can say why it is greyed. */
export interface StorageDeviceInfo {
	client_id?: string;
	name?: string;
	connected?: boolean;
	client_version?: string;
	/** Its client said at its last connect that it takes cloud storage. */
	supported: boolean;
	/** Why not: "client_too_old" (older, or [storage] enabled = false), "never_connected". */
	reason?: 'client_too_old' | 'never_connected' | string;
	/** "copy", and "drive" with a usable procy program; empty until it said. */
	features?: string[];
	/** The version of the procy program beside its client; '' none found or not said yet. */
	procy?: string;
	seen_at?: string | null;
	pushed_at?: string | null;
	/** What the server couldn't send it last time. */
	push_error?: string;
}

/** GET /clients/{id}/storage: the device and its copies and cloud drives. */
export interface DeviceStorage {
	device: StorageDeviceInfo;
	copies: StorageCopy[];
	drives: StorageDrive[];
}

/** GET /storage: every copy and cloud drive the user can see, for the Tunnels page. */
export interface StorageOverview {
	locations: StorageLocation[];
	copies: StorageCopy[];
	drives: StorageDrive[];
}

// ---- Backups ----------------------------------------------------------------------------------------------------
// The newest set of a device's backup folder, copied to an add-only storage location when a schedule says so; Procy
// keeps the latest few and one per week. The JSON of /api/v1/backups… (server/cloudstorage/API.md); read through
// utils/backups.ts, which also holds the logic.

export type BackupState = 'ok' | 'running' | 'waiting_device' | 'late' | 'error' | 'smaller' | 'paused' | 'never_ran' | 'unsupported';

/** POST /backups, PUT /backups/{id}. */
export interface BackupInput {
	name: string;
	client_id: string;
	location_id: string;
	/** Folder in the location; '' for the default, <device>/<name>/. */
	prefix?: string;
	source_path: string;
	/** Which entries of the source folder are sets: a slash glob of at most 4 parts. */
	pattern: string;
	/** A set is finished when nothing in it changed for this long. */
	settle_s: number;
	rate_kbps: number;
	skip: string[];
	keep_latest: number;
	keep_weekly: number;
	/** Email when no complete set arrived for this long; 0 = never. */
	alert_after_h: number;
	paused?: boolean;
}

export type BackupSetState = 'complete' | 'smaller' | 'deleting' | 'deleted';

/** One backup the site made, as it arrived in the bucket (GET /backups/{id}/sets). */
export interface BackupSet {
	name: string;
	/** The newest modified time in it. */
	made_at: string | null;
	/** When the server found all of it in the bucket. */
	completed_at: string | null;
	files: number;
	bytes: number;
	state: BackupSetState;
	/** Why it is kept now; '' when it isn't. */
	kept_as: 'latest' | 'weekly' | '';
	/** Smaller than usual, and accepted by an administrator. */
	accepted: boolean;
	deleted_at?: string | null;
	/** Why deleting it failed (it is tried again). */
	message: string;
}

/** A run of a backup: by a schedule or Run now (GET /backups/{id}/runs). */
export interface BackupRun {
	id?: string;
	requested_at: string | null;
	/** The user, or "schedule". */
	requested_by: string;
	started_at: string | null;
	finished_at: string | null;
	/** requested, running, verifying, succeeded, nothing_new, failed. */
	state: string;
	set_name?: string;
	made_at?: string | null;
	files?: number;
	bytes?: number;
	message?: string;
	/** '' for Run now. */
	schedule_id?: string;
}

/** A schedule that runs a backup. */
export interface BackupSchedule {
	id: string;
	name: string;
	/** The cron expression, when known (from GET /schedules). */
	schedule: string;
}

export interface Backup extends BackupInput {
	id: string;
	client_name: string;
	location_name: string;
	/** The folder in the location, as it is (the default filled in). */
	prefix: string;
	paused: boolean;
	state: BackupState;
	/** What went wrong, as the device or server said it. */
	message: string;
	last_set: BackupSet | null;
	/** How many sets are in the bucket now, and their size. */
	kept_count: number;
	kept_bytes: number;
	run_requested_at: string | null;
	/** When it became late; null when it isn't. */
	late_since: string | null;
	/** Its device's client takes backups. */
	supported: boolean;
	connected: boolean;
	schedules: BackupSchedule[];
	last_run: BackupRun | null;
	/** Made by a device profile: only Run now and pausing work here. */
	profile_id: string;
	profile_name: string;
	created_at: string | null;
	created_by: string;
}

// ---- Operator-enabled features --------------------------------------------------------------------------------------
// Features that cost the server's operator per organization (Procy storage, desktop recordings): on multi-tenant
// servers only the operators turn them on, and an organization's administrators can ask for them. GET /features;
// the logic is in utils/features.ts.

export type FeatureKey = 'procy_storage' | 'desktop_recordings';

/** An organization's request to have a feature turned on. One open request per feature. */
export interface FeatureRequest {
	id: string;
	status: 'open' | 'declined';
	message?: string;
	/** The operator's answer when declined. */
	answer?: string;
	created_at: string;
	created_by: string;
}

/** GET /features (and /operator/organizations/{id}/features). */
export interface FeatureState {
	key: FeatureKey | string;
	enabled: boolean;
	/** Only the operators turn it on (multi-tenant servers). False on standalone servers, where every feature is on. */
	operator_controlled: boolean;
	settings?: { limit_bytes?: number | null } | null;
	request?: FeatureRequest | null;
}

/** GET /operator/feature-requests: a request with its organization. */
export interface OperatorFeatureRequest extends FeatureRequest {
	key: FeatureKey | string;
	organization_id: string;
	organization_name?: string;
}

// ---- Shared storage -------------------------------------------------------------------------------------------------
// One storage place per organization (its own key-based location or Procy storage) that devices copy into and people
// open as a drive with `procy mount shared`. GET /shared-storage…; the logic is in utils/sharedStorage.ts.

export type SharedAccess = 'read' | 'write';

/** Procy storage of the organization: what it holds, its limit, and when it is deleted. */
export interface ProcyStorageUsage {
	bytes: number;
	limit_bytes: number;
	measured_at?: string | null;
	full: boolean;
	/** Set when the folder is to be deleted (turned off, moved away, organization deleted). */
	delete_after?: string | null;
}

/** GET /shared-storage. */
export interface SharedStorageSettings {
	enabled: boolean;
	name: string;
	place: 'procy' | 'location';
	/** place = location: a key-based storage location. */
	location_id?: string;
	/** In the location: '' or ends with '/'. */
	folder?: string;
	my_access: SharedAccess | 'none';
	procy?: ProcyStorageUsage | null;
	/** The server offers Procy storage (it has a bucket for it). */
	procy_offered?: boolean;
	/** Why shared storage, turned on, can't be used now. */
	problem?: string;
}

/** PUT /shared-storage. */
export interface SharedStorageInput {
	enabled: boolean;
	name: string;
	place: 'procy' | 'location';
	location_id?: string;
	folder?: string;
	confirm?: boolean;
}

/** The 409 confirm_place_change of PUT /shared-storage: what the change affects. */
export interface PlaceChangeImpact {
	copies: number;
	drives: number;
	sessions: number;
	schedules_procy_deletion: boolean;
}

/** GET/PUT /shared-storage/rules. */
export interface SharedStorageRule {
	id?: string;
	/** A user group. */
	group: string;
	/** '' = everything, else ends with '/'. */
	folder: string;
	access: SharedAccess;
}

/** GET /shared-storage/sessions: a person's open drive. */
export interface SharedStorageSession {
	id: string;
	username: string;
	computer: string;
	mount: string;
	read_only: boolean;
	opened_at?: string;
	seen_at?: string | null;
	/** Not heard from for 30 minutes (listed until it ends, for up to 7 days). */
	stale?: boolean;
	bytes_written?: number;
	bytes_read?: number;
}

/** GET /shared-storage/deleted: a deleted or overwritten file that can be restored. */
export interface SharedDeletedObject {
	name: string;
	size: number;
	generation: number | string;
	deleted_at: string;
	hard_delete_at: string;
}

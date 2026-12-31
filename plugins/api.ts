import { $fetch } from 'ofetch';
import type { FetchOptions } from 'ofetch';
import AuthModule from '~/repository/modules/auth';
import { setAuthCookies } from '~/stores/auth';
import { readAuthToken } from '~/utils/authToken';
import ClientsModule from '~/repository/modules/clients';
import GroupsModule from '~/repository/modules/groups';
import UsersModule from '~/repository/modules/users';
import UserGroupsModule from '~/repository/modules/user-groups';
import ProfileModule from '~/repository/modules/profile';
import ClientAuthModule from '~/repository/modules/client-auth';
import StatusModule from '~/repository/modules/status';
import TunnelsModule from '~/repository/modules/tunnels';
import VaultModule from '~/repository/modules/vault';
import LibraryModule from '~/repository/modules/library';
import SchedulesModule from '~/repository/modules/schedules';
import AuditLogModule from '~/repository/modules/auditlog';
import FilesModule from '~/repository/modules/files';
import NotificationsModule from '~/repository/modules/notifications';
import JobsModule from '~/repository/modules/jobs';
import OperatorModule from '~/repository/modules/operator';
import UsageModule from '~/repository/modules/usage';
import MembershipModule from '~/repository/modules/membership';
import SignupModule from '~/repository/modules/signup';
import BillingModule from '~/repository/modules/billing';
import AccountModule from '~/repository/modules/account';
import TunnelActivityModule from '~/repository/modules/tunnelActivity';
import CliLoginModule from '~/repository/modules/cliLogin';
import CredentialsModule from '~/repository/modules/credentials';
import DirectModule from '~/repository/modules/direct';
import DoorsModule from '~/repository/modules/doors';
import DrivesModule from '~/repository/modules/drives';
import SshKeysModule from '~/repository/modules/sshKeys';
import PreferencesModule from '~/repository/modules/preferences';
import SessionFilesModule from '~/repository/modules/sessionFiles';
import RecordingsModule from '~/repository/modules/recordings';
import AccessRequestsModule from '~/repository/modules/accessRequests';
import AgentAccessModule from '~/repository/modules/agentAccess';
import GroupAccessModule from '~/repository/modules/groupAccess';
import DeviceAccessModule from '~/repository/modules/deviceAccess';
import DeviceProfilesModule from '~/repository/modules/deviceProfiles';
import StorageModule from '~/repository/modules/storage';
import FeaturesModule from '~/repository/modules/features';
import SharedStorageModule from '~/repository/modules/sharedStorage';
import BackupsModule from '~/repository/modules/backups';
import { signInPathFor } from '~/utils/cliLogin';
import { noteBillingRefusal } from '~/composables/useBilling';

interface IApiInstance {
	auth: AuthModule;
	clients: ClientsModule;
	groups: GroupsModule;
	users: UsersModule;
	userGroups: UserGroupsModule;
	profile: ProfileModule;
	clientAuth: ClientAuthModule;
	status: StatusModule;
	tunnels: TunnelsModule;
	vault: VaultModule;
	library: LibraryModule;
	schedules: SchedulesModule;
	auditLog: AuditLogModule;
	files: FilesModule;
	notifications: NotificationsModule;
	jobs: JobsModule;
	operator: OperatorModule;
	usage: UsageModule;
	membership: MembershipModule;
	signup: SignupModule;
	billing: BillingModule;
	account: AccountModule;
	tunnelActivity: TunnelActivityModule;
	cliLogin: CliLoginModule;
	credentials: CredentialsModule;
	direct: DirectModule;
	doors: DoorsModule;
	drives: DrivesModule;
	preferences: PreferencesModule;
	sessionFiles: SessionFilesModule;
	sshKeys: SshKeysModule;
	recordings: RecordingsModule;
	accessRequests: AccessRequestsModule;
	agentAccess: AgentAccessModule;
	groupAccess: GroupAccessModule;
	deviceAccess: DeviceAccessModule;
	deviceProfiles: DeviceProfilesModule;
	storage: StorageModule;
	features: FeaturesModule;
	sharedStorage: SharedStorageModule;
	backups: BackupsModule;
}

/**
 * When the UI is served by rportd (no NUXT_API_URL, empty baseURL), a path like
 * 'api/v1/me' would resolve against the current page (/auth/ → /auth/api/v1/me)
 * and hit the UI's HTML instead of the API. Always send API paths from the root.
 */
const rootRelative = (request: unknown) => (typeof request === 'string' && !/^([a-z]+:)?\/\//i.test(request) && !request.startsWith('/')
	? `/${request}`
	: request);

export default defineNuxtPlugin((nuxtApp) => {
	const config = useRuntimeConfig();
	const fetchOptions: FetchOptions = {
		baseURL: config.public.apiUrl,
		onRequest(context): void {
			context.request = rootRelative(context.request) as typeof context.request;
		},
	};
	const apiFetchOptions: FetchOptions = {
		baseURL: config.public.apiUrl,
		headers: {
			Accept: 'application/json',
		},
		onRequest(context): void | Promise<void> {
			context.request = rootRelative(context.request) as typeof context.request;
			const { options } = context;
			const headers = new Headers(options.headers);
			const token = readAuthToken();
			// No token → no header (a "Bearer null" just counts as a bad request on the server).
			if (token) headers.set('Authorization', `Bearer ${token}`);
			options.headers = headers;
		},
		onRequestError({ request, error }): void | Promise<void> {
			console.log('[fetch request error]', request, error);
		},
		async onResponseError({ response }): Promise<void> {
			// A read-only organization or the transfer limit: remembered for the app-wide banner and its toast.
			noteBillingRefusal(response.status, response._data);
			if (response.status === 401) {
				// Clear the cookies now so the auth middleware doesn't see the stale token.
				setAuthCookies(null);
				useTokenStore().authenticated = false;
				// The CLI sign-in page comes back to itself (with its code) after signing in again.
				await navigateTo(signInPathFor(nuxtApp.$router.currentRoute.value.fullPath));
			}
		},
	};
	const authFetcher = $fetch.create(fetchOptions);
	const apiFetcher = $fetch.create(apiFetchOptions);
	const modules: IApiInstance = {
		auth: new AuthModule(authFetcher),
		clients: new ClientsModule(apiFetcher),
		groups: new GroupsModule(apiFetcher),
		users: new UsersModule(apiFetcher),
		userGroups: new UserGroupsModule(apiFetcher),
		profile: new ProfileModule(apiFetcher),
		clientAuth: new ClientAuthModule(apiFetcher),
		status: new StatusModule(apiFetcher),
		tunnels: new TunnelsModule(apiFetcher),
		vault: new VaultModule(apiFetcher),
		library: new LibraryModule(apiFetcher),
		schedules: new SchedulesModule(apiFetcher),
		auditLog: new AuditLogModule(apiFetcher),
		files: new FilesModule(apiFetcher),
		notifications: new NotificationsModule(apiFetcher),
		jobs: new JobsModule(apiFetcher),
		operator: new OperatorModule(apiFetcher),
		usage: new UsageModule(apiFetcher),
		membership: new MembershipModule(apiFetcher),
		// Public routes: no session header, and a 401 there is no reason to leave the page.
		signup: new SignupModule(authFetcher),
		billing: new BillingModule(apiFetcher),
		account: new AccountModule(apiFetcher),
		tunnelActivity: new TunnelActivityModule(apiFetcher),
		cliLogin: new CliLoginModule(apiFetcher),
		credentials: new CredentialsModule(apiFetcher),
		direct: new DirectModule(apiFetcher),
		doors: new DoorsModule(apiFetcher),
		drives: new DrivesModule(apiFetcher),
		preferences: new PreferencesModule(apiFetcher),
		sessionFiles: new SessionFilesModule(apiFetcher),
		sshKeys: new SshKeysModule(apiFetcher),
		recordings: new RecordingsModule(apiFetcher),
		accessRequests: new AccessRequestsModule(apiFetcher),
		agentAccess: new AgentAccessModule(apiFetcher),
		groupAccess: new GroupAccessModule(apiFetcher),
		deviceAccess: new DeviceAccessModule(apiFetcher),
		deviceProfiles: new DeviceProfilesModule(apiFetcher),
		storage: new StorageModule(apiFetcher),
		features: new FeaturesModule(apiFetcher),
		sharedStorage: new SharedStorageModule(apiFetcher),
		backups: new BackupsModule(apiFetcher),
	};

	return {
		provide: {
			api: modules,
		},
	};
});

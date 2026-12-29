<template>
	<SettingsLayout
		:heading="systemOrg ? 'Operators' : t('Users')"
		:description="systemOrg
			? `Platform operators of this server. They manage every organization, sign in with ${signInProviders.ssoName.value} only and are always administrators here.`
			: organizations
				? t('Members of this organization, and the groups that grant their permissions here.')
				: t('People who can sign in to this server, and the groups that grant their permissions.')"
	>
		<template #actions>
			<AppButton
				v-if="signInSupported && !systemOrg"
				variant="secondary"
				@click="addUserModal?.openForService()"
			>
				<Bot
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add service account') }}
			</AppButton>
			<!-- Operators are added through the operator API: the organization routes aren't served to them. -->
			<AppButton
				v-if="systemOrg"
				@click="operatorOpen = true"
			>
				<UserPlus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				Add operator
			</AppButton>
			<AppButton
				v-else-if="organizations"
				@click="inviteOpen = true"
			>
				<UserPlus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Invite member') }}
			</AppButton>
			<AppButton
				v-else
				@click="openAddUserModal"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add user') }}
			</AppButton>
		</template>

		<!-- Accounts can belong to several organizations: say what can and can't be changed here. -->
		<div
			v-if="organizations && !systemOrg"
			class="flex items-start gap-2.5 rounded-xl border border-app-border bg-app-surface px-4 py-3 text-[13px] text-app-text-2"
		>
			<Info
				class="mt-px h-4 w-4 shrink-0 text-app-text-3"
				aria-hidden="true"
			/>
			<span>
				{{ t('An account can be a member of several organizations. For a member who also belongs to another one, only its owner changes the password, two-factor settings and login name; here you change its groups or remove it from this organization.') }}
			</span>
		</div>

		<AppCard flush>
			<div
				v-if="pending && !users"
				class="px-4 py-10 text-center text-sm text-app-text-3"
			>
				{{ t('Loading users…') }}
			</div>
			<div
				v-else-if="error && !users"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
				role="status"
			>
				<CircleAlert
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					{{ t('User management isn’t available') }}
				</p>
				<p class="max-w-md text-[13px] text-app-text-3">
					{{ apiErrorText(error) }}
				</p>
			</div>
			<div
				v-else-if="!users?.length"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
			>
				<UsersIcon
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					{{ t('No users yet') }}
				</p>
				<p class="text-[13px] text-app-text-3">
					{{ t('Add a user to let someone sign in.') }}
				</p>
			</div>
			<template v-else>
				<!-- Desktop / tablet: table -->
				<div
					v-list-scroll
					class="hidden md:block"
				>
					<table class="st-table">
						<thead>
							<tr>
								<th scope="col">
									{{ t('User') }}
								</th>
								<th scope="col">
									{{ t('Groups') }}
								</th>
								<th
									v-if="signInSupported"
									scope="col"
								>
									{{ t('Sign-in') }}
								</th>
								<th
									scope="col"
									class="w-14"
								>
									<span class="sr-only">{{ t('Actions') }}</span>
								</th>
							</tr>
						</thead>
						<tbody>
							<tr
								v-for="user in users"
								:key="user.username"
							>
								<td>
									<div class="flex items-center gap-3">
										<span
											aria-hidden="true"
											class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-app-chip text-xs font-semibold uppercase text-app-text-2"
										>{{ user.username.slice(0, 2) }}</span>
										<div class="flex flex-col items-start gap-1">
											<span class="max-w-[160px] truncate font-medium lg:max-w-[240px]">{{ user.username }}</span>
											<span
												v-if="operatorMark(user)"
												class="st-chip"
												:title="operatorMemberHint(user)"
											>{{ operatorMark(user) }}</span>
											<span
												v-if="sharedLogins.has(user.username)"
												class="st-chip"
												:title="t('Also a member of other organizations: only its owner changes its password, 2FA and login name.')"
											>{{ t('Also in other organizations') }}</span>
										</div>
									</div>
								</td>
								<td>
									<div class="flex flex-wrap gap-1.5">
										<span
											v-for="group in user.groups"
											:key="group"
											class="st-chip"
										>{{ group }}</span>
										<span
											v-if="!user.groups?.length"
											class="text-app-text-4"
										>—</span>
									</div>
								</td>
								<td v-if="signInSupported">
									<div class="flex flex-wrap items-center gap-1.5">
										<span class="text-[13px] text-app-text-2">{{ userSignInLabel(user) }}</span>
										<span
											v-if="user.oidc_linked"
											class="st-chip"
											:title="linkedTitle"
										>{{ linkedChip(user) }}</span>
										<span
											v-else-if="notLinkedYet(user)"
											class="text-[13px] text-app-text-4"
										>{{ linkedProvidersLabel([]) }}</span>
									</div>
								</td>
								<td class="text-right">
									<SettingsRowActions
										:items="rowActions(user)"
										:label="t('Actions for {user}', { user: user.username })"
									/>
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<!-- Phone: cards -->
				<ul
					v-list-scroll
					class="divide-y divide-app-border-subtle md:hidden"
				>
					<li
						v-for="user in users"
						:key="user.username"
						class="flex items-start gap-3 px-4 py-3"
					>
						<span
							aria-hidden="true"
							class="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-app-chip text-xs font-semibold uppercase text-app-text-2"
						>{{ user.username.slice(0, 2) }}</span>
						<div class="min-w-0 flex-1">
							<p class="truncate text-[15px] font-medium text-app-text">
								{{ user.username }}
							</p>
							<p
								v-if="operatorMark(user)"
								class="text-[13px] text-app-text-3"
								:title="operatorMemberHint(user)"
							>
								{{ operatorMark(user) }}
							</p>
							<p
								v-if="sharedLogins.has(user.username)"
								class="text-[13px] text-app-text-3"
							>
								{{ t('Also in other organizations') }}
							</p>
							<p
								v-if="signInSupported"
								class="flex flex-wrap items-center gap-1.5 text-[13px] text-app-text-3"
							>
								{{ userSignInLabel(user) }}
								<span
									v-if="user.oidc_linked"
									class="st-chip"
								>{{ linkedChip(user) }}</span>
								<span
									v-else-if="notLinkedYet(user)"
									class="text-app-text-4"
								>{{ linkedProvidersLabel([]) }}</span>
							</p>
							<div class="mt-1.5 flex flex-wrap gap-1.5">
								<span
									v-for="group in user.groups"
									:key="group"
									class="st-chip"
								>{{ group }}</span>
								<span
									v-if="!user.groups?.length"
									class="text-[13px] text-app-text-4"
								>{{ t('No groups') }}</span>
							</div>
						</div>
						<SettingsRowActions
							:items="rowActions(user)"
							:label="t('Actions for {user}', { user: user.username })"
						/>
					</li>
				</ul>

				<SettingsPagination
					:page="0"
					:current-page-item-count="users.length"
					:total-items="users.length"
				/>
			</template>
		</AppCard>

		<PendingInvitations
			v-if="organizations && !systemOrg"
			ref="pendingRef"
		/>
		<!-- Older servers (0.36 and before) don't list the operators' invitations. -->
		<OperatorInvitations
			v-if="systemOrg && operatorMembers"
			ref="operatorInvitationsRef"
		/>

		<AddUser
			ref="addUserModal"
			:groups="userGroups ?? []"
			:sign-in-supported="signInSupported"
			:system-org="systemOrg"
			:org-requires-oidc="orgSignIn?.requireOidc ?? false"
			:oidc-enabled="oidcEnabled"
			:account-note="organizations ? t('For a member who also belongs to other organizations, only its owner can change the password or login name: change its groups here.') : undefined"
			@save="handleUserSave"
		/>
		<AddOperatorDialog
			v-if="systemOrg"
			v-model="operatorOpen"
			:pending-listed="operatorMembers"
			@added="onOperatorAdded"
		/>
		<InviteMemberDialog
			v-if="organizations && !systemOrg"
			v-model="inviteOpen"
			:groups="userGroups ?? []"
			@invited="onInvited"
		/>
		<Modal
			v-if="systemOrg"
			v-model="delConfirm"
			:title="lastOperator ? 'This is the only operator' : 'Remove this operator?'"
			:ok-text="lastOperator ? 'OK' : 'Remove operator'"
			:cancel-text="t('Cancel')"
			:show-cancel="!lastOperator"
			@ok="lastOperator ? (delConfirm = false) : activeUser && deleteUser(activeUser.username)"
		>
			<p
				v-if="lastOperator"
				class="text-sm text-app-text-2"
			>
				<span class="font-semibold text-app-text">{{ activeUser?.username }}</span> is the only platform operator, so they
				can't be removed. Add another operator first.
			</p>
			<p
				v-else
				class="text-sm text-app-text-2"
			>
				<span class="font-semibold text-app-text">{{ activeUser?.username }}</span> stops being a platform operator at
				once: they lose the operator console, and their sessions and API tokens here end. Their account and their
				memberships of other organizations stay.<template v-if="activeUser?.username === profile?.username">
					This is you: you can't undo it yourself.
				</template><template v-if="activeUser">
					{{ operatorRemovedNote(operatorChangeEmails, activeUser.username) }}
				</template>
			</p>
		</Modal>
		<Modal
			v-else
			v-model="delConfirm"
			:title="organizations ? t('Remove from the organization?') : t('Delete user?')"
			:ok-text="organizations ? t('Remove') : t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="activeUser && deleteUser(activeUser.username)"
		>
			<p
				v-if="organizations"
				class="text-sm text-app-text-2"
			>
				<AppRich :text="t('Remove {user} from this organization? They can no longer sign in to it. If the account belongs to other organizations, it stays a member there.')">
					<template #user>
						<span class="font-semibold text-app-text">{{ activeUser?.username }}</span>
					</template>
				</AppRich>
			</p>
			<p
				v-else
				class="text-sm text-app-text-2"
			>
				<AppRich :text="t('Do you want to delete the user {user}? They will no longer be able to sign in.')">
					<template #user>
						<span class="font-semibold text-app-text">{{ activeUser?.username }}</span>
					</template>
				</AppRich>
			</p>
		</Modal>
		<LinkedIdentitiesDialog
			ref="identitiesDialog"
			@changed="onIdentitiesChanged"
		/>
		<ServiceAccountTokens ref="serviceTokens" />
		<UserSshKeys ref="userSshKeys" />
		<ManageSessionModal
			ref="manageSessionModal"
			:username="activeUser?.username"
			:user-sessions="userSessions"
			@sessions-changed="refreshSessions"
		/>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { Bot, CircleAlert, FileKey, Info, KeyRound, Pencil, Copy, Laptop, Link2Off, Plus, Trash2, UserMinus, UserPlus, Users as UsersIcon } from 'lucide-vue-next';
import { useClipboard } from '@vueuse/core';
import AddUser from '@/components/users/AddUser.vue';
import AddOperatorDialog from '~/components/users/AddOperatorDialog.vue';
import InviteMemberDialog from '~/components/users/InviteMemberDialog.vue';
import OperatorInvitations from '~/components/users/OperatorInvitations.vue';
import LinkedIdentitiesDialog from '~/components/users/LinkedIdentitiesDialog.vue';
import PendingInvitations from '~/components/users/PendingInvitations.vue';
import {
	canRemoveOperator, isMemberNow, isSharedAccountRefusal, operatorMemberHint, operatorMemberMark, operatorRemovedNote, type InviteOutcome,
} from '~/utils/membership';
import { t } from '~/utils/i18n';
import { isServiceAccount, isSystemOrg, SYSTEM_ORG, linkedProviderIdsLabel, linkedProvidersLabel, parseSignIn, shownProviderName, signInLabel } from '~/utils/oidc';
import type { User, UserPayload, UserSession } from '~/types';
import Modal from '~/components/Modal.vue';
import ManageSessionModal from '~/components/users/ManageSessionModal.vue';
import ServiceAccountTokens from '~/components/users/ServiceAccountTokens.vue';
import UserSshKeys from '~/components/users/UserSshKeys.vue';

const { copy } = useClipboard();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();
// Postgres servers: accounts may belong to several organizations (members, invitations).
const { organizations, operator, operatorMembers, operatorChangeEmails, sshKeys } = useCapabilities();
const { profile } = storeToRefs(useProfile());
const statusStore = useStatusStore();
const { current } = useMembership();
const inviteOpen = ref(false);
const pendingRef = ref<InstanceType<typeof PendingInvitations> | null>(null);
// Members the server said belong to other organizations too (learned from a refused change).
const sharedLogins = ref(new Set<string>());

const operatorOpen = ref(false);
const operatorInvitationsRef = ref<InstanceType<typeof OperatorInvitations> | null>(null);
const onOperatorAdded = async (outcome: InviteOutcome) => {
	if (isMemberNow(outcome)) await refresh();
	else await operatorInvitationsRef.value?.reload();
};

const onInvited = async (outcome: InviteOutcome) => {
	if (outcome.kind !== 'pending') await refresh();
	else await pendingRef.value?.reload();
};

const { data: users, refresh, pending, error } = useLazyAsyncData('users', () => $api.users.getAll());
const { data: userGroups } = useLazyAsyncData(('user-groups'), () => $api.userGroups.all());

// Members who are platform operators, or whom an operator added (servers with operators): the audit log has the entry.
const operatorMark = operatorMemberMark;
// Sign-in methods (Postgres servers): each user's `sign_in` and linked sign-in accounts; standalone servers omit them.
// The providers' name: "Google" when only Google is configured (older servers too), else "single sign-on".
const signInProviders = useSignInProviders();
const signInSupported = computed(() => !!users.value?.some(u => parseSignIn(u.sign_in) !== null));
// Operators sign in with a provider only, whatever their stored method says.
const userSignInLabel = (user: User) => signInLabel(systemOrg.value && user.sign_in ? 'oidc' : user.sign_in, signInProviders.ssoName.value) || '—';
const severalProviders = computed(() => signInProviders.providers.value.length > 1);
/**
 * One organization can have members of different providers: with several configured, each linked member's chip names
 * theirs (GET /users/{id}/oidc-identities, "Google and Microsoft linked"); with one, its name ("Google linked", as
 * before). Older servers have no identities list: "Sign-in linked".
 */
const linkedNames = ref<Record<string, string>>({});
watch([users, severalProviders], async ([list, several]) => {
	if (!several || !list) return;
	for (const u of list.filter(x => x.oidc_linked && !(x.username in linkedNames.value))) {
		if (Array.isArray(u.oidc_providers)) {
			// newer servers name them in the list: no request per member
			linkedNames.value = { ...linkedNames.value, [u.username]: linkedProviderIdsLabel(signInProviders.providers.value, u.oidc_providers) };
			continue;
		}
		if (!statusStore.isEnabled('oidc_identities')) return; // an older server: no list for anyone, and no 404s
		try {
			const ids = await $api.users.oidcIdentities(u.username);
			if (ids === null) return; // an older server: no list for anyone
			linkedNames.value = { ...linkedNames.value, [u.username]: linkedProvidersLabel(ids) };
		}
		catch {
			// keep the neutral chip
		}
	}
}, { immediate: true });
const linkedChip = (user: User) => {
	if (severalProviders.value) return linkedNames.value[user.username] || t('Sign-in linked');
	const name = signInProviders.ssoName.value;
	return t('{name} linked', { name: `${name.charAt(0).toUpperCase()}${name.slice(1)}` });
};
/** Several providers: a member who may sign in with one but has none linked yet says so, neutrally. */
const notLinkedYet = (user: User) => severalProviders.value && (user.sign_in === 'oidc' || user.sign_in === 'both');
const linkedTitle = computed(() => (severalProviders.value
	? t('A sign-in account is linked to this login.')
	: t('A {name} account is linked to this login.', { name: shownProviderName(signInProviders.ssoName.value) })));
const identitiesDialog = ref<InstanceType<typeof LinkedIdentitiesDialog> | null>(null);
const onIdentitiesChanged = async () => {
	linkedNames.value = {};
	await refresh();
};
// The operators' organization signs in with a provider only: no passwords there.
const systemOrg = computed(() => isSystemOrg(current.value?.id, operator.value));
// Whether the organization requires sign-in with a provider (null: no such setting on this server).
// Not served to the operators' organization: no request there.
const { data: orgSignIn } = useLazyAsyncData('organization-sign-in', async () => {
	await statusStore.ensureStatus();
	return systemOrg.value ? null : $api.account.orgSignIn().catch(() => null);
});
const oidcEnabled = computed(() => orgSignIn.value?.oidcEnabled ?? statusStore.status?.oidc_enabled !== false);

const delConfirm = ref(false);
const activeUser = ref<User | null>(null);
// The operators' organization keeps one operator at least (the server refuses it too).
const lastOperator = computed(() => !!activeUser.value && !canRemoveOperator(users.value ?? [], activeUser.value.username));
const userSessions = ref<UserSession[]>([]);

const addUserModal = ref<InstanceType<typeof AddUser> | null>(null);
const serviceTokens = ref<InstanceType<typeof ServiceAccountTokens> | null>(null);
const userSshKeys = ref<InstanceType<typeof UserSshKeys> | null>(null);
const manageSessionModal = ref<InstanceType<typeof ManageSessionModal> | null>(null);

const openAddUserModal = () => {
	addUserModal.value?.open();
};

const fetchSessionsForActiveUser = async () => {
	if (!activeUser.value?.username) return;
	const sessions = await $api.users.getSessions(activeUser.value.username);
	userSessions.value = sessions.data as UserSession[];
};

const openManageSessionModal = async (active: User) => {
	activeUser.value = active;
	try {
		await fetchSessionsForActiveUser();
		manageSessionModal.value?.open();
	}
	catch {
		snackbar.add({
			type: 'error',
			text: t('Failed to fetch user sessions'),
		});
	}
};

const refreshSessions = async () => {
	try {
		await fetchSessionsForActiveUser();
	}
	catch {
		snackbar.add({
			type: 'error',
			text: t('Failed to refresh user sessions'),
		});
	}
};
const handleUserSave = async (data: UserPayload & { originalUsername?: string; action?: 'create' | 'edit' }) => {
	const { originalUsername, action, ...payload } = data;
	try {
		if (action === 'edit' && originalUsername) {
			const updatePayload: Partial<UserPayload> = { username: payload.username, groups: payload.groups };
			if (payload.sign_in) updatePayload.sign_in = payload.sign_in;
			if (payload.password) {
				updatePayload.password = payload.password;
			}
			await $api.users.update(updatePayload, originalUsername);
			snackbar.add({ type: 'success', text: t('User updated successfully') });
		}
		else {
			await $api.users.create(payload);
			if (isServiceAccount(payload.sign_in)) {
				snackbar.add({ type: 'success', text: t('Service account {name} created: now give it a token', { name: payload.username }) });
				serviceTokens.value?.open(payload.username, true);
			}
			else {
				snackbar.add({ type: 'success', text: t('User created successfully') });
			}
		}
		await refresh();
	}
	catch (e) {
		const message = apiErrorTitle(e);
		if (action === 'edit' && originalUsername && isSharedAccountRefusal(httpStatusOf(e), message)) {
			sharedLogins.value = new Set([...sharedLogins.value, originalUsername]);
			snackbar.add({
				type: 'error',
				text: t('{user} also belongs to other organizations: only they can change their password or login name. Change only the groups here.', { user: originalUsername }),
			});
			return;
		}
		snackbar.add({
			type: 'error',
			text: action === 'edit'
				? message ? t('Failed to update user: {message}', { message }) : t('Failed to update user')
				: message ? t('Failed to create user: {message}', { message }) : t('Failed to create user'),
		});
	}
};

const triggerDelete = (user: User) => {
	activeUser.value = user;
	delConfirm.value = true;
};
const deleteUser = async (activeUsername: string) => {
	try {
		delConfirm.value = false;
		// Newer servers: the operator API, audited as the operators' change and never the last one.
		// It knows only operators: a member without Administrators goes through the user API.
		const isOperator = activeUser.value?.groups?.includes('Administrators');
		if (systemOrg.value && operatorMembers.value && isOperator) await $api.operator.removeAdmin(SYSTEM_ORG, activeUsername);
		else await $api.users.delete(activeUsername);
		await refresh();
		snackbar.add({
			type: 'success',
			text: systemOrg.value
				? `${activeUsername} is no longer an operator`
				: organizations.value ? t('Removed {user} from the organization', { user: activeUsername }) : t('User deleted successfully'),
		});
	}
	catch (e) {
		const message = apiErrorTitle(e);
		snackbar.add({
			type: 'error',
			text: organizations.value
				? message ? t('Couldn\'t remove {user}: {message}', { user: activeUsername, message }) : t('Couldn\'t remove {user}', { user: activeUsername })
				: t('Something went wrong user not deleted'),
		});
	}
};

const rowActions = (user: User) => [
	...(isServiceAccount(user.sign_in) ? [{ label: t('API tokens'), icon: KeyRound, action: () => serviceTokens.value?.open(user.username) }] : []),
	// Operators are always administrators here: nothing to edit.
	...(systemOrg.value ? [] : [{ label: t('Edit'), icon: Pencil, action: () => addUserModal.value?.openForEdit(user, sharedLogins.value.has(user.username)) }]),
	{ label: t('Copy username'), icon: Copy, action: () => copy(user.username) },
	// a service account has no sessions and no sign-in account
	...(isServiceAccount(user.sign_in) ? [] : [{ label: t('Manage sessions'), icon: Laptop, action: () => openManageSessionModal(user) }]),
	...(sshKeys.value && !systemOrg.value && !isServiceAccount(user.sign_in)
		? [{ label: t('SSH keys'), icon: FileKey, action: () => userSshKeys.value?.open(user.username) }]
		: []),
	// Newer servers list the linked accounts, one per provider; older ones unlink at once, as before.
	...(user.oidc_linked && !isServiceAccount(user.sign_in)
		? [{
				label: severalProviders.value ? t('Ways to sign in') : t('Unlink {name} account', { name: shownProviderName(signInProviders.ssoName.value) }),
				icon: Link2Off,
				action: () => identitiesDialog.value?.open(user.username),
			}]
		: []),
	systemOrg.value
		? { label: 'Remove operator', icon: UserMinus, danger: true, action: () => triggerDelete(user) }
		: organizations.value
			? { label: t('Remove from organization'), icon: UserMinus, danger: true, action: () => triggerDelete(user) }
			: { label: t('Delete'), icon: Trash2, danger: true, action: () => triggerDelete(user) },
];

interface ApiErrorLike {
	data?: { errors?: { title?: string; detail?: string }[] };
	response?: { data?: { errors?: { title?: string; detail?: string }[] } };
	cause?: ApiErrorLike;
}
const apiErrorText = (err: unknown): string => {
	const e = err as ApiErrorLike | null;
	const first = (e?.data?.errors ?? e?.response?.data?.errors ?? e?.cause?.data?.errors ?? e?.cause?.response?.data?.errors)?.[0];
	return first?.title || first?.detail || t('The server returned an error.');
};
</script>

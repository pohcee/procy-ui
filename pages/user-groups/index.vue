<template>
	<SettingsLayout
		:heading="t('User groups')"
		:description="operator
			? t('Groups bundle permissions; a user gets every permission granted by any of their groups.')
			: t('Groups bundle permissions and device access; a user gets everything any of their groups grants.')"
	>
		<template #actions>
			<AppButton to="/user-groups/edit">
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add group') }}
			</AppButton>
		</template>

		<AppCard flush>
			<div
				v-if="pending && !userGroups"
				class="px-4 py-10 text-center text-sm text-app-text-3"
			>
				{{ t('Loading user groups…') }}
			</div>
			<div
				v-else-if="error && !userGroups"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
				role="status"
			>
				<CircleAlert
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					{{ t('User groups aren’t available') }}
				</p>
				<p class="max-w-md text-[13px] text-app-text-3">
					{{ apiErrorText(error) }}
				</p>
			</div>
			<div
				v-else-if="!userGroups?.length"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
			>
				<UsersRound
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					{{ t('No user groups yet') }}
				</p>
				<p class="text-[13px] text-app-text-3">
					{{ t('Create a group to grant permissions and device access to several users at once.') }}
				</p>
			</div>
			<template v-else>
				<div
					v-list-scroll
					class="hidden xl:block"
				>
					<table class="st-table">
						<thead>
							<tr>
								<th
									scope="col"
									class="w-48"
								>
									{{ t('Name') }}
								</th>
								<th scope="col">
									{{ t('Members') }}
								</th>
								<th scope="col">
									{{ t('Permissions') }}
								</th>
								<th
									v-if="showDevices"
									scope="col"
								>
									{{ t('Device groups') }}
								</th>
								<th
									v-if="deviceAccess && !operator"
									scope="col"
								>
									{{ t('Reaches') }}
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
								v-for="row in rows"
								:key="row.name"
							>
								<td class="font-medium">
									<NuxtLink
										:to="editLink(row.name)"
										class="block max-w-[200px] truncate text-app-text hover:underline"
									>{{ row.name }}</NuxtLink>
								</td>
								<td
									class="whitespace-nowrap text-[13px] text-app-text-2"
									:title="row.members?.join(', ')"
								>
									{{ row.members === null ? '—' : tn('{n} member', '{n} members', row.members.length) }}
								</td>
								<td>
									<div class="flex flex-wrap gap-1.5">
										<span
											v-if="row.name === ADMINISTRATORS"
											class="text-[13px] text-app-text-2"
										>{{ t('Everything') }}</span>
										<template v-else>
											<span
												v-for="permission in row.permissions"
												:key="permission"
												class="st-chip"
											>{{ permissionLabel(permission) }}</span>
											<span
												v-if="!row.permissions.length"
												class="text-app-text-4"
											>{{ t('No permissions') }}</span>
										</template>
									</div>
								</td>
								<td v-if="showDevices">
									<div class="flex flex-wrap gap-1.5">
										<span
											v-if="row.name === ADMINISTRATORS"
											class="text-[13px] text-app-text-2"
										>{{ t('All devices') }}</span>
										<template v-else>
											<NuxtLink
												v-for="id in row.clientGroups"
												:key="id"
												:to="{ path: '/device-groups/edit', query: { id } }"
												class="st-chip font-mono hover:bg-app-hover hover:text-app-text"
											>{{ id }}</NuxtLink>
											<span
												v-if="!row.clientGroups.length"
												class="text-[13px] text-app-text-4"
											>{{ t('None') }}</span>
										</template>
									</div>
								</td>
								<td
									v-if="deviceAccess && !operator"
									class="text-[13px] text-app-text-2"
								>
									{{ reachesText(row.numDevices, row.name) }}
								</td>
								<td class="text-right">
									<SettingsRowActions
										:items="rowActions(row)"
										:label="t('Actions for {name}', { name: row.name })"
									/>
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<ul
					v-list-scroll
					class="divide-y divide-app-border-subtle xl:hidden"
				>
					<li
						v-for="row in rows"
						:key="row.name"
						class="flex items-start gap-3 px-4 py-3"
					>
						<div class="min-w-0 flex-1">
							<NuxtLink
								:to="editLink(row.name)"
								class="block truncate text-[15px] font-medium text-app-text"
							>
								{{ row.name }}
							</NuxtLink>
							<p class="mt-0.5 text-[13px] text-app-text-3">
								<template v-if="row.members !== null">
									{{ tn('{n} member', '{n} members', row.members.length) }}
								</template>
								<template v-if="deviceAccess && !operator">
									· {{ reachesPhrase(row.numDevices, row.name) }}
								</template>
							</p>
							<div class="mt-1.5 flex flex-wrap gap-1.5">
								<span
									v-for="permission in row.permissions"
									:key="permission"
									class="st-chip"
								>{{ permissionLabel(permission) }}</span>
							</div>
							<div
								v-if="showDevices && row.clientGroups.length"
								class="mt-1.5 flex flex-wrap items-center gap-1.5"
							>
								<span class="text-xs text-app-text-3">{{ t('Device groups:') }}</span>
								<NuxtLink
									v-for="id in row.clientGroups"
									:key="id"
									:to="{ path: '/device-groups/edit', query: { id } }"
									class="st-chip font-mono"
								>{{ id }}</NuxtLink>
							</div>
						</div>
						<SettingsRowActions
							:items="rowActions(row)"
							:label="t('Actions for {name}', { name: row.name })"
						/>
					</li>
				</ul>

				<SettingsPagination
					:page="0"
					:current-page-item-count="userGroups.length"
					:total-items="userGroups.length"
				/>
			</template>
		</AppCard>
		<p class="flex items-center gap-2 px-1 text-[13px] text-app-text-3">
			<Info
				class="h-4 w-4 shrink-0"
				aria-hidden="true"
			/>
			{{ t('On conflicting permissions, authorization wins over the denial.') }}
		</p>

		<Modal
			v-model="deleteConfirmOpen"
			:title="t('Delete user group?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="deleting"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('Do you want to delete the group {group}?')">
					<template #group>
						<span class="font-semibold text-app-text">{{ activeRow?.name }}</span>
					</template>
				</AppRich>
			</p>
			<p
				v-if="usageLoading"
				class="mt-2 text-[13px] text-app-text-3"
			>
				{{ t('Checking where it’s used…') }}
			</p>
			<ul
				v-else
				class="mt-2 list-disc pl-5 text-[13px] text-app-text-2"
			>
				<li
					v-for="line in consequences"
					:key="line"
				>
					{{ line }}
				</li>
			</ul>
		</Modal>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { CircleAlert, Info, Pencil, Plus, Trash2, UsersRound } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import type { ClientGroup, User, UserGroup } from '~/types';
import type { UserGroupAccess } from '~/repository/modules/groupAccess';
import { t, tn } from '~/utils/i18n';
import { hashTarget } from '~/utils/renamedPages';
import {
	ADMINISTRATORS, clientGroupsAllowing, deleteConsequences, membersOf, permissionLabel, reachesPhrase, reachesText, type UserGroupUsage,
} from '~/utils/userGroupAccess';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { deviceAccess, operator } = useCapabilities();
const route = useRoute();
// The device page links to /user-groups#<name>: open that group.
watch(() => route.hash, (hash) => {
	const linked = hashTarget(hash);
	if (linked) void navigateTo({ path: '/user-groups/edit', query: { name: linked } }, { replace: true });
}, { immediate: true });

const deleteConfirmOpen = ref(false);
const deleting = ref(false);

const { data: userGroups, refresh, pending, error } = useAsyncData('user-groups', () => $api.userGroups.all());

// Members and device groups for every row; on a server with device_access, what each group reaches.
const users = ref<User[] | null>(null);
const clientGroups = ref<ClientGroup[] | null>(null);
const accessOf = ref<Record<string, UserGroupAccess | null>>({});
const loadDetails = async () => {
	const [u, g] = await Promise.all([
		$api.groupAccess.allUsers().catch(() => null),
		operator.value ? Promise.resolve(null) : $api.groupAccess.allClientGroups().catch(() => null),
	]);
	users.value = u;
	clientGroups.value = g;
	if (deviceAccess.value && !operator.value) {
		const names = (userGroups.value ?? []).map(ug => ug.name).filter(n => n !== ADMINISTRATORS);
		const answers = await Promise.all(names.map(n => $api.groupAccess.userGroupAccess(n).catch(() => null)));
		accessOf.value = Object.fromEntries(names.map((n, i) => [n, answers[i] ?? null]));
	}
};
watch(userGroups, (list) => {
	if (list) void loadDetails();
}, { immediate: true });

const showDevices = computed(() => !operator.value && clientGroups.value !== null);

interface Row {
	name: string;
	group: UserGroup;
	permissions: string[];
	members: string[] | null;
	clientGroups: string[];
	numDevices: number | null;
	devices: { id: string; name: string }[];
}
const rows = computed<Row[]>(() => (userGroups.value ?? []).map((group) => {
	const a = accessOf.value[group.name] ?? null;
	return {
		name: group.name,
		group,
		permissions: Object.entries(group.permissions ?? {}).filter(([, granted]) => granted).map(([p]) => p),
		members: a?.members ?? (users.value ? membersOf(users.value, group.name) : null),
		clientGroups: a?.client_groups?.map(g => g.id) ?? (clientGroups.value ? clientGroupsAllowing(clientGroups.value, group.name) : []),
		numDevices: a ? a.num_devices : null,
		devices: a?.devices ?? [],
	};
}));

const editLink = (name: string) => ({ path: '/user-groups/edit', query: { name } });

// Delete: says where the group is used, from fresh data.
const activeRow = ref<Row | null>(null);
const usage = ref<UserGroupUsage>({ members: [], clientGroups: [], devices: [] });
const usageLoading = ref(false);
const consequences = computed(() => deleteConsequences(usage.value, deviceAccess.value));
const triggerDelete = async (row: Row) => {
	activeRow.value = row;
	usage.value = { members: row.members ?? [], clientGroups: row.clientGroups, devices: row.devices };
	deleteConfirmOpen.value = true;
	if (!deviceAccess.value || operator.value) return;
	usageLoading.value = true;
	try {
		const a = await $api.groupAccess.userGroupAccess(row.name);
		// The dialog may be about another group by now.
		if (activeRow.value !== row) return;
		usage.value = { members: a.members ?? [], clientGroups: (a.client_groups ?? []).map(g => g.id), devices: a.devices ?? [] };
	}
	catch {
		// Keep what the table showed.
	}
	finally {
		if (activeRow.value === row) usageLoading.value = false;
	}
};

const confirmDelete = async () => {
	if (!activeRow.value) return;
	deleting.value = true;
	try {
		await $api.userGroups.delete(activeRow.value.name);
		snackbar.add({ type: 'success', text: t('User group deleted') });
		deleteConfirmOpen.value = false;
		await refresh();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t delete the user group: {error}', { error: apiErrorMessage(e) }) });
	}
	finally {
		deleting.value = false;
	}
};

const rowActions = (row: Row) => [
	{ label: t('Edit'), icon: Pencil, action: () => navigateTo(editLink(row.name)) },
	{ label: t('Delete'), icon: Trash2, danger: true, action: () => triggerDelete(row) },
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

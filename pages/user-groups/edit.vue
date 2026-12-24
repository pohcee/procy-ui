<template>
	<SettingsLayout
		:heading="isEditing ? t('User group {group}', { group: name }) : t('New user group')"
		:description="operator ? t('What the group’s members may do.') : t('Who is in the group, what they may do, and which devices they can reach.')"
	>
		<template #actions>
			<AppButton
				variant="ghost"
				to="/user-groups"
			>
				<ArrowLeft
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('All user groups') }}
			</AppButton>
		</template>

		<AppCard v-if="loadError">
			<p
				role="alert"
				class="text-sm text-app-danger"
			>
				{{ loadError }}
			</p>
		</AppCard>
		<AppCard v-else-if="loading">
			<p class="text-sm text-app-text-3">
				{{ t('Loading the group…') }}
			</p>
		</AppCard>

		<form
			v-else
			class="flex flex-col gap-4"
			novalidate
			@submit.prevent="save"
		>
			<AppCard
				v-if="!isEditing"
				:title="t('Group')"
			>
				<div class="st-field max-w-md">
					<label
						class="st-label"
						for="userGroupName"
					>{{ t('Group name') }}</label>
					<input
						id="userGroupName"
						v-model="name"
						class="st-ctl"
						type="text"
						autocomplete="off"
						:placeholder="t('e.g. {example}', { example: 'support' })"
						:disabled="saving"
						required
					>
				</div>
			</AppCard>

			<AppCard
				:title="t('Members')"
				:description="membersUnknown ? undefined : tn('{n} member', '{n} members', members.length)"
			>
				<CheckList
					v-if="canSetMembers"
					v-model="members"
					:items="userItems"
					:search-label="t('Search users')"
					:aria-label="t('Members')"
					:empty="t('No users yet.')"
					:disabled="saving"
				/>
				<p
					v-else-if="membersUnknown"
					role="alert"
					class="text-[13px] text-app-danger"
				>
					{{ t('Couldn’t load the users, so members can’t be changed here now. Reload the page to try again.') }}
				</p>
				<template v-else>
					<div class="flex flex-wrap gap-1.5">
						<span
							v-for="m in members"
							:key="m"
							class="st-chip"
						>{{ m }}</span>
						<span
							v-if="!members.length"
							class="text-[13px] text-app-text-3"
						>{{ t('No members yet.') }}</span>
					</div>
					<p class="mt-3 text-[13px] text-app-text-3">
						<AppRich :text="t('Add people to the group on the {page} page.')">
							<template #page>
								<NuxtLink
									to="/users"
									class="text-app-link hover:underline"
								>{{ t('Users') }}</NuxtLink>
							</template>
						</AppRich>
					</p>
				</template>
			</AppCard>

			<AppCard :title="t('Permissions')">
				<p
					v-if="isAdministrators"
					class="mb-3 text-[13px] text-app-text-3"
				>
					{{ t('Administrators may do everything and reach every device, whatever is set here.') }}
				</p>
				<fieldset class="flex flex-col gap-2">
					<legend class="sr-only">
						{{ t('Permissions') }}
					</legend>
					<div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-2">
						<label
							v-for="permission in permissionKeys"
							:key="permission"
							:class="[
								'flex min-h-[44px] cursor-pointer select-none items-center gap-2.5 rounded-[10px] border px-3 text-sm first-letter:uppercase transition-colors',
								permissions[permission]
									? 'border-app-accent bg-app-blue-bg/60 text-app-text'
									: 'border-app-border-strong bg-app-surface-2 text-app-text-2 hover:bg-app-hover',
							]"
						>
							<input
								v-model="permissions[permission]"
								type="checkbox"
								class="st-check"
								:disabled="saving"
							>
							<span class="flex flex-col">
								<span>{{ permissionLabel(permission) }}</span>
								<span
									v-if="PERMISSION_INFO[permission]"
									class="text-xs font-normal text-app-text-3"
								>{{ PERMISSION_INFO[permission]!.help }}</span>
							</span>
						</label>
					</div>
					<p class="st-help">
						{{ t('Permissions say what members can do on the devices they reach.') }} {{ t('On conflicting permissions, authorization wins over the denial.') }}
					</p>
				</fieldset>
			</AppCard>

			<AppCard
				v-if="!operator && !isAdministrators"
				:title="t('Devices this group can reach')"
				:description="reachDescription"
			>
				<div class="flex flex-col gap-4">
					<div class="flex flex-col gap-2">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<h3 class="text-sm font-semibold text-app-text">
								{{ t('Through device groups') }}
							</h3>
							<NuxtLink
								:to="{ path: '/device-groups/edit', query: name.trim() ? { allow: name.trim() } : {} }"
								class="text-[13px] text-app-link hover:underline"
							>
								{{ name.trim() ? t('New device group for {group}', { group: name.trim() }) : t('New device group for this group') }}
							</NuxtLink>
						</div>
						<p
							v-if="clientGroupsUnknown"
							role="alert"
							class="text-[13px] text-app-danger"
						>
							{{ t('Couldn’t load the device groups, so they can’t be changed here now. Reload the page to try again.') }}
						</p>
						<CheckList
							v-else-if="deviceAccess"
							v-model="clientGroups"
							:items="clientGroupItems"
							:search-label="t('Search device groups')"
							:aria-label="t('Device groups that allow this user group')"
							:empty="t('No device groups yet.')"
							mono
							:disabled="saving"
						/>
						<template v-else>
							<div class="flex flex-wrap gap-1.5">
								<NuxtLink
									v-for="id in clientGroups"
									:key="id"
									:to="{ path: '/device-groups/edit', query: { id } }"
									class="st-chip font-mono"
								>
									{{ id }}
								</NuxtLink>
								<span
									v-if="!clientGroups.length"
									class="text-[13px] text-app-text-3"
								>{{ t('None.') }}</span>
							</div>
							<p class="text-[13px] text-app-text-3">
								{{ t('Allow the group on a device group’s page.') }}
							</p>
						</template>
					</div>

					<div
						v-if="deviceAccess && isEditing"
						class="flex flex-col gap-2"
					>
						<h3 class="text-sm font-semibold text-app-text">
							{{ t('On devices’ own lists') }}
						</h3>
						<ul
							v-if="ownListDevices.length"
							class="flex flex-wrap gap-1.5"
						>
							<li
								v-for="d in ownListDevices"
								:key="d.id"
							>
								<NuxtLink
									:to="`/dashboard/${encodeURIComponent(d.id)}`"
									class="st-chip hover:bg-app-hover hover:text-app-text"
								>
									{{ d.name || d.id }}
								</NuxtLink>
							</li>
						</ul>
						<p class="text-[13px] text-app-text-3">
							{{ ownListDevices.length ? t('These devices allow the group themselves.') : t('No device allows the group on its own list.') }} {{ t('Change that in the Access card on a device’s page.') }}
						</p>
					</div>
				</div>
			</AppCard>

			<div class="flex flex-wrap items-center gap-2.5">
				<AppButton
					type="submit"
					:disabled="!name.trim() || saving"
				>
					{{ saving ? t('Saving…') : isEditing ? t('Save changes') : t('Create group') }}
				</AppButton>
				<AppButton
					variant="secondary"
					to="/user-groups"
				>
					{{ t('Cancel') }}
				</AppButton>
			</div>
		</form>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import CheckList, { type CheckItem } from '~/components/deviceGroups/CheckList.vue';
import type { ClientGroup, Permissions, User } from '~/types';
import { describeRules, type RawParams } from '~/utils/clientGroup';
import { t, tn } from '~/utils/i18n';
import { ADMINISTRATORS, PERMISSION_INFO, clientGroupsAllowing, membersOf, permissionLabel, reachesInAll, sameSet } from '~/utils/userGroupAccess';

const { $api } = useNuxtApp();
const route = useRoute();
const snackbar = useSnackbar();
const { deviceAccess, operator, sessionRecording } = useCapabilities();

const firstQuery = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined;
const editName = firstQuery(route.query.name) ?? '';

const isEditing = ref(!!editName);
const name = ref(editName);
const isAdministrators = computed(() => name.value.trim() === ADMINISTRATORS);
const loading = ref(true);
const loadError = ref('');
const saving = ref(false);

// `recordings` only where the server records terminals: an older server doesn't know it.
const permissionKeys = computed<(keyof Permissions)[]>(() => [
	'tunnels', 'commands', 'uploads', 'monitoring', 'scheduler', 'vault', 'auditlog',
	...(sessionRecording.value ? ['recordings' as const] : []),
]);
const permissions = reactive<Permissions>({
	commands: false, monitoring: false, scheduler: false, tunnels: false, uploads: false, vault: false, auditlog: false, recordings: false,
});

const users = ref<User[]>([]);
const allClientGroups = ref<ClientGroup[]>([]);
const members = ref<string[]>([]);
const clientGroups = ref<string[]>([]);
const savedMembers = ref<string[]>([]);
const savedClientGroups = ref<string[]>([]);
const ownListDevices = ref<{ id: string; name: string }[]>([]);
const numDevices = ref<number | null>(null);

/** Couldn't be loaded: shown as unknown, and not editable (a save would replace what's there). */
const membersUnknown = ref(false);
const clientGroupsUnknown = ref(false);
const existingNames = ref<string[]>([]);
/** Members are set here on servers with device_access; elsewhere on the users page. */
const canSetMembers = computed(() => deviceAccess.value && !membersUnknown.value);

/** The user's other groups, beside the checkbox. */
const alsoIn = (groups: string[], current: string): string | undefined => {
	const others = groups.filter(g => g !== current);
	return others.length ? t('Also in {groups}', { groups: others.join(', ') }) : undefined;
};
const userItems = computed<CheckItem[]>(() => users.value.map(u => ({
	value: u.username,
	label: u.username,
	sublabel: alsoIn(u.groups ?? [], name.value.trim()),
})));
const clientGroupItems = computed<CheckItem[]>(() => allClientGroups.value.map((g) => {
	const s = describeRules(g.params as RawParams | null);
	const n = g.num_clients ?? 0;
	return {
		value: g.id,
		label: g.id,
		sublabel: [g.description, s.text, tn('{n} device', '{n} devices', n)].filter(Boolean).join(' · '),
		warn: s.matchesNothing,
	};
}));
const reachDescription = computed(() => {
	if (!deviceAccess.value || !isEditing.value || numDevices.value === null) return t('Members reach the devices of the device groups that allow the group, and devices that list it themselves.');
	return reachesInAll(numDevices.value, name.value);
});

const load = async () => {
	try {
		const [loadedUsers, loadedGroups, names] = await Promise.all([
			$api.groupAccess.allUsers().catch(() => null),
			operator.value ? Promise.resolve([] as ClientGroup[]) : $api.groupAccess.allClientGroups().catch(() => null),
			$api.userGroups.all().then(list => list.map(ug => ug.name)).catch(() => [] as string[]),
		]);
		existingNames.value = names;
		membersUnknown.value = loadedUsers === null;
		clientGroupsUnknown.value = loadedGroups === null;
		const u: User[] = loadedUsers ?? [];
		const g: ClientGroup[] = loadedGroups ?? [];
		users.value = [...u].sort((a, b) => a.username.localeCompare(b.username));
		allClientGroups.value = g;
		if (editName) {
			const group = await $api.userGroups.show(editName);
			permissionKeys.value.forEach((key) => {
				permissions[key] = !!group.permissions?.[key];
			});
			members.value = membersOf(u, editName);
			clientGroups.value = clientGroupsAllowing(g, editName);
			if (deviceAccess.value && !operator.value && editName !== ADMINISTRATORS) {
				try {
					const a = await $api.groupAccess.userGroupAccess(editName);
					members.value = [...(a.members ?? [])];
					clientGroups.value = (a.client_groups ?? []).map(cg => cg.id);
					membersUnknown.value = false;
					// Still needed to choose from: without the list, only what's chosen could be shown.
					if (loadedGroups === null) clientGroupsUnknown.value = true;
					ownListDevices.value = a.devices ?? [];
					numDevices.value = a.num_devices;
				}
				catch {
					// What /users and /client-groups say is enough to edit.
				}
			}
			savedMembers.value = [...members.value];
			savedClientGroups.value = [...clientGroups.value];
		}
	}
	catch (e) {
		loadError.value = t('Couldn’t load the user group {group}: {error}', { group: editName, error: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
};
onMounted(load);

const save = async () => {
	const groupName = name.value.trim();
	if (!groupName || saving.value) return;
	// Saving is a PUT, which would overwrite a group of that name.
	if (!isEditing.value && (groupName === ADMINISTRATORS || existingNames.value.includes(groupName))) {
		snackbar.add({ type: 'error', text: t('A user group named {group} already exists. Open it from the list to change it.', { group: groupName }) });
		return;
	}
	saving.value = true;
	const editing = isEditing.value;
	try {
		const chosen = Object.fromEntries(permissionKeys.value.map(key => [key, !!permissions[key]])) as unknown as Permissions;
		await $api.userGroups.save(groupName, { permissions: chosen });
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t save the user group: {error}', { error: apiErrorMessage(e) }) });
		saving.value = false;
		return;
	}
	// The group exists now: saving again updates it.
	isEditing.value = true;
	if (!editing) await navigateTo({ query: { name: groupName } }, { replace: true });
	let membersError = '';
	let groupsError = '';
	if (deviceAccess.value) {
		if (canSetMembers.value && !sameSet(members.value, savedMembers.value)) {
			try {
				await $api.groupAccess.setMembers(groupName, members.value);
				savedMembers.value = [...members.value];
			}
			catch (e) {
				membersError = apiErrorMessage(e);
			}
		}
		if (!operator.value && !isAdministrators.value && !clientGroupsUnknown.value && !sameSet(clientGroups.value, savedClientGroups.value)) {
			try {
				await $api.groupAccess.setClientGroups(groupName, clientGroups.value);
				savedClientGroups.value = [...clientGroups.value];
			}
			catch (e) {
				groupsError = apiErrorMessage(e);
			}
		}
	}
	saving.value = false;
	if (membersError || groupsError) {
		const text = membersError && groupsError
			? t('The user group was saved, but not its members ({membersError}) or its device groups ({groupsError}).', { membersError, groupsError })
			: membersError
				? t('The user group was saved, but not its members ({error}).', { error: membersError })
				: t('The user group was saved, but not its device groups ({error}).', { error: groupsError });
		snackbar.add({ type: 'error', text });
		return;
	}
	snackbar.add({ type: 'success', text: editing ? t('User group updated') : t('User group created') });
	await navigateTo('/user-groups');
};
</script>

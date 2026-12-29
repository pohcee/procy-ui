<template>
	<SettingsLayout
		:heading="t('Device groups')"
		:description="t('Sets of devices, chosen one by one or by rules, and the user groups that can reach them.')"
	>
		<template #actions>
			<AppButton to="/device-groups/edit">
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add group') }}
			</AppButton>
		</template>

		<AppCard flush>
			<div
				v-if="pending && !response"
				class="px-4 py-10 text-center text-sm text-app-text-3"
			>
				{{ t('Loading device groups…') }}
			</div>
			<div
				v-else-if="error && !response"
				role="alert"
				class="px-4 py-10 text-center text-sm text-app-danger"
			>
				{{ t('Couldn’t load the device groups: {error}', { error: apiErrorMessage(error) }) }}
			</div>
			<div
				v-else-if="!response?.data?.length && page === 0"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
			>
				<Boxes
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					{{ t('No device groups yet') }}
				</p>
				<p class="max-w-md text-[13px] text-app-text-3">
					{{ t('Group devices to give user groups access to them together, and to run commands on them at once.') }}
				</p>
				<AppButton
					class="mt-2"
					to="/device-groups/edit"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Add group') }}
				</AppButton>
			</div>
			<template v-else>
				<div
					v-list-scroll="page"
					class="hidden xl:block"
				>
					<table class="st-table">
						<thead>
							<tr>
								<th scope="col">
									{{ t('Group') }}
								</th>
								<th scope="col">
									{{ t('Devices') }}
								</th>
								<th scope="col">
									{{ t('Members') }}
								</th>
								<th scope="col">
									{{ t('Who can reach') }}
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
								v-for="group in groups"
								:key="group.id"
							>
								<td class="max-w-[260px]">
									<NuxtLink
										:to="editLink(group.id)"
										class="block truncate font-mono text-[13px] font-medium text-app-text hover:underline"
									>{{ group.id }}</NuxtLink>
									<span
										v-if="group.description"
										class="mt-0.5 line-clamp-2 text-[13px] text-app-text-3"
									>{{ group.description }}</span>
									<span
										v-if="access.policyOf(group.id)"
										class="st-chip mt-1"
									>{{ t('Needs approved requests') }}</span>
								</td>
								<td class="max-w-[300px]">
									<span
										:class="['inline-flex items-start gap-1.5 text-[13px]', group.summary.matchesNothing ? 'font-medium text-app-warn' : 'text-app-text-2']"
									>
										<TriangleAlert
											v-if="group.summary.matchesNothing"
											class="mt-0.5 h-3.5 w-3.5 shrink-0"
											aria-hidden="true"
										/>
										<span class="line-clamp-3">{{ group.summary.text }}</span>
									</span>
								</td>
								<td class="whitespace-nowrap">
									<NuxtLink
										:to="groupDevicesLink(group.id)"
										class="text-[13px] text-app-link hover:underline"
										:aria-label="tn('Show the {n} devices of {group}', 'Show the {n} devices of {group}', group.num_clients ?? 0, { group: group.id })"
									>
										{{ countText(group) }}
									</NuxtLink>
								</td>
								<td>
									<div class="flex flex-wrap gap-1.5">
										<NuxtLink
											v-for="userGroup in group.allowed_user_groups"
											:key="userGroup"
											:to="userGroupLink(userGroup)"
											class="st-chip hover:bg-app-hover hover:text-app-text"
										>{{ userGroup }}</NuxtLink>
										<span
											v-if="!group.allowed_user_groups?.length"
											class="text-[13px] text-app-text-3"
										>{{ t('Administrators only') }}</span>
									</div>
								</td>
								<td class="text-right">
									<SettingsRowActions
										:items="rowActions(group)"
										:label="t('Actions for {name}', { name: group.id })"
									/>
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<ul
					v-list-scroll="page"
					class="divide-y divide-app-border-subtle xl:hidden"
				>
					<li
						v-for="group in groups"
						:key="group.id"
						class="flex items-start gap-3 px-4 py-3"
					>
						<div class="min-w-0 flex-1">
							<NuxtLink
								:to="editLink(group.id)"
								class="block truncate font-mono text-sm font-medium text-app-text"
							>
								{{ group.id }}
							</NuxtLink>
							<p
								v-if="group.description"
								class="mt-0.5 line-clamp-2 text-[13px] text-app-text-3"
							>
								{{ group.description }}
							</p>
							<p :class="['mt-1 text-[13px]', group.summary.matchesNothing ? 'font-medium text-app-warn' : 'text-app-text-2']">
								{{ group.summary.text }}
							</p>
							<NuxtLink
								:to="groupDevicesLink(group.id)"
								class="mt-0.5 inline-block text-[13px] text-app-link"
							>
								{{ countText(group) }}
							</NuxtLink>
							<span
								v-if="access.policyOf(group.id)"
								class="st-chip mt-1"
							>{{ t('Needs approved requests') }}</span>
							<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
								<span class="text-xs text-app-text-3">{{ t('Who can reach:') }}</span>
								<NuxtLink
									v-for="userGroup in group.allowed_user_groups"
									:key="userGroup"
									:to="userGroupLink(userGroup)"
									class="st-chip"
								>{{ userGroup }}</NuxtLink>
								<span
									v-if="!group.allowed_user_groups?.length"
									class="text-xs text-app-text-2"
								>{{ t('Administrators only') }}</span>
							</div>
						</div>
						<SettingsRowActions
							:items="rowActions(group)"
							:label="t('Actions for {name}', { name: group.id })"
						/>
					</li>
				</ul>
			</template>
			<SettingsPagination
				v-if="response?.data?.length || page > 0"
				:page="page"
				:items-per-page="ITEMS_PER_PAGE"
				:current-page-item-count="response?.data?.length ?? 0"
				:total-items="response?.meta?.count ?? 0"
				@previous="handlePrevious"
				@next="handleNext"
			/>
		</AppCard>

		<p class="flex items-start gap-2 px-1 text-[13px] text-app-text-3">
			<Info
				class="mt-0.5 h-4 w-4 shrink-0"
				aria-hidden="true"
			/>
			<span>
				{{ t('A person reaches a device as an administrator, through a user group allowed on one of its device groups, or through a user group on the device’s own list (its Access card).') }}
				{{ t('Their user groups’ permissions say what they can do there.') }}
			</span>
		</p>

		<Modal
			v-model="deleteConfirmOpen"
			:title="t('Delete device group?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('Do you want to delete the group {group}?')">
					<template #group>
						<span class="font-mono font-semibold text-app-text">{{ activeGroup?.id }}</span>
					</template>
				</AppRich>
				<template v-if="activeGroup?.allowed_user_groups?.length">
					{{ t('The devices themselves are not affected, but {groups} can no longer reach them through this group.', { groups: activeGroup.allowed_user_groups.join(', ') }) }}
				</template>
				<template v-else>
					{{ t('The devices themselves are not affected.') }}
				</template>
			</p>
		</Modal>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { Boxes, Info, MonitorSmartphone, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import type { ClientGroup } from '~/types';
import { describeRules, groupDevicesLink, type RawParams } from '~/utils/clientGroup';
import { t, tn } from '~/utils/i18n';
import { hashTarget } from '~/utils/renamedPages';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const route = useRoute();
// The device page links to /device-groups#<id>: open that group.
watch(() => route.hash, (hash) => {
	const linked = hashTarget(hash);
	if (linked) void navigateTo({ path: '/device-groups/edit', query: { id: linked } }, { replace: true });
}, { immediate: true });
const ITEMS_PER_PAGE = 20;
const page = ref<number>(0);

const deleteConfirmOpen = ref(false);
const activeGroup = ref<ClientGroup | null>(null);

const { data: response, refresh, pending, error } = useLazyAsyncData('device-groups', () => $api.groups.paginate(page.value * ITEMS_PER_PAGE, ITEMS_PER_PAGE), {
	watch: [page],
});
const groups = computed(() => (response.value?.data ?? []).map(g => ({ ...g, summary: describeRules(g.params as RawParams | null) })));

const access = useAccessRequests();
void access.load();

const editLink = (id: string) => ({ path: '/device-groups/edit', query: { id } });
const userGroupLink = (name: string) => ({ path: '/user-groups/edit', query: { name } });
const countText = (g: ClientGroup) => {
	const n = g.num_clients ?? 0;
	const text = tn('{n} device', '{n} devices', n);
	return n && g.num_clients_connected !== undefined ? `${text} · ${t('{n} online', { n: g.num_clients_connected })}` : text;
};

const handlePrevious = () => {
	if (page.value > 0) page.value--;
};
const handleNext = () => {
	page.value++;
};

const triggerDelete = (group: ClientGroup) => {
	activeGroup.value = group;
	deleteConfirmOpen.value = true;
};

const confirmDelete = async () => {
	if (!activeGroup.value) return;
	const id = activeGroup.value.id;
	try {
		await $api.groups.delete(encodeURIComponent(id));
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t delete the device group: {error}', { error: apiErrorMessage(e) }) });
		return;
	}
	if (access.policyOf(id)) access.setPolicy(id, null);
	snackbar.add({ type: 'success', text: t('Device group deleted') });
	deleteConfirmOpen.value = false;
	await refresh();
};

const rowActions = (group: ClientGroup) => [
	{ label: t('Edit'), icon: Pencil, action: () => navigateTo(editLink(group.id)) },
	{ label: t('Show devices'), icon: MonitorSmartphone, action: () => navigateTo(groupDevicesLink(group.id)) },
	{ label: t('Delete'), icon: Trash2, danger: true, action: () => triggerDelete(group) },
];
</script>

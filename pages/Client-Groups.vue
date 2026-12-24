<template>
	<SettingsLayout
		:heading="t('Client groups')"
		:description="t('Named sets of clients, and which user groups may access them.')"
	>
		<template #actions>
			<AppButton @click="groupModal?.openForCreate()">
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add group') }}
			</AppButton>
		</template>

		<div
			v-if="closedTunnels"
			class="mb-4 flex gap-3 rounded-[10px] border border-app-warn/40 bg-app-warn-bg p-4 text-sm text-app-warn"
			role="alert"
		>
			<div class="min-w-0 flex-1">
				<template v-if="closedTunnels.list.length">
					<p class="font-medium">
						{{ t('Public ports closed on devices of {group}', { group: closedTunnels.groupId }) }}
					</p>
					<p class="mt-1">
						{{ t('These ports let anyone in their ACL in without an approved request. They are closed now, and new public ports to these devices are refused. Use procy forward or the browser instead.') }}
					</p>
					<ul class="mt-2 list-disc pl-5">
						<li
							v-for="tun in closedTunnels.list"
							:key="`${tun.client_id}-${tun.tunnel_id}`"
						>
							<AppRich :text="t('{device}: port {port}')">
								<template #device>
									{{ tun.client_name || tun.client_id }}
								</template>
								<template #port>
									<span class="font-mono">{{ tun.port }}</span>
								</template>
							</AppRich>
						</li>
					</ul>
				</template>
				<template v-if="closedTunnels.doors.length">
					<p
						class="font-medium"
						:class="{ 'mt-3': closedTunnels.list.length }"
					>
						{{ t('Tunnels between devices still open') }}
					</p>
					<p class="mt-1">
						{{ doorWarning(closedTunnels.doors) }}
					</p>
					<ul class="mt-2 list-disc pl-5">
						<li
							v-for="d in closedTunnels.doors"
							:key="d.id"
						>
							<NuxtLink
								:to="`/tunnels/${encodeURIComponent(d.id)}`"
								class="underline"
							>
								{{ d.name || d.id }}
							</NuxtLink>
						</li>
					</ul>
				</template>
			</div>
			<button
				type="button"
				:aria-label="t('Dismiss')"
				class="-m-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-app-hover"
				@click="closedTunnels = null"
			>
				<X
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</div>

		<AppCard flush>
			<div
				v-if="pending && !response"
				class="px-4 py-10 text-center text-sm text-app-text-3"
			>
				{{ t('Loading client groups…') }}
			</div>
			<div
				v-else-if="!response?.data?.length"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
			>
				<Boxes
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					{{ t('No client groups yet') }}
				</p>
				<p class="text-[13px] text-app-text-3">
					{{ t('Group clients to run commands on them together and to limit who can reach them.') }}
				</p>
			</div>
			<template v-else>
				<table class="st-table hidden md:table">
					<thead>
						<tr>
							<th scope="col">
								ID
							</th>
							<th scope="col">
								{{ t('Description') }}
							</th>
							<th scope="col">
								{{ t('Allowed user groups') }}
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
							v-for="group in response.data"
							:key="group.id"
						>
							<td class="whitespace-nowrap font-mono text-[13px]">
								<span class="block max-w-[240px] truncate">{{ group.id }}</span>
							</td>
							<td class="max-w-[320px]">
								<span
									v-if="group.description"
									class="line-clamp-2 text-app-text-2"
								>{{ group.description }}</span>
								<span
									v-else
									class="text-app-text-4"
								>—</span>
								<span
									v-if="access.policyOf(group.id)"
									class="st-chip mt-1"
								>{{ t('Needs approved requests') }}</span>
							</td>
							<td>
								<div class="flex flex-wrap gap-1.5">
									<span
										v-for="userGroup in group.allowed_user_groups"
										:key="userGroup"
										class="st-chip"
									>{{ userGroup }}</span>
									<span
										v-if="!group.allowed_user_groups?.length"
										class="text-app-text-3"
									>{{ t('All users') }}</span>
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

				<ul class="divide-y divide-app-border-subtle md:hidden">
					<li
						v-for="group in response.data"
						:key="group.id"
						class="flex items-start gap-3 px-4 py-3"
					>
						<div class="min-w-0 flex-1">
							<p class="truncate font-mono text-sm font-medium text-app-text">
								{{ group.id }}
							</p>
							<p
								v-if="group.description"
								class="mt-0.5 line-clamp-2 text-[13px] text-app-text-3"
							>
								{{ group.description }}
							</p>
							<span
								v-if="access.policyOf(group.id)"
								class="st-chip mt-1"
							>{{ t('Needs approved requests') }}</span>
							<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
								<span class="text-xs text-app-text-3">{{ t('Access:') }}</span>
								<span
									v-for="userGroup in group.allowed_user_groups"
									:key="userGroup"
									class="st-chip"
								>{{ userGroup }}</span>
								<span
									v-if="!group.allowed_user_groups?.length"
									class="text-xs text-app-text-2"
								>{{ t('All users') }}</span>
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

		<ClientGroupModal
			ref="groupModal"
			@saved="onSaved"
		/>
		<Modal
			v-model="deleteConfirmOpen"
			:title="t('Delete client group?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('Do you want to delete the group {id}?')">
					<template #id>
						<span class="font-mono font-semibold text-app-text">{{ activeGroup?.id }}</span>
					</template>
				</AppRich>
				{{ t('The clients themselves are not affected.') }}
			</p>
		</Modal>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { Boxes, Pencil, Plus, Trash2, X } from 'lucide-vue-next';
import ClientGroupModal from '~/components/custom/ClientGroupModal.vue';
import type { ClientGroup } from '~/types';
import AppRich from '~/components/app/AppRich.vue';
import { t } from '~/utils/i18n';
import { doorWarning, type ClosedPublicTunnel, type DoorInto } from '~/utils/accessRequests';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const ITEMS_PER_PAGE = 20;
const page = ref<number>(0);

const groupModal = ref<InstanceType<typeof ClientGroupModal> | null>(null);
const deleteConfirmOpen = ref(false);
const activeGroup = ref<ClientGroup | null>(null);

const { data: response, refresh, pending } = useLazyAsyncData(`clients-group`, () => $api.groups.paginate(page.value, ITEMS_PER_PAGE), {
	watch: [page],
});

// Access requests: the public ports the server closed on the group's devices, which can't check an approval, and the
// tunnels between devices into devices that need approval, which keep working.
const access = useAccessRequests();
const closedTunnels = ref<{ groupId: string; list: ClosedPublicTunnel[]; doors: DoorInto[] } | null>(null);
const onSaved = async (groupId: string, list: ClosedPublicTunnel[], doors: DoorInto[] = []) => {
	closedTunnels.value = list.length || doors.length ? { groupId, list, doors } : null;
	await refresh();
};

const handlePrevious = async () => {
	if (page.value > 0) {
		page.value--;
		await refresh();
	}
};

const handleNext = async () => {
	page.value++;
	await refresh();
};

const triggerDelete = (group: ClientGroup) => {
	activeGroup.value = group;
	deleteConfirmOpen.value = true;
};

const confirmDelete = async () => {
	if (!activeGroup.value) return;
	await $api.groups.delete(activeGroup.value.id);
	if (access.policyOf(activeGroup.value.id)) access.setPolicy(activeGroup.value.id, null);
	snackbar.add({ type: 'success', text: t('Client group deleted') });
	deleteConfirmOpen.value = false;
	await refresh();
};

const rowActions = (group: ClientGroup) => [
	{ label: t('Edit'), icon: Pencil, action: () => groupModal.value?.openForEdit(group) },
	{ label: t('Delete'), icon: Trash2, danger: true, action: () => triggerDelete(group) },
];
</script>

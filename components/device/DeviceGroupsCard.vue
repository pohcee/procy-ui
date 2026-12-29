<!--
	The device groups this device is in, and why (pohcee/procy#107): the rules it matched in words, groups it is held
	in, who each group lets in. Administrators add it to device-list groups and take it off them, and see why it isn't
	in the other groups, with "add the tag" for groups that take devices by a plain tag. A server without
	`device_access` shows the group names only.
-->
<template>
	<AppCard
		:title="t('Device groups')"
		:description="detailed ? t('The groups this device is in, and why') : undefined"
	>
		<template
			v-if="canManage && addable.length"
			#actions
		>
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="busy"
				@click="openAdd()"
			>
				<Plus
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
				{{ t('Add to group') }}
			</AppButton>
		</template>

		<p
			v-if="error && !access"
			role="alert"
			class="mb-3 rounded-lg bg-app-warn-bg px-3 py-2 text-[13px] text-app-warn"
		>
			{{ t('Couldn’t load why this device is in its groups: {error}', { error }) }}
		</p>

		<!-- With the server's reasons -->
		<template v-if="detailed">
			<ul
				v-if="sorted.members.length"
				v-list-scroll
				class="flex flex-col"
			>
				<li
					v-for="g in sorted.members"
					:key="g.id"
					class="flex gap-3 border-t border-app-border-subtle py-2.5 first:border-t-0 first:pt-0"
				>
					<Boxes
						class="mt-0.5 h-4 w-4 flex-none text-app-text-3"
						aria-hidden="true"
					/>
					<div class="min-w-0 flex-1 text-[13px]">
						<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
							<NuxtLink
								:to="deviceGroupLink(g.id)"
								class="font-semibold text-app-text hover:text-app-link hover:underline"
							>{{ g.id }}</NuxtLink>
							<span
								v-if="g.held"
								class="rounded px-1.5 py-0.5 text-[11px] font-bold uppercase text-app-warn bg-app-warn-bg"
							>{{ t('Held') }}</span>
							<span
								v-if="g.approval"
								class="rounded bg-app-chip px-1.5 py-0.5 text-[11px] font-semibold text-app-text-2"
								:title="approvalWords(g.approval)"
							>{{ t('Needs approval') }}</span>
						</div>
						<p
							v-if="g.description"
							class="truncate text-xs text-app-text-3"
						>
							{{ g.description }}
						</p>
						<p
							v-if="g.held"
							class="mt-0.5 text-app-text-2"
						>
							{{ t('Held — no longer matches the group, but still needs approval under it until an administrator releases it.') }}
							<a
								v-if="isAdmin"
								href="#access-request"
								class="font-medium text-app-link hover:underline"
								@click.prevent="goToRelease"
							>{{ t('Release it') }}</a>
						</p>
						<p
							v-else-if="memberReason(g)"
							class="mt-0.5 text-app-text-2"
						>
							{{ t('Why: {reason}', { reason: memberReason(g) }) }}
						</p>
						<p class="mt-0.5 text-xs text-app-text-3">
							{{ capitalize(allowedWords(g)) }}<template v-if="g.approval">
								· {{ approvalWords(g.approval) }}
							</template>
						</p>
					</div>
					<AppButton
						v-if="canManage && canRemoveFromGroup(g)"
						variant="ghost"
						size="sm"
						:disabled="busy"
						:aria-label="t('Remove this device from {group}', { group: g.id })"
						@click="askRemove(g.id)"
					>
						{{ t('Remove') }}
					</AppButton>
				</li>
			</ul>
			<p
				v-else-if="!otherMemberNames.length"
				class="text-[13px] text-app-text-3"
			>
				{{ t('This device isn’t in any device group.') }}
			</p>
			<div
				v-if="otherMemberNames.length"
				:class="sorted.members.length ? 'mt-3 border-t border-app-border-subtle pt-3' : ''"
			>
				<p class="text-xs text-app-text-3">
					{{ sorted.members.length ? t('Also in these device groups, which don’t let your user groups in:') : t('In these device groups, none of which let your user groups in:') }}
				</p>
				<div class="mt-1.5 flex flex-wrap gap-1.5">
					<span
						v-for="name in otherMemberNames"
						:key="name"
						class="inline-flex max-w-full items-center gap-1.5 rounded-md bg-app-chip px-2 py-1 text-xs font-medium text-app-text-2"
					>
						<Boxes
							class="h-3.5 w-3.5 flex-none text-app-text-3"
							aria-hidden="true"
						/>
						<span class="min-w-0 truncate">{{ name }}</span>
					</span>
				</div>
			</div>

			<details
				v-if="isAdmin && sorted.others.length"
				class="group mt-3 border-t border-app-border-subtle pt-3"
			>
				<summary class="flex cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-app-link hover:underline [&::-webkit-details-marker]:hidden">
					<ChevronRight
						class="h-3.5 w-3.5 transition-transform group-open:rotate-90"
						aria-hidden="true"
					/>
					{{ t('Why not in other groups? ({n})', { n: sorted.others.length }) }}
				</summary>
				<ul
					v-list-scroll
					class="mt-2 flex flex-col"
				>
					<li
						v-for="g in sorted.others"
						:key="g.id"
						class="flex flex-wrap items-start justify-between gap-2 border-t border-app-border-subtle py-2 first:border-t-0"
					>
						<p class="min-w-0 flex-1 text-[13px] text-app-text-2">
							<AppRich :text="t('{group} {reason}.', { reason: notMemberReason(g) })">
								<template #group>
									<NuxtLink
										:to="deviceGroupLink(g.id)"
										class="font-medium text-app-text hover:text-app-link hover:underline"
									>{{ g.id }}</NuxtLink>
								</template>
							</AppRich>
						</p>
						<AppButton
							v-if="canManage && g.list_group"
							variant="secondary"
							size="sm"
							:disabled="busy"
							@click="openAdd(g.id)"
						>
							{{ t('Add to {group}…', { group: g.id }) }}
						</AppButton>
						<AppButton
							v-else-if="joinTags(g) && tagEdit.can"
							variant="secondary"
							size="sm"
							@click="emit('add-tags', joinTags(g) ?? [])"
						>
							<TagIcon
								class="h-3.5 w-3.5"
								aria-hidden="true"
							/>
							{{ t('Add tag {tags}', { tags: joinTags(g)?.join(', ') ?? '' }) }}
						</AppButton>
					</li>
				</ul>
			</details>
		</template>

		<!-- Group names only (an older server) -->
		<template v-else-if="!loading">
			<div
				v-if="device?.groups?.length"
				class="flex flex-wrap gap-1.5"
			>
				<NuxtLink
					v-for="group in device.groups"
					:key="group"
					:to="{ path: '/dashboard', query: { group } }"
					class="inline-flex max-w-full items-center gap-1.5 rounded-md bg-app-chip px-2 py-1 text-xs font-medium text-app-text-2 hover:text-app-link"
					:title="t('Devices in {group}', { group })"
				>
					<Boxes
						class="h-3.5 w-3.5 flex-none text-app-text-3"
						aria-hidden="true"
					/>
					<span class="min-w-0 truncate">{{ group }}</span>
				</NuxtLink>
			</div>
			<p
				v-else
				class="text-[13px] text-app-text-3"
			>
				{{ t('This device isn’t in any device group.') }}
			</p>
		</template>
		<p
			v-else
			class="text-[13px] text-app-text-3"
		>
			{{ t('Loading…') }}
		</p>

		<SettingsDialog
			v-model="addOpen"
			:title="t('Add {device} to a device group', { device: deviceName })"
			:submit-text="t('Add')"
			:submit-disabled="busy || !addChoice"
			@submit="add(addChoice)"
		>
			<p
				v-if="chosenGroup?.approval"
				role="alert"
				class="rounded-lg border border-app-warn/40 bg-app-warn-bg/40 p-3 text-[13px] text-app-text-2"
			>
				{{ t('{group} needs approval: people other than administrators will need an approved request to use this device.', { group: chosenGroup.id }) }}
			</p>
			<p class="text-[13px] text-app-text-2">
				{{ t('These groups take devices one by one. Groups that take devices by rules (a tag, the OS, …) are explained under “Why not in other groups?”.') }}
			</p>
			<fieldset class="flex flex-col">
				<legend class="sr-only">
					{{ t('Device group') }}
				</legend>
				<label
					v-for="g in addable"
					:key="g.id"
					class="flex min-h-11 cursor-pointer items-start gap-3 border-t border-app-border-subtle py-2.5 first:border-t-0"
				>
					<input
						v-model="addChoice"
						type="radio"
						name="add-to-group"
						:value="g.id"
						class="mt-0.5 h-4 w-4 flex-none accent-[rgb(var(--app-accent))]"
					>
					<span class="min-w-0 text-[13px]">
						<span class="font-medium text-app-text">{{ g.id }}</span>
						<span
							v-if="g.description"
							class="text-app-text-3"
						> · {{ g.description }}</span>
						<span class="block text-xs text-app-text-3">{{ capitalize(allowedWords(g)) }}<template v-if="g.approval"> · {{ approvalWords(g.approval) }}</template></span>
					</span>
				</label>
			</fieldset>
		</SettingsDialog>

		<Modal
			v-model="removeOpen"
			:title="t('Remove from device group?')"
			:ok-text="t('Remove')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="busy"
			@ok="confirmRemove"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('Take {device} out of device group {group}?', { device: deviceName })">
					<template #group>
						<span class="font-semibold text-app-text">{{ removing }}</span>
					</template>
				</AppRich>
			</p>
			<p
				v-if="losing.length"
				class="mt-2 text-sm text-app-text-2"
			>
				{{ tn('{groups} reaches the device only through this group and will no longer reach it.', '{groups} reach the device only through this group and will no longer reach it.', losing.length, { groups: joinWords(losing, 'and') }) }}
			</p>
			<p
				v-if="removingGroup?.approval"
				class="mt-2 text-sm text-app-text-2"
			>
				{{ t('The device stays held under this group’s approval until an administrator releases it.') }}
			</p>
		</Modal>
	</AppCard>
</template>

<script setup lang="ts">
import { Boxes, ChevronRight, Plus, Tag as TagIcon } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import Modal from '~/components/Modal.vue';
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import { isClientOnline } from '~/components/device/deviceHelpers';
import { apiErrorMessage } from '~/utils/apiError';
import { t, tn } from '~/utils/i18n';
import {
	addableGroups, allowedWords, approvalWords, canRemoveFromGroup, deviceGroupLink, joinWords, losingWithGroup, memberReason,
	notMemberReason, sortGroups, tagEditState, tagsToJoin, type DeviceAccessGroup,
} from '~/utils/deviceAccess';
import type { Client } from '~/types';

const props = defineProps<{ device?: Client }>();
const emit = defineEmits<{ (e: 'add-tags', tags: string[]): void }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const clientStore = useClientStore();
const { isAdmin: profileAdmin } = useIsAdmin();
const { serverAttributes } = useCapabilities();
const accessRequests = useAccessRequests();
const { access, error, loading, reload } = useDeviceAccess(() => props.device?.id);

const isAdmin = computed(() => access.value?.you?.admin ?? profileAdmin.value);
const detailed = computed(() => !!access.value);
const canManage = computed(() => isAdmin.value && detailed.value);
const sorted = computed(() => sortGroups(access.value?.groups ?? []));
/** Others than administrators get only the groups that let them in: the device's other groups by name. */
const otherMemberNames = computed(() => {
	if (isAdmin.value || !access.value) return [];
	const known = new Set(access.value.groups.map(g => g.id));
	return (props.device?.groups ?? []).filter(n => !known.has(n));
});
const addable = computed(() => addableGroups(access.value?.groups ?? []));
const deviceName = computed(() => props.device?.name || props.device?.id || t('this device'));
const joinTags = (g: DeviceAccessGroup) => tagsToJoin(g, props.device?.tags ?? []);
const tagEdit = computed(() => tagEditState({
	serverAttributes: serverAttributes.value,
	online: isClientOnline(props.device),
	needsRequest: accessRequests.blocked(props.device?.id),
}));
const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** The device's access panel at the top of the page lists the holds with their release buttons. */
const goToRelease = () => {
	const el = document.getElementById('access-request');
	el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	el?.focus({ preventScroll: true });
};

const busy = ref(false);
async function change(run: () => Promise<void>, done: string, failed: (error: string) => string) {
	const id = props.device?.id;
	if (!id) return false;
	busy.value = true;
	try {
		await run();
		snackbar.add({ type: 'success', text: done });
		// The device's own `groups` (chips, filters) follow.
		await Promise.all([reload(), clientStore.loadClientById(id)]);
		return true;
	}
	catch (e) {
		snackbar.add({ type: 'error', text: failed(apiErrorMessage(e)) });
		await reload();
		return false;
	}
	finally {
		busy.value = false;
	}
}

const addOpen = ref(false);
const addChoice = ref('');
const openAdd = (groupId = '') => {
	addChoice.value = groupId || (addable.value.length === 1 ? addable.value[0]!.id : '');
	addOpen.value = true;
};
async function add(groupId: string) {
	const id = props.device?.id;
	if (!groupId || !id) return;
	if (await change(() => $api.deviceAccess.addToGroup(groupId, id), t('Added to {group}', { group: groupId }), error => t('Couldn’t add the device to {group}: {error}', { group: groupId, error }))) {
		addOpen.value = false;
	}
}

const chosenGroup = computed(() => addable.value.find(g => g.id === addChoice.value));

const removeOpen = ref(false);
const removing = ref('');
const losing = computed(() => losingWithGroup(removing.value, access.value));
const removingGroup = computed(() => access.value?.groups.find(g => g.id === removing.value));
const askRemove = (groupId: string) => {
	removing.value = groupId;
	removeOpen.value = true;
};
async function confirmRemove() {
	const id = props.device?.id;
	const groupId = removing.value;
	if (!id || !groupId) return;
	if (await change(() => $api.deviceAccess.removeFromGroup(groupId, id), t('Removed from {group}', { group: groupId }), error => t('Couldn’t remove the device from {group}: {error}', { group: groupId, error }))) {
		removeOpen.value = false;
	}
}
</script>

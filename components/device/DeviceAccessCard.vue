<!--
	Who can reach this device and why (pohcee/procy#107). Administrators see every user group that reaches it with each
	path in words, the approval it needs, and the device's own list, which they edit here ("Give access"). Others see
	how they reach it themselves. A server without `device_access` shows the own list from the device payload only.
-->
<template>
	<AppCard
		v-if="showCard"
		title="Access"
		:description="isAdmin ? 'Who can reach this device, and why' : undefined"
	>
		<template
			v-if="isAdmin"
			#actions
		>
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="saving"
				@click="void openGive()"
			>
				<UserPlus
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
				Give access
			</AppButton>
		</template>

		<p
			v-if="error && !access"
			role="alert"
			class="mb-3 rounded-lg bg-app-warn-bg px-3 py-2 text-[13px] text-app-warn"
		>
			Couldn’t load who can reach this device: {{ error }}
		</p>
		<p
			v-if="loading"
			class="text-[13px] text-app-text-3"
		>
			Loading…
		</p>

		<!-- Administrators -->
		<template v-else-if="isAdmin">
			<ul
				class="flex flex-col"
				aria-label="Who can reach this device"
			>
				<li class="flex gap-3 py-2.5">
					<ShieldCheck
						class="mt-0.5 h-4 w-4 flex-none text-app-ok"
						aria-hidden="true"
					/>
					<div class="min-w-0 text-[13px]">
						<span class="font-semibold text-app-text">Administrators</span>
						<span class="text-app-text-3"> · always</span>
					</div>
				</li>
				<li
					v-for="ug in userGroups"
					:key="ug.name"
					class="flex gap-3 border-t border-app-border-subtle py-2.5"
				>
					<Users
						class="mt-0.5 h-4 w-4 flex-none text-app-text-3"
						aria-hidden="true"
					/>
					<div class="min-w-0 flex-1 text-[13px]">
						<NuxtLink
							:to="userGroupLink(ug.name)"
							class="font-semibold text-app-text hover:text-app-link hover:underline"
							:title="`Members and permissions of ${ug.name}`"
						>{{ ug.name }}</NuxtLink>
						<ul class="mt-0.5 flex flex-col gap-0.5 text-app-text-2">
							<li
								v-for="(v, i) in ug.via"
								:key="i"
							>
								<template v-if="v.kind === 'device'">
									on this device’s own list (below)
								</template>
								<template v-else>
									through device group
									<NuxtLink
										:to="deviceGroupLink(v.id)"
										class="font-medium text-app-link hover:underline"
									>{{ v.id }}</NuxtLink><template v-if="reasonOf(v.id)">
										— <span class="text-app-text-3">{{ reasonOf(v.id) }}</span>
									</template>
								</template>
							</li>
						</ul>
						<p
							v-if="ug.approval"
							class="mt-1 flex items-start gap-1.5 text-app-warn"
						>
							<Clock
								class="mt-0.5 h-3.5 w-3.5 flex-none"
								aria-hidden="true"
							/>
							<span>{{ capitalize(approvalWords(ug.approval)) }}</span>
						</p>
					</div>
				</li>
			</ul>
			<p
				v-if="access?.admins_only"
				class="mt-1 rounded-lg border border-app-border bg-app-surface-2 px-3 py-2.5 text-[13px] text-app-text-2"
			>
				Nobody but administrators can reach this device. <strong class="font-semibold">Give access</strong> to let a user group in.
			</p>
			<p
				v-else-if="!access && device?.groups?.length"
				class="mt-1 text-[13px] text-app-text-3"
			>
				The device groups it is in ({{ device.groups.join(', ') }}) may let more user groups in; this server doesn’t say which.
			</p>
			<p
				v-else-if="!access && !ownList.length"
				class="mt-1 text-[13px] text-app-text-3"
			>
				No user groups on this device’s own list.
			</p>

			<!-- The device's own list -->
			<div class="mt-4 border-t border-app-border-subtle pt-3.5">
				<h3 class="text-[13px] font-semibold text-app-text-3">
					This device’s own list
				</h3>
				<p class="mt-0.5 text-xs text-app-text-3">
					User groups allowed on this device alone, whatever device groups it is in.
				</p>
				<div class="mt-2 flex flex-wrap items-center gap-1.5">
					<span
						v-for="name in ownList"
						:key="name"
						class="inline-flex h-7 max-w-full items-center gap-1 rounded-md bg-app-chip pl-2 pr-0.5 text-xs font-medium text-app-text-2"
					>
						<Users
							class="h-3 w-3 flex-none text-app-text-3"
							aria-hidden="true"
						/>
						<span class="min-w-0 truncate">{{ name }}</span>
						<button
							type="button"
							class="inline-flex h-6 w-6 flex-none items-center justify-center rounded text-app-text-3 hover:bg-app-danger-bg hover:text-app-danger disabled:opacity-50"
							:aria-label="`Remove ${name} from this device's own list`"
							:disabled="saving"
							@click="askRemove(name)"
						>
							<X
								class="h-3.5 w-3.5"
								aria-hidden="true"
							/>
						</button>
					</span>
					<button
						type="button"
						class="h-7 rounded-md border border-dashed border-app-border-strong px-2 text-xs text-app-text-2 hover:bg-app-hover disabled:opacity-50"
						:disabled="saving"
						@click="void openGive()"
					>
						+ Give access
					</button>
				</div>
			</div>
			<p class="mt-3.5 text-xs text-app-text-3">
				Reaching a device isn’t doing anything there: what people can do is set by each user group’s permissions on the
				<NuxtLink
					:to="USER_GROUPS_PATH"
					class="text-app-link hover:underline"
				>User groups</NuxtLink> page.
			</p>
		</template>

		<!-- Others: how they reach it themselves -->
		<template v-else-if="you">
			<p
				v-if="!you.via.length"
				class="text-[13px] text-app-text-2"
			>
				None of your user groups can reach this device.
			</p>
			<template v-else>
				<p class="text-[13px] text-app-text-2">
					You can reach this device:
				</p>
				<ul class="mt-1.5 flex flex-col gap-1 text-[13px] text-app-text-2">
					<li
						v-for="(v, i) in you.via"
						:key="i"
						class="flex items-start gap-2"
					>
						<Users
							class="mt-0.5 h-3.5 w-3.5 flex-none text-app-text-3"
							aria-hidden="true"
						/>
						<span>{{ viaWords(v, access?.groups ?? []) }}</span>
					</li>
				</ul>
				<p
					v-if="you.approval"
					class="mt-2 flex items-start gap-1.5 text-[13px] text-app-warn"
				>
					<Clock
						class="mt-0.5 h-3.5 w-3.5 flex-none"
						aria-hidden="true"
					/>
					<span>{{ capitalize(approvalWords(you.approval)) }}.</span>
				</p>
			</template>
		</template>

		<GiveAccessDialog
			v-if="isAdmin"
			v-model="giveOpen"
			:device-name="deviceName"
			:own-list="ownList"
			:access="access"
			:saving="saving"
			@save="saveOwnList"
		/>
		<Modal
			v-model="removeOpen"
			title="Remove from this device’s own list?"
			ok-text="Remove"
			cancel-text="Cancel"
			:show-cancel="true"
			:ok-disabled="saving"
			@ok="confirmRemove"
		>
			<p class="text-sm text-app-text-2">
				Take <span class="font-semibold text-app-text">{{ removing }}</span> off the own list of {{ deviceName }}?
			</p>
			<p
				v-if="removal.keeps"
				class="mt-2 text-sm text-app-text-2"
			>
				Its people can still reach the device through device group {{ removal.through.join(', ') }}.
			</p>
			<p
				v-else
				class="mt-2 text-sm text-app-text-2"
			>
				Its people can no longer reach the device, unless another of their user groups can.
			</p>
		</Modal>
	</AppCard>
</template>

<script setup lang="ts">
import { Clock, ShieldCheck, UserPlus, Users, X } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import GiveAccessDialog from '~/components/device/GiveAccessDialog.vue';
import { apiErrorMessage } from '~/utils/apiError';
import {
	afterOwnListRemoval, approvalWords, deviceGroupLink, memberReason, ownListOfDevice, ownListPayload, USER_GROUPS_PATH, userGroupLink,
	viaWords, type DeviceAccessUserGroup,
} from '~/utils/deviceAccess';
import type { Client } from '~/types';

const props = defineProps<{ device: Client }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const clientStore = useClientStore();
const { isAdmin: profileAdmin } = useIsAdmin();
const { available, access, error, loading, reload } = useDeviceAccess(() => props.device?.id);

const isAdmin = computed(() => access.value?.you?.admin ?? profileAdmin.value);
const you = computed(() => access.value?.you ?? null);
/** Others see the card only with the server's answer; without it there's nothing to say about them. */
const showCard = computed(() => !!props.device?.id && (isAdmin.value || (available.value && (!!you.value || loading.value || !!error.value))));
const deviceName = computed(() => props.device?.name || props.device?.id || 'this device');

const ownList = computed(() => (access.value ? access.value.own_list : ownListOfDevice(props.device)));

/** With the server's answer, its user groups; without it, the own list is the only path known. */
const userGroups = computed<DeviceAccessUserGroup[]>(() => {
	if (access.value) return [...access.value.user_groups].sort((a, b) => a.name.localeCompare(b.name));
	return ownList.value.map(name => ({ name, via: [{ kind: 'device' as const }], approval: null }));
});

const reasonOf = (groupId: string) => {
	const g = access.value?.groups.find(x => x.id === groupId);
	return g ? memberReason(g) : '';
};
const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

const giveOpen = ref(false);
const saving = ref(false);
const openGive = async () => {
	// Start from the list as it is now: another administrator may have changed it.
	await reload();
	giveOpen.value = true;
};

async function writeOwnList(names: string[], done: string) {
	const id = props.device?.id;
	if (!id) return false;
	saving.value = true;
	try {
		await $api.deviceAccess.setOwnList(id, names);
		snackbar.add({ type: 'success', text: done });
		// The device payload carries the list too (the card reads it on servers without the access endpoint).
		if (clientStore.currentClient?.id === id) {
			clientStore.currentClient = { ...clientStore.currentClient, allowed_user_groups: ownListPayload(names).allowed_user_groups };
		}
		await reload();
		return true;
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn’t save the device’s own list: ${apiErrorMessage(e)}` });
		return false;
	}
	finally {
		saving.value = false;
	}
}

async function saveOwnList(names: string[]) {
	if (await writeOwnList(names, 'Access saved')) giveOpen.value = false;
}

const removeOpen = ref(false);
const removing = ref('');
const removal = computed(() => afterOwnListRemoval(removing.value, access.value));
const askRemove = (name: string) => {
	removing.value = name;
	removeOpen.value = true;
};
async function confirmRemove() {
	const name = removing.value;
	if (await writeOwnList(ownList.value.filter(n => n !== name), `${name} removed from the device’s own list`)) removeOpen.value = false;
}
</script>

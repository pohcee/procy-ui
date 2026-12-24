<template>
	<SettingsDialog
		v-model="isOpen"
		:title="isEditing ? t('Edit client group') : t('New client group')"
		:submit-text="isEditing ? t('Update') : t('Create')"
		:submit-disabled="!id || isSaving || !!policyProblem"
		@submit="save"
	>
		<div class="st-field">
			<label
				class="st-label"
				for="groupId"
			>{{ t('Group ID') }}</label>
			<input
				id="groupId"
				v-model="id"
				class="st-ctl font-mono"
				type="text"
				:disabled="isEditing"
				autocomplete="off"
				required
			>
		</div>
		<div class="st-field">
			<label
				class="st-label"
				for="groupDescription"
			>{{ t('Description') }}</label>
			<input
				id="groupDescription"
				v-model="description"
				class="st-ctl"
				type="text"
				autocomplete="off"
			>
		</div>
		<div class="st-field">
			<label
				class="st-label"
				for="groupUserGroups"
			>{{ t('Allowed user groups') }}</label>
			<input
				id="groupUserGroups"
				v-model="allowedUserGroupsText"
				class="st-ctl"
				type="text"
				autocomplete="off"
				:placeholder="t('e.g. admins, operators')"
				aria-describedby="groupUserGroupsHelp"
			>
			<span
				id="groupUserGroupsHelp"
				class="st-help"
			>{{ t('Comma separated. Leave empty to allow all users.') }}</span>
		</div>
		<AccessPolicyFields
			v-if="access.available.value"
			v-model:on="policyOn"
			v-model:approver-group="approverGroup"
			v-model:max-minutes="maxMinutes"
			v-model:recorded-only="recordedOnly"
			v-model:recorded-kind="recordedKind"
			:recorded-available="recordedTerminalAccess"
			:desktop-available="recordedDesktopAccess"
			:kind-choices="kindChoices"
			:group-names="userGroupNames"
			:disabled="isSaving"
		/>
		<p
			v-if="access.available.value && policyOn && connectionStateOnly(params)"
			role="alert"
			class="rounded-lg border border-app-warn/40 bg-app-warn-bg/40 p-3 text-[13px] text-app-text-2"
		>
			{{ connectionStateOnlyText() }}
		</p>
		<p
			v-if="access.available.value && policyOn"
			class="rounded-lg border border-app-border p-3 text-[13px] text-app-text-2"
		>
			{{ sharedCredentials() }}
		</p>
		<HeldDevices
			v-if="isEditing && isAdmin"
			:items="access.heldIn(id)"
			by="device"
		/>
	</SettingsDialog>
</template>

<script setup lang="ts">
import type { ClientGroup } from '~/types';
import { clientGroupSavePayload } from '~/utils/clientGroup';
import { t } from '~/utils/i18n';
import AccessPolicyFields from '~/components/accessRequests/AccessPolicyFields.vue';
import HeldDevices from '~/components/accessRequests/HeldDevices.vue';
import {
	connectionStateOnlyText, sharedCredentials, DEFAULT_POLICY_MINUTES, KIND_RECORDED_TERMINAL, MAX_POLICY_MINUTES, connectionStateOnly, durationProblem,
	policyBody, policyErrorMessage, type ClosedPublicTunnel, type DoorInto, type KindChoice, type RecordedKind,
} from '~/utils/accessRequests';

const emit = defineEmits<{ (e: 'saved', groupId: string, closedPublicTunnels: ClosedPublicTunnel[], doorsIntoDevices: DoorInto[]): void }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const isOpen = ref(false);
const isSaving = ref(false);
const isEditing = ref(false);

const id = ref('');
const description = ref('');
const allowedUserGroupsText = ref('');
/** The group's rules, as the server has them (only read here: for the warning of a connection-state-only group). */
const params = ref<Record<string, unknown> | null>(null);
const { isAdmin } = useIsAdmin();

// Access requests (only on servers that have them), saved after the group itself.
const access = useAccessRequests();
const policyOn = ref(false);
const approverGroup = ref('');
const maxMinutes = ref(DEFAULT_POLICY_MINUTES);
const recordedOnly = ref(false);
const recordedKind = ref<RecordedKind>(KIND_RECORDED_TERMINAL);
const { recordedTerminalAccess, recordedDesktopAccess } = useCapabilities();
/** Which kinds can be chosen now (a server with recorded desktops); null: unknown, the server decides. */
const kindChoices = ref<KindChoice[] | null>(null);
const userGroupNames = ref<string[]>([]);
const policyProblem = computed(() => (policyOn.value ? durationProblem(maxMinutes.value, MAX_POLICY_MINUTES) : ''));

const loadPolicy = (groupId: string) => {
	const policy = groupId ? access.policyOf(groupId) : null;
	policyOn.value = !!policy;
	approverGroup.value = policy?.approver_group ?? '';
	maxMinutes.value = policy?.max_minutes ?? DEFAULT_POLICY_MINUTES;
	recordedOnly.value = policy?.recorded_terminal_only ?? false;
	recordedKind.value = policy?.recorded_kind || KIND_RECORDED_TERMINAL;
	if (access.available.value && recordedDesktopAccess.value) {
		$api.accessRequests.kinds().then((k) => {
			kindChoices.value = k;
		}).catch(() => {});
	}
	if (access.available.value && !userGroupNames.value.length) {
		$api.userGroups.all().then((groups) => {
			userGroupNames.value = groups.map(g => g.name).filter(n => n && n !== 'Administrators');
		}).catch(() => {});
	}
};

const reset = () => {
	id.value = '';
	description.value = '';
	allowedUserGroupsText.value = '';
	params.value = null;
	loadPolicy('');
};

const openForCreate = () => {
	reset();
	isEditing.value = false;
	isOpen.value = true;
};

const openForEdit = (group: ClientGroup) => {
	reset();
	isEditing.value = true;
	id.value = group.id;
	description.value = group.description ?? '';
	allowedUserGroupsText.value = (group.allowed_user_groups ?? []).join(', ');
	params.value = (group.params ?? null) as Record<string, unknown> | null;
	loadPolicy(group.id);
	void access.refreshHeld();
	isOpen.value = true;
};

const close = () => {
	isOpen.value = false;
};

const save = async () => {
	if (!id.value) return;
	isSaving.value = true;
	try {
		const payload = clientGroupSavePayload({
			id: id.value,
			description: description.value,
			allowedUserGroupsText: allowedUserGroupsText.value,
		}, isEditing.value);
		if (isEditing.value) {
			await $api.groups.update(id.value, payload);
		}
		else {
			await $api.groups.create(payload);
		}
	}
	catch {
		snackbar.add({ type: 'error', text: t('Failed to save client group') });
		isSaving.value = false;
		return;
	}
	// Saved: trying again after a failed access request setting updates the group.
	const created = !isEditing.value;
	isEditing.value = true;
	let saved: PolicySaved = { closedPublicTunnels: [], doorsIntoDevices: [] };
	try {
		if (access.available.value) saved = await savePolicy(id.value);
		snackbar.add({ type: 'success', text: created ? t('Client group created') : t('Client group updated') });
		emit('saved', id.value, saved.closedPublicTunnels, saved.doorsIntoDevices);
		close();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('The client group was saved, but not its access request setting: {error}', { error: policyErrorMessage(e) }) });
		emit('saved', id.value, [], []);
	}
	finally {
		isSaving.value = false;
	}
};

interface PolicySaved { closedPublicTunnels: ClosedPublicTunnel[]; doorsIntoDevices: DoorInto[] }

/**
 * Turns the setting on, changes or removes it; returns the public ports the server closed on the group's devices,
 * and the tunnels between devices into devices that need approval.
 */
const savePolicy = async (groupId: string): Promise<PolicySaved> => {
	const none: PolicySaved = { closedPublicTunnels: [], doorsIntoDevices: [] };
	const had = access.policyOf(groupId);
	if (!policyOn.value) {
		if (had) {
			await $api.accessRequests.deletePolicy(groupId);
			access.setPolicy(groupId, null);
		}
		return none;
	}
	// only to a server that takes it: an older one would ignore it, and the person would think it saved
	const body = policyBody(approverGroup.value, maxMinutes.value, recordedTerminalAccess.value ? recordedOnly.value : undefined,
		recordedDesktopAccess.value ? recordedKind.value : undefined);
	const sameRecorded = (body.recorded_terminal_only ?? false) === (had?.recorded_terminal_only ?? false)
		&& (!('recorded_kind' in body) || body.recorded_kind === had?.recorded_kind);
	if (had && had.approver_group === body.approver_group && had.max_minutes === body.max_minutes && sameRecorded) return none;
	const { policy, closedPublicTunnels, doorsIntoDevices } = await $api.accessRequests.savePolicy(groupId, body);
	access.setPolicy(groupId, policy ?? {
		group_id: groupId, approver_group: body.approver_group, max_minutes: body.max_minutes,
		recorded_terminal_only: body.recorded_terminal_only ?? false,
		recorded_kind: body.recorded_terminal_only ? ('recorded_kind' in body && body.recorded_kind ? body.recorded_kind : had?.recorded_kind || KIND_RECORDED_TERMINAL) : '',
		updated_at: '', updated_by: '',
	});
	return { closedPublicTunnels, doorsIntoDevices };
};

defineExpose({ openForCreate, openForEdit });
</script>

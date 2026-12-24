<template>
	<SettingsLayout
		:heading="isEditing ? t('Device group {group}', { group: groupId }) : t('New device group')"
		:description="t('Which devices belong to the group, and which user groups can reach them.')"
	>
		<template #actions>
			<AppButton
				variant="ghost"
				to="/device-groups"
			>
				<ArrowLeft
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('All device groups') }}
			</AppButton>
		</template>

		<ClosedTunnelsNotice
			v-if="closedTunnels"
			:group-id="closedTunnels.groupId"
			:list="closedTunnels.list"
			:doors="closedTunnels.doors"
			@dismiss="closedTunnels = null"
		/>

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
			class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start"
			novalidate
			@submit.prevent="save"
		>
			<div class="flex min-w-0 flex-col gap-4">
				<AppCard :title="t('Group')">
					<div class="st-grid2">
						<div class="st-field">
							<label
								class="st-label"
								for="groupId"
							>{{ t('Group ID') }}</label>
							<input
								id="groupId"
								v-model="groupId"
								class="st-ctl font-mono"
								type="text"
								:disabled="isEditing || saving"
								autocomplete="off"
								:placeholder="t('e.g. {example}', { example: 'ci-runners' })"
								required
								aria-describedby="groupIdHelp"
							>
							<span
								id="groupIdHelp"
								class="st-help"
							>{{ isEditing ? t('The ID can’t be changed.') : t('Letters, digits, dots, dashes and underscores.') }}</span>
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
								:disabled="saving"
								:placeholder="t('Optional')"
							>
						</div>
					</div>
				</AppCard>

				<AppCard
					:title="t('Which devices?')"
					:description="summary.text"
				>
					<RulesEditor
						v-model="rules"
						:devices="devices"
						:devices-loading="devicesLoading"
						:devices-error="devicesError"
						:original="original"
						:labels-available="deviceAccess"
						:disabled="saving"
					/>
					<p
						v-if="rulesProblem"
						role="alert"
						class="mt-3 text-[13px] text-app-danger"
					>
						{{ rulesProblem }}
					</p>
				</AppCard>

				<AppCard :title="t('Who can reach these devices')">
					<UserGroupPicker
						v-model="allowedUserGroups"
						:legend="t('User groups')"
						:names="userGroupNames"
						:loading="userGroupsLoading"
						:disabled="saving"
					/>
					<p class="mt-3 text-[13px] text-app-text-3">
						{{ t('To give one user group access to a single device, use the Access card on the device’s page instead.') }}
						<NuxtLink
							to="/user-groups"
							class="text-app-link hover:underline"
						>{{ t('Manage user groups') }}</NuxtLink>
					</p>
				</AppCard>

				<AppCard
					v-if="access.available.value"
					:title="t('Access requests')"
				>
					<div class="flex flex-col gap-4">
						<AccessPolicyFields
							v-model:on="policyOn"
							v-model:approver-group="approverGroup"
							v-model:max-minutes="maxMinutes"
							v-model:recorded-only="recordedOnly"
							v-model:recorded-kind="recordedKind"
							:recorded-available="recordedTerminalAccess"
							:desktop-available="recordedDesktopAccess"
							:kind-choices="kindChoices"
							:group-names="userGroupNames"
							:disabled="saving"
						/>
						<p
							v-if="policyOn && connectionStateOnly(currentParams)"
							role="alert"
							class="rounded-lg border border-app-warn/40 bg-app-warn-bg/40 p-3 text-[13px] text-app-text-2"
						>
							{{ connectionStateOnlyText() }}
						</p>
						<p
							v-else-if="policyOn && reportedFieldsOnly(currentParams)"
							role="alert"
							class="rounded-lg border border-app-warn/40 bg-app-warn-bg/40 p-3 text-[13px] text-app-text-2"
						>
							{{ reportedFieldsOnlyText() }}
						</p>
						<p
							v-if="policyOn"
							class="rounded-lg border border-app-border p-3 text-[13px] text-app-text-2"
						>
							{{ sharedCredentials() }}
						</p>
						<HeldDevices
							v-if="isEditing && isAdmin"
							:items="access.heldIn(groupId)"
							by="device"
						/>
					</div>
				</AppCard>

				<div class="flex flex-wrap items-center gap-2.5">
					<AppButton
						type="submit"
						:disabled="!groupId.trim() || saving || !!rulesProblem || !!policyProblem"
					>
						{{ saving ? t('Saving…') : isEditing ? t('Save changes') : t('Create group') }}
					</AppButton>
					<AppButton
						variant="secondary"
						to="/device-groups"
					>
						{{ t('Cancel') }}
					</AppButton>
				</div>
			</div>

			<div class="flex flex-col gap-4 xl:sticky xl:top-4">
				<GroupPreview
					v-if="deviceAccess"
					:params="rulesProblem ? null : currentParams"
					:group-id="isEditing ? groupId : undefined"
					:needs-approval="policyOn"
					@result="preview = $event"
				/>
				<AppCard
					v-else
					:title="t('Devices in this group')"
				>
					<p :class="['text-[13px]', summary.matchesNothing ? 'text-app-warn' : 'text-app-text-2']">
						{{ summary.text }}
					</p>
					<p class="mt-2 text-[13px] text-app-text-3">
						{{ t('This server can’t show which devices match before saving. After saving, the device list shows the group’s devices.') }}
					</p>
				</AppCard>
			</div>
		</form>

		<Modal
			v-model="confirmEmptyOpen"
			:title="t('Save a group that matches no device?')"
			:ok-text="t('Save anyway')"
			:cancel-text="t('Keep editing')"
			:show-cancel="true"
			@ok="confirmEmpty"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('No device is in {group} with these rules, so the user groups you chose can’t reach any device through it.')">
					<template #group>
						<span class="font-mono font-semibold text-app-text">{{ groupId }}</span>
					</template>
				</AppRich>
			</p>
		</Modal>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import AccessPolicyFields from '~/components/accessRequests/AccessPolicyFields.vue';
import HeldDevices from '~/components/accessRequests/HeldDevices.vue';
import ClosedTunnelsNotice from '~/components/deviceGroups/ClosedTunnelsNotice.vue';
import GroupPreview from '~/components/deviceGroups/GroupPreview.vue';
import RulesEditor from '~/components/deviceGroups/RulesEditor.vue';
import UserGroupPicker from '~/components/deviceGroups/UserGroupPicker.vue';
import type { Client } from '~/types';
import type { GroupPreview as Preview } from '~/repository/modules/groupAccess';
import {
	reportedFieldsOnlyText, clientGroupSavePayload, describeRules, formFromParams, formProblem, paramsFromForm, reportedFieldsOnly, sameParams,
	type RawParams, type RulesForm,
} from '~/utils/clientGroup';
import {
	connectionStateOnlyText, sharedCredentials, DEFAULT_POLICY_MINUTES, KIND_RECORDED_TERMINAL, MAX_POLICY_MINUTES, connectionStateOnly, durationProblem,
	policyBody, policyErrorMessage, type ClosedPublicTunnel, type DoorInto, type KindChoice, type RecordedKind,
} from '~/utils/accessRequests';
import { t } from '~/utils/i18n';

const { $api } = useNuxtApp();
const route = useRoute();
const snackbar = useSnackbar();
const { isAdmin } = useIsAdmin();
const { deviceAccess, recordedTerminalAccess, recordedDesktopAccess } = useCapabilities();

const firstQuery = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined;
const editId = firstQuery(route.query.id) ?? '';

const isEditing = ref(!!editId);
const groupId = ref(editId);
const description = ref('');
const allowedUserGroups = ref<string[]>([]);
const original = ref<RawParams | null>(null);
const rules = ref<RulesForm>(formFromParams(null));
const loading = ref(!!editId);
const loadError = ref('');
const saving = ref(false);
const preview = ref<Preview | null>(null);
const confirmEmptyOpen = ref(false);
const closedTunnels = ref<{ groupId: string; list: ClosedPublicTunnel[]; doors: DoorInto[] } | null>(null);

const rulesProblem = computed(() => formProblem(rules.value));
const currentParams = computed<RawParams | null>(() => {
	if (rulesProblem.value) return null;
	try {
		return paramsFromForm(rules.value, original.value);
	}
	catch {
		return null;
	}
});
const summary = computed(() => (currentParams.value ? describeRules(currentParams.value) : { text: t('Fix the rules below.'), matchesNothing: false }));

// Devices, for the picker and the suggestions.
const devices = ref<Client[]>([]);
const devicesLoading = ref(true);
const devicesError = ref('');
const loadDevices = async () => {
	try {
		devices.value = await $api.groupAccess.devicesForRules();
	}
	catch (e) {
		devicesError.value = t('Couldn’t load the devices: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		devicesLoading.value = false;
	}
};

const userGroupNames = ref<string[]>([]);
const userGroupsLoading = ref(true);
const loadUserGroups = async () => {
	try {
		userGroupNames.value = (await $api.userGroups.all()).map(g => g.name).filter(n => n && n !== 'Administrators')
			.sort((a, b) => a.localeCompare(b));
	}
	catch {
		userGroupNames.value = [];
	}
	finally {
		userGroupsLoading.value = false;
	}
};

// Access requests (only on servers that have them), saved after the group itself.
const access = useAccessRequests();
const policyOn = ref(false);
const approverGroup = ref('');
const maxMinutes = ref(DEFAULT_POLICY_MINUTES);
const recordedOnly = ref(false);
const recordedKind = ref<RecordedKind>(KIND_RECORDED_TERMINAL);
const kindChoices = ref<KindChoice[] | null>(null);
const policyProblem = computed(() => (policyOn.value ? durationProblem(maxMinutes.value, MAX_POLICY_MINUTES) : ''));

const loadPolicy = async (id: string) => {
	await access.load();
	const policy = id ? access.policyOf(id) : null;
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
	if (id) void access.refreshHeld();
};

const loadGroup = async () => {
	try {
		const { data } = await $api.groups.show(encodeURIComponent(editId));
		description.value = data.description ?? '';
		allowedUserGroups.value = [...(data.allowed_user_groups ?? [])];
		original.value = (data.params ?? {}) as RawParams;
		rules.value = formFromParams(original.value);
	}
	catch (e) {
		loadError.value = t('Couldn’t load the device group {group}: {error}', { group: editId, error: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
};

onMounted(() => {
	void loadDevices();
	void loadUserGroups();
	void loadPolicy(editId);
	if (editId) void loadGroup();
	else {
		// From a user group's page: the new group allows that user group.
		const allow = firstQuery(route.query.allow);
		if (allow) allowedUserGroups.value = [allow];
	}
});

/**
 * A group that matches nothing is saved only after a confirmation, when its rules are sent (new, or changed). The
 * preview may still be on its way for the latest rules: then the server is asked here.
 */
const matchesNothing = async (): Promise<boolean> => {
	const params = currentParams.value;
	if (!params) return false;
	if (isEditing.value && sameParams(params, original.value)) return false;
	if (describeRules(params).matchesNothing) return true;
	if (!deviceAccess.value) return false;
	if (preview.value) return preview.value.total === 0;
	try {
		return (await $api.groupAccess.preview(params, isEditing.value ? groupId.value : undefined)).total === 0;
	}
	catch {
		// The save gives the server's reason.
		return false;
	}
};

const save = async () => {
	if (!groupId.value.trim() || rulesProblem.value || policyProblem.value || saving.value) return;
	saving.value = true;
	const empty = await matchesNothing();
	saving.value = false;
	if (empty) {
		confirmEmptyOpen.value = true;
		return;
	}
	void doSave();
};
const confirmEmpty = () => {
	confirmEmptyOpen.value = false;
	void doSave();
};

const doSave = async () => {
	const params = currentParams.value;
	if (!params) return;
	const id = groupId.value.trim();
	saving.value = true;
	const editing = isEditing.value;
	try {
		const payload = clientGroupSavePayload({
			id, description: description.value, allowedUserGroups: allowedUserGroups.value, params, original: original.value,
		}, editing);
		if (editing) await $api.groups.update(encodeURIComponent(id), payload);
		else await $api.groups.create(payload);
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t save the device group: {error}', { error: apiErrorMessage(e) }) });
		saving.value = false;
		return;
	}
	// Saved: from here on, saving again updates the group.
	isEditing.value = true;
	groupId.value = id;
	original.value = params;
	if (!editing) await navigateTo({ query: { id } }, { replace: true });
	let saved: PolicySaved = { closedPublicTunnels: [], doorsIntoDevices: [] };
	try {
		if (access.available.value) saved = await savePolicy(id);
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('The device group was saved, but not its access request setting: {error}', { error: policyErrorMessage(e) }) });
		saving.value = false;
		return;
	}
	saving.value = false;
	snackbar.add({ type: 'success', text: editing ? t('Device group updated') : t('Device group created') });
	if (saved.closedPublicTunnels.length || saved.doorsIntoDevices.length) {
		// Stay: the administrator should see what was closed.
		closedTunnels.value = { groupId: id, list: saved.closedPublicTunnels, doors: saved.doorsIntoDevices };
		return;
	}
	await navigateTo('/device-groups');
};

interface PolicySaved { closedPublicTunnels: ClosedPublicTunnel[]; doorsIntoDevices: DoorInto[] }

/**
 * Turns the setting on, changes or removes it; returns the public ports the server closed on the group's devices,
 * and the tunnels between devices into devices that need approval.
 */
const savePolicy = async (id: string): Promise<PolicySaved> => {
	const none: PolicySaved = { closedPublicTunnels: [], doorsIntoDevices: [] };
	const had = access.policyOf(id);
	if (!policyOn.value) {
		if (had) {
			await $api.accessRequests.deletePolicy(id);
			access.setPolicy(id, null);
		}
		return none;
	}
	// only to a server that takes it: an older one would ignore it, and the person would think it saved
	const body = policyBody(approverGroup.value, maxMinutes.value, recordedTerminalAccess.value ? recordedOnly.value : undefined,
		recordedDesktopAccess.value ? recordedKind.value : undefined);
	const sameRecorded = (body.recorded_terminal_only ?? false) === (had?.recorded_terminal_only ?? false)
		&& (!('recorded_kind' in body) || body.recorded_kind === had?.recorded_kind);
	if (had && had.approver_group === body.approver_group && had.max_minutes === body.max_minutes && sameRecorded) return none;
	const { policy, closedPublicTunnels, doorsIntoDevices } = await $api.accessRequests.savePolicy(id, body);
	access.setPolicy(id, policy ?? {
		group_id: id, approver_group: body.approver_group, max_minutes: body.max_minutes,
		recorded_terminal_only: body.recorded_terminal_only ?? false,
		recorded_kind: body.recorded_terminal_only ? ('recorded_kind' in body && body.recorded_kind ? body.recorded_kind : had?.recorded_kind || KIND_RECORDED_TERMINAL) : '',
		updated_at: '', updated_by: '',
	});
	return { closedPublicTunnels, doorsIntoDevices };
};
</script>

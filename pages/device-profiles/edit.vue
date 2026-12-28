<template>
	<SettingsLayout
		:heading="profileId ? t('Device profile {name}', { name: savedName }) : t('New device profile')"
		:description="t('Which devices the profile is for, and what it sets on them.')"
	>
		<template #actions>
			<AppButton
				variant="ghost"
				to="/device-profiles"
			>
				<ArrowLeft
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('All device profiles') }}
			</AppButton>
		</template>

		<AppCard v-if="!ready">
			<p class="text-sm text-app-text-3">
				{{ t('Loading…') }}
			</p>
		</AppCard>
		<AppCard v-else-if="!isAdmin || !deviceProfiles">
			<p class="text-sm text-app-text-3">
				{{ isAdmin ? t('This server doesn’t have device profiles.') : t('Only administrators can see and change device profiles.') }}
			</p>
		</AppCard>
		<AppCard v-else-if="loadError">
			<p
				role="alert"
				class="text-sm text-app-danger"
			>
				{{ loadError }}
			</p>
		</AppCard>
		<AppCard v-else-if="loading">
			<p class="text-sm text-app-text-3">
				{{ t('Loading the profile…') }}
			</p>
		</AppCard>

		<form
			v-else
			:class="['grid grid-cols-1 gap-4', profileId ? 'xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start' : '']"
			novalidate
			@submit.prevent="save"
		>
			<div class="flex min-w-0 flex-col gap-4">
				<AppCard :title="t('Profile')">
					<div class="st-grid2">
						<div class="st-field">
							<label
								class="st-label"
								:for="`${uid}-name`"
							>{{ t('Name') }}</label>
							<input
								:id="`${uid}-name`"
								v-model="name"
								class="st-ctl"
								type="text"
								maxlength="100"
								autocomplete="off"
								required
								:disabled="saving"
								:placeholder="t('e.g. {example}', { example: t('Branch offices') })"
							>
						</div>
						<div class="st-field">
							<label
								class="st-label"
								:for="`${uid}-description`"
							>{{ t('Description') }}</label>
							<input
								:id="`${uid}-description`"
								v-model="description"
								class="st-ctl"
								type="text"
								maxlength="1000"
								autocomplete="off"
								:disabled="saving"
								:placeholder="t('Optional')"
							>
						</div>
					</div>
				</AppCard>

				<AppCard
					:title="t('Which devices?')"
					:description="t('The profile is for every device in these groups, also those that join later, and for the single devices you choose.')"
				>
					<div class="flex flex-col gap-5">
						<div class="flex flex-col gap-2">
							<h3 class="st-label">
								{{ t('Device groups') }}
							</h3>
							<p
								v-if="groupsError"
								role="alert"
								class="text-[13px] text-app-danger"
							>
								{{ groupsError }}
							</p>
							<CheckList
								v-else
								v-model="groupIds"
								:items="groupItems"
								:aria-label="t('Device groups')"
								:search-label="t('Search device groups')"
								:empty="groupsLoading ? t('Loading device groups…') : t('No device groups yet')"
								mono
								:disabled="saving"
							/>
						</div>
						<div class="flex flex-col gap-2">
							<h3 class="st-label">
								{{ t('Single devices') }}
							</h3>
							<DevicePicker
								v-model="clientIds"
								:devices="devices"
								:loading="devicesLoading"
								:loaded="!devicesLoading && !devicesError"
								:error="devicesError"
							/>
						</div>
					</div>
				</AppCard>

				<AppCard
					:title="t('Settings')"
					:description="t('Tick what this profile sets. The rest is left to the next profile and each device’s rport.conf.')"
				>
					<SettingsFields
						v-model="settings"
						:disabled="saving"
					/>
				</AppCard>

				<AppCard
					v-if="profileTunnels && loadedTunnels"
					:title="t('Tunnels between devices')"
					:description="t('Each device gets one of each of these tunnels. Tunnels of several profiles add up.')"
				>
					<ProfileTunnels
						v-model="tunnels"
						:devices="devices"
						:devices-loading="devicesLoading"
						:saved="savedTunnels.map(x => x.id ?? '')"
						:disabled="saving"
					/>
				</AppCard>

				<AppCard
					v-if="profileStorage && loadedStorage"
					:title="t('Cloud storage')"
					:description="t('Each device gets each of these copies and cloud drives. Those of several profiles add up.')"
				>
					<ProfileStorage
						v-model="storage"
						:saved="savedStorage"
						:disabled="saving"
					/>
				</AppCard>

				<p
					v-if="error"
					role="alert"
					class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
				>
					{{ error }}
				</p>
				<div class="flex flex-wrap items-center gap-2.5">
					<AppButton
						type="submit"
						:disabled="!name.trim() || saving || hasProblems"
					>
						{{ saving ? t('Saving…') : profileId ? t('Save changes') : t('Create profile') }}
					</AppButton>
					<AppButton
						variant="secondary"
						to="/device-profiles"
					>
						{{ t('Cancel') }}
					</AppButton>
				</div>
			</div>

			<AppCard
				v-if="profileId"
				:title="t('Devices with this profile')"
				:description="tn('{n} device', '{n} devices', saved.length)"
				class="xl:sticky xl:top-4"
			>
				<template #actions>
					<AppButton
						variant="ghost"
						size="sm"
						:aria-label="t('Reload')"
						:disabled="reloading"
						@click="reloadDevices"
					>
						<RefreshCw
							:class="['h-4 w-4', reloading ? 'animate-spin' : '']"
							aria-hidden="true"
						/>
					</AppButton>
				</template>
				<ul
					v-if="saved.length"
					class="flex max-h-[70vh] flex-col divide-y divide-app-border-subtle overflow-y-auto"
				>
					<li
						v-for="d in saved"
						:key="d.clientId"
						class="flex flex-col gap-1.5 py-2"
					>
						<div class="flex items-center justify-between gap-3">
							<NuxtLink
								:to="{ path: `/dashboard/${encodeURIComponent(d.clientId)}`, query: { tab: 'settings' } }"
								class="min-w-0 truncate text-[13px] text-app-text hover:text-app-link hover:underline"
								:title="d.name"
							>{{ d.name }}</NuxtLink>
							<SettingsStateChip :state="d.state" />
						</div>
						<div
							v-for="x in tunnelsOf(d.clientId)"
							:key="x.tunnelId"
							class="flex flex-col items-start gap-1 border-l-2 border-app-border-subtle pl-2.5 text-xs text-app-text-3"
						>
							<NuxtLink
								v-if="x.doorId"
								:to="`/tunnels/${encodeURIComponent(x.doorId)}`"
								class="max-w-full truncate hover:text-app-link hover:underline"
								:title="`${x.name} · ${x.listen}`"
							>{{ x.name }} · <span class="font-mono">{{ x.listen }}</span></NuxtLink>
							<span
								v-else
								class="max-w-full truncate"
							>{{ x.name }}</span>
							<span
								v-if="x.problem"
								:class="x.problem === 'pending' ? '' : 'text-app-warn'"
							>{{ tunnelProblemText(x.problem) }}</span>
							<DoorStatusPill
								v-else-if="doors[x.doorId]"
								:door="doors[x.doorId]!"
							/>
						</div>
						<div
							v-for="x in storageOf(d.clientId)"
							:key="x.itemId"
							class="flex flex-col items-start gap-1 border-l-2 border-app-border-subtle pl-2.5 text-xs text-app-text-3"
						>
							<NuxtLink
								v-if="x.id"
								:to="storageTab(d.clientId)"
								class="max-w-full truncate font-mono hover:text-app-link hover:underline"
								:title="`${x.name} · ${x.prefix}`"
							>{{ x.name }} · {{ x.prefix }}</NuxtLink>
							<span
								v-else
								class="max-w-full truncate font-mono"
							>{{ x.name }}</span>
							<span
								v-if="x.problem"
								:class="x.problem === 'pending' ? '' : 'text-app-warn'"
							>{{ storageProblemText(x.problem) }}</span>
							<StateChip
								v-else-if="x.state"
								:state="x.state"
							/>
						</div>
					</li>
				</ul>
				<p
					v-else
					class="text-[13px] text-app-text-3"
				>
					{{ t('No device has this profile yet.') }}
				</p>
			</AppCard>
		</form>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { ArrowLeft, RefreshCw } from 'lucide-vue-next';
import CheckList, { type CheckItem } from '~/components/deviceGroups/CheckList.vue';
import DevicePicker from '~/components/deviceGroups/DevicePicker.vue';
import SettingsFields from '~/components/deviceProfiles/SettingsFields.vue';
import ProfileStorage from '~/components/deviceProfiles/ProfileStorage.vue';
import ProfileTunnels from '~/components/deviceProfiles/ProfileTunnels.vue';
import SettingsStateChip from '~/components/deviceProfiles/SettingsStateChip.vue';
import DoorStatusPill from '~/components/doors/DoorStatusPill.vue';
import StateChip from '~/components/storage/StateChip.vue';
import type { Client } from '~/types';
import {
	formFromSettings, formProblems, profileErrorMessage, settingsFromForm, type DeviceProfile, type DeviceSettings, type ProfileDevice,
} from '~/utils/deviceProfiles';
import type { Door } from '~/utils/doors';
import { t, tn } from '~/utils/i18n';
import { emptyStorage, storageDeviceName, storageDeviceState, storageInput, storageProblemText, type ProfileStorageDevice } from '~/utils/profileStorage';
import { tunnelProblemText, type ProfileTunnel, type ProfileTunnelDevice } from '~/utils/profileTunnels';
import { storageTab } from '~/utils/storage';

// Another profile is another page: it is read once.
definePageMeta({ key: route => route.fullPath });

const { $api } = useNuxtApp();
const route = useRoute();
const snackbar = useSnackbar();
const { isAdmin, profileReady } = useIsAdmin();
const { deviceProfiles, profileTunnels, profileStorage } = useCapabilities();
const statusStore = useStatusStore();
const ready = computed(() => !!statusStore.status?.version && profileReady.value);
const uid = useId();

const firstQuery = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined;
const profileId = firstQuery(route.query.id) ?? '';

const name = ref('');
const savedName = ref('');
const description = ref('');
const groupIds = ref<string[]>([]);
const clientIds = ref<string[]>([]);
const original = ref<DeviceSettings>({});
const settings = ref(formFromSettings({}));
/** The devices the profile is for, as saved. */
const saved = ref<ProfileDevice[]>([]);
const tunnels = ref<ProfileTunnel[]>([]);
/** As the page got them; null when the answer didn't say: then they aren't shown or saved. */
const loadedTunnels = ref<ProfileTunnel[] | null>([]);
/** As saved, with what became of them on each device, and the tunnels that were made, by id. */
const savedTunnels = ref<ProfileTunnel[]>([]);
const tunnelDevices = ref<ProfileTunnelDevice[]>([]);
const doors = ref<Record<string, Door>>({});
const tunnelsOf = (clientId: string) => tunnelDevices.value.filter(x => x.clientId === clientId)
	.map(x => ({ ...x, name: savedTunnels.value.find(s => s.id === x.tunnelId)?.name ?? '' }));
/** The copies and cloud drives, the same way. */
const storage = ref(emptyStorage());
const loadedStorage = ref<typeof storage.value | null>(emptyStorage());
const savedStorage = ref(emptyStorage());
const storageDevices = ref<ProfileStorageDevice[]>([]);
const storageOf = (clientId: string) => storageDevices.value.filter(x => x.clientId === clientId)
	.map(x => ({ ...x, name: storageDeviceName(x, savedStorage.value), state: storageDeviceState(x, savedStorage.value) }));
const loading = ref(!!profileId);
const loadError = ref('');
const saving = ref(false);
const error = ref('');
const hasProblems = computed(() => Object.keys(formProblems(settings.value)).length > 0);

const fill = (p: DeviceProfile) => {
	name.value = savedName.value = p.name;
	description.value = p.description;
	groupIds.value = p.groupIds;
	clientIds.value = p.clientIds;
	original.value = p.settings;
	settings.value = formFromSettings(p.settings);
	tunnels.value = [...p.tunnels];
	loadedTunnels.value = p.tunnelsKnown ? p.tunnels : null;
	storage.value = p.storage;
	loadedStorage.value = p.storageKnown ? p.storage : null;
	fillState(p);
};
/** What became of the profile on its devices. */
const fillState = (p: DeviceProfile) => {
	saved.value = [...p.devices].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
	savedTunnels.value = p.tunnels;
	tunnelDevices.value = p.tunnelDevices;
	savedStorage.value = p.storage;
	storageDevices.value = p.storageDevices;
	if (!p.tunnelDevices.some(x => x.doorId)) return;
	// their status only adds to it: without it, the list says what the profile knows
	$api.doors.list().then((all) => {
		doors.value = Object.fromEntries(all.map(d => [d.id, d]));
	}).catch(() => {});
};
const loadProfile = async () => {
	try {
		fill(await $api.deviceProfiles.get(profileId));
	}
	catch (e) {
		loadError.value = t('Couldn’t load the device profile: {error}', { error: profileErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
};

const reloading = ref(false);
const reloadDevices = async () => {
	reloading.value = true;
	try {
		fillState(await $api.deviceProfiles.get(profileId));
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t load the device profile: {error}', { error: profileErrorMessage(e) }) });
	}
	finally {
		reloading.value = false;
	}
};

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

const groupItems = ref<CheckItem[]>([]);
const groupsLoading = ref(true);
const groupsError = ref('');
const loadGroups = async () => {
	try {
		groupItems.value = (await $api.groupAccess.allClientGroups()).map(g => ({
			value: g.id, label: g.id, sublabel: [g.description, tn('{n} device', '{n} devices', g.num_clients ?? 0)].filter(Boolean).join(' · '),
		}));
	}
	catch (e) {
		groupsError.value = t('Couldn’t load the device groups: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		groupsLoading.value = false;
	}
};

let started = false;
watch(() => isAdmin.value && deviceProfiles.value, (can) => {
	if (!can || started) return;
	started = true;
	void loadDevices();
	void loadGroups();
	if (profileId) void loadProfile();
}, { immediate: true });

const save = async () => {
	if (!name.value.trim() || hasProblems.value || saving.value) return;
	saving.value = true;
	error.value = '';
	const input = {
		name: name.value.trim(), description: description.value.trim(), client_group_ids: groupIds.value, client_ids: clientIds.value,
		settings: settingsFromForm(settings.value, original.value),
		// only when they changed: left out, the profile keeps those it has, also what someone else changed meanwhile
		...(profileTunnels.value && loadedTunnels.value && JSON.stringify(tunnels.value) !== JSON.stringify(loadedTunnels.value)
			? { tunnels: tunnels.value }
			: {}),
		...(profileStorage.value && loadedStorage.value && JSON.stringify(storage.value) !== JSON.stringify(loadedStorage.value)
			? { storage: storageInput(storage.value) }
			: {}),
	};
	try {
		if (profileId) await $api.deviceProfiles.update(profileId, input);
		else await $api.deviceProfiles.create(input);
	}
	catch (e) {
		error.value = t('Couldn’t save the device profile: {error}', { error: profileErrorMessage(e) });
		saving.value = false;
		return;
	}
	saving.value = false;
	snackbar.add({ type: 'success', text: profileId ? t('Device profile updated') : t('Device profile created') });
	await navigateTo('/device-profiles');
};
</script>

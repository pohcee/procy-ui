<template>
	<new-page-wrapper>
		<AppPage v-if="clientError">
			<div class="flex flex-col items-center gap-3 rounded-xl border border-app-border bg-app-surface px-6 py-14 text-center">
				<h1 class="text-lg font-semibold text-app-text">
					{{ clientError === 'not-found' ? t('Device not found') : t('Couldn’t load this device') }}
				</h1>
				<p class="max-w-md text-sm text-app-text-3">
					<template v-if="clientError === 'not-found'">
						<AppRich :text="t('No client with ID {id} is known to this server.')">
							<template #id>
								<span class="font-mono text-app-text-2">{{ deviceId }}</span>
							</template>
						</AppRich>
						{{ t('It may have been removed.') }}
					</template>
					<template v-else>
						{{ t('The server didn’t return details for this device. Check your connection and try again.') }}
					</template>
				</p>
				<div class="mt-2 flex flex-wrap justify-center gap-2.5">
					<AppButton
						variant="secondary"
						to="/dashboard"
					>
						{{ t('Back to devices') }}
					</AppButton>
					<AppButton
						v-if="clientError !== 'not-found'"
						@click="clientStore.loadClientById(String(deviceId))"
					>
						{{ t('Try again') }}
					</AppButton>
				</div>
			</div>
		</AppPage>
		<DeviceHeader
			v-else
			:device="device"
			:device-id="String(deviceId)"
			@action="onAction"
		>
			<div
				ref="tablistEl"
				role="tablist"
				:aria-label="t('Device sections')"
				class="scrollbar-hide -mx-4 mt-3 flex gap-1 overflow-x-auto overflow-y-hidden px-4 sm:mx-0 sm:px-0 md:mt-[18px]"
				@keydown="onTabKeydown"
			>
				<button
					v-for="tab in tabs"
					:id="`device-tab-${tab.id}`"
					:key="tab.id"
					type="button"
					role="tab"
					:aria-selected="currentTab?.id === tab.id"
					:aria-controls="`device-panel-${tab.id}`"
					:tabindex="currentTab?.id === tab.id ? 0 : -1"
					:class="[
						'-mb-px h-11 flex-none whitespace-nowrap border-b-2 px-3.5 text-sm transition-colors',
						currentTab?.id === tab.id
							? 'border-app-accent font-semibold text-app-text'
							: 'border-transparent font-medium text-app-text-3 hover:text-app-text',
					]"
					@click="openTab(tab)"
				>
					{{ tab.label }}
				</button>
			</div>
		</DeviceHeader>

		<div
			v-if="!clientError"
			class="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 pb-10 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-7"
		>
			<DeviceAccessPanel
				v-if="device?.id"
				:client-id="device.id"
			/>
			<div
				:id="`device-panel-${currentTab?.id}`"
				role="tabpanel"
				:aria-labelledby="`device-tab-${currentTab?.id}`"
				class="min-w-0 text-sm"
			>
				<OpSegmented
					v-if="currentTab && currentTab.sections.length > 1"
					:model-value="selectedTab"
					:options="currentTab.sections.map(section => ({ value: section.id, label: section.label }))"
					:label="currentTab.label"
					size="sm"
					class="mb-4"
					@update:model-value="selectTab"
				/>
				<p
					v-if="accessBlocked && USES_DEVICE.includes(selectedTab)"
					class="rounded-xl border border-app-border bg-app-surface px-5 py-8 text-center text-app-text-3"
				>
					{{ t('Ask for access above to use this. You can use the device once a request is approved.') }}
				</p>
				<DeviceOverviewTab
					v-else-if="selectedTab === 'overview'"
					:device="device"
					:metrics="metrics"
					:disks="disks"
					:sections="phoneSections"
					@select-tab="selectTab"
					@edit-tags="openTags"
				/>
				<DeviceMonitoringTab
					v-else-if="selectedTab === 'monitoring'"
					:device="device"
					:metrics="metrics"
					:disk-history="diskHistory"
				/>
				<div
					v-else-if="selectedTab === 'run' && device?.id"
					class="flex flex-col gap-5"
				>
					<RunWorkspace
						:client-id="device.id"
						@run-started="refreshHistorySoon"
						@run-finished="runHistory?.refresh()"
					/>
					<RunHistory
						ref="runHistory"
						:client-id="device.id"
					/>
				</div>
				<DeviceFilesTab
					v-else-if="selectedTab === 'files'"
					:device="device"
				/>
				<DrivesTab
					v-else-if="selectedTab === 'drives' && device?.id"
					:device="device"
					:disks="disks"
				/>
				<StorageTab
					v-else-if="selectedTab === 'storage' && device?.id"
					:device="device"
				/>
				<DeviceTunnelsTab
					v-else-if="selectedTab === 'tunnels' && device?.id"
					:id="device.id"
					ref="tunnelsTab"
					:device-name="device.name || device.id"
					@addtunnel="isNewTunnelOpen = true"
				/>
				<DeviceMetaDataTab
					v-else-if="selectedTab === 'meta-data' && device?.id"
					:client-id="device.id"
					:client-name="device.name || device.id"
					:main-type="mainSessionKind(device) ?? 'ssh'"
				/>
				<DeviceSchedulesTab
					v-else-if="selectedTab === 'schedules' && device?.id"
					:id="device.id"
					:device="device"
				/>
				<DeviceAuditTab
					v-else-if="selectedTab === 'audit' && device?.id"
					:id="device.id"
				/>
				<DeviceSettingsTab
					v-else-if="selectedTab === 'settings' && device?.id"
					:client-id="device.id"
					:connection-state="device.connection_state"
				/>
			</div>
		</div>

		<NewTunnelDialog
			v-if="device?.id"
			v-model="isNewTunnelOpen"
			:device="device"
			:devices="devices"
			:devices-loading="devicesLoading"
			:devices-error="devicesError"
			@created="tunnelsTab?.load()"
			@reload-devices="loadDevices"
		/>
		<DeleteDevicesDialog
			v-if="device"
			v-model="isDeleteOpen"
			:devices="[device]"
			@deleted="navigateTo('/dashboard')"
		/>
		<MoveDeviceDialog
			v-if="device?.id"
			v-model="isMoveOpen"
			:device="{ ...device, id: device.id }"
			@stay="navigateTo('/dashboard')"
		/>
		<TagsLabelDialog
			v-model="isTagsOpen"
			v-model:model-value-client="device"
			:prefill-tags="prefillTags"
		/>
	</new-page-wrapper>
</template>

<script lang="ts" setup>
import { useClipboard } from '@vueuse/core';
import DrivesTab from '~/components/drives/DrivesTab.vue';
import StorageTab from '~/components/storage/StorageTab.vue';
import DeviceAccessPanel from '~/components/accessRequests/DeviceAccessPanel.vue';
import DeleteDevicesDialog from '~/components/device/DeleteDevicesDialog.vue';
import DeviceHeader from '~/components/device/DeviceHeader.vue';
import DeviceOverviewTab from '~/components/device/DeviceOverviewTab.vue';
import DeviceSettingsTab from '~/components/device/DeviceSettingsTab.vue';
import MoveDeviceDialog from '~/components/device/MoveDeviceDialog.vue';
import NewTunnelDialog from '~/components/tunnels/NewTunnelDialog.vue';
import type DeviceTunnelsTab from '~/components/device/DeviceTunnelsTab.vue';
import RunWorkspace from '~/components/run/RunWorkspace.vue';
import RunHistory from '~/components/run/RunHistory.vue';
import TagsLabelDialog from '~/components/device/TagsLabelDialog.vue';
import { useFavoriteDevices } from '~/components/device/deviceHelpers';
import { useClientDetail } from '~/composables/useClientDetail';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import { mainSessionKind } from '~/utils/connectSession';
import { offeredTabs, sectionOf, tabOfSection, type DeviceTab } from '~/utils/deviceTabs';
import AppRich from '~/components/app/AppRich.vue';
import { t, tc } from '~/utils/i18n';

definePageMeta({
	// Re-create the page when switching devices (the detail composable reads the id once).
	key: route => String(route.params.id),
});

// What is used together is one tab; each section keeps its own address (?tab=drives).
const allTabs = computed<DeviceTab[]>(() => [
	{ id: 'overview', label: t('Overview'), sections: [{ id: 'overview', label: t('Overview') }] },
	{ id: 'monitoring', label: t('Monitoring'), sections: [{ id: 'monitoring', label: t('Monitoring') }] },
	{ id: 'run', label: tc('menu', 'Run'), sections: [
		{ id: 'run', label: t('Execute') },
		{ id: 'schedules', label: t('Schedules') },
	] },
	{ id: 'files', label: t('Files'), sections: [
		{ id: 'files', label: t('Upload') },
		{ id: 'drives', label: t('Drives') },
		{ id: 'storage', label: t('Cloud storage') },
	] },
	{ id: 'tunnels', label: t('Tunnels'), sections: [{ id: 'tunnels', label: t('Tunnels') }] },
	{ id: 'settings', label: t('Settings'), sections: [
		{ id: 'settings', label: t('Configuration') },
		{ id: 'meta-data', label: t('Credentials & meta-data') },
	] },
	{ id: 'audit', label: t('Audit'), sections: [{ id: 'audit', label: t('Audit') }] },
]);
const { has, storage, deviceProfiles } = useCapabilities();
const { canMapDrives } = useConnect();
// Sections for features the server doesn't offer are hidden.
const offered = (section: string) => {
	switch (section) {
		case 'monitoring': return has('monitoring');
		case 'files': return has('file_upload');
		case 'schedules': return has('scheduled_jobs');
		case 'drives': return canMapDrives.value;
		case 'storage': return storage.value;
		case 'settings': return deviceProfiles.value;
		default: return true;
	}
};
const tabs = computed(() => offeredTabs(allTabs.value, offered));

const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { copy } = useClipboard();
const { deviceId, clientStore, device, metrics, disks, diskHistory } = useClientDetail();
const { currentClientError: clientError } = storeToRefs(clientStore);
const { toggleFavorite } = useFavoriteDevices();

// A device that needs an approved access request, and none runs: the tabs that use it (or read what the server
// refuses then: metrics, its audit log) point to the request form, and so do the buttons that use it.
const USES_DEVICE = ['monitoring', 'run', 'files', 'drives', 'storage', 'tunnels', 'audit'];
const NEEDS_FORM = ['tunnel', 'drives', 'command', 'tags'];
const accessRequests = useAccessRequests();
const accessBlocked = computed(() => accessRequests.blocked(device.value?.id));
// Approved meanwhile: what wasn't asked for before is loaded now.
watch(accessBlocked, (is, was) => {
	if (was && !is) void clientStore.loadClientById(String(deviceId));
});

/** The section shown, as the address names it. */
const selectedTab = ref(sectionOf(tabs.value, route.query.tab));
const currentTab = computed(() => tabOfSection(tabs.value, selectedTab.value));
/** Phones list the tabs on the overview; each opens its first section. */
const phoneSections = computed(() => tabs.value
	.filter(tab => tab.id !== 'overview')
	.map(tab => ({ id: tab.sections[0]!.id, label: tab.label })));
const isNewTunnelOpen = ref(false);
const tunnelsTab = ref<InstanceType<typeof DeviceTunnelsTab> | null>(null);
/** For a tunnel between this device and another one. */
const { devices, loading: devicesLoading, error: devicesError, load: loadDevices } = useAllDevices();
const isTagsOpen = ref(false);
/** Tags filled into the editor's "add" form, from "Add tag" on a device group. */
const prefillTags = ref<string[]>([]);
function openTags(prefill: string[]) {
	prefillTags.value = prefill;
	isTagsOpen.value = true;
}
const isDeleteOpen = ref(false);
const isMoveOpen = ref(false);
const tablistEl = ref<HTMLElement | null>(null);
const runHistory = ref<InstanceType<typeof RunHistory> | null>(null);
// The new run shows up in the history once the device has started it.
const refreshHistorySoon = () => setTimeout(() => runHistory.value?.refresh(), 3000);

watch([() => route.query.tab, tabs], () => {
	selectedTab.value = sectionOf(tabs.value, route.query.tab);
});

// On phones the row scrolls sideways: bring the open tab into view.
const showCurrentTab = () => tablistEl.value?.querySelector<HTMLElement>(`#device-tab-${currentTab.value?.id}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
onMounted(showCurrentTab);
watch(() => currentTab.value?.id, showCurrentTab, { flush: 'post' });

/** Opens a tab at its first section; the tab that is open stays where it is. */
function openTab(tab: DeviceTab) {
	if (tab.id !== currentTab.value?.id) selectTab(tab.sections[0]!.id);
}

function selectTab(tab: string) {
	selectedTab.value = tab;
	router.replace({ query: { ...route.query, tab: tab === 'overview' ? undefined : tab } });
}

function onTabKeydown(event: KeyboardEvent) {
	const index = tabs.value.findIndex(tab => tab.id === currentTab.value?.id);
	const count = tabs.value.length;
	let next = -1;
	if (event.key === 'ArrowRight') next = (index + 1) % count;
	else if (event.key === 'ArrowLeft') next = (index - 1 + count) % count;
	else if (event.key === 'Home') next = 0;
	else if (event.key === 'End') next = count - 1;
	const tab = tabs.value[next];
	if (!tab) return;
	event.preventDefault();
	openTab(tab);
	nextTick(() => tablistEl.value?.querySelector<HTMLElement>(`#device-tab-${tab.id}`)?.focus());
}

async function onAction(action: string) {
	if (accessBlocked.value && NEEDS_FORM.includes(action)) {
		// DeviceAccessPanel scrolls to the form and focuses it
		await router.replace({ query: route.query, hash: '#access-request' });
		return;
	}
	switch (action) {
		case 'tunnel':
			selectTab('tunnels');
			isNewTunnelOpen.value = true;
			break;
		case 'drives':
			selectTab('drives');
			break;
		case 'command':
			selectTab('run');
			break;
		case 'tags':
			openTags([]);
			break;
		case 'reload':
			await clientStore.loadClientById(String(deviceId));
			snackbar.add({ type: 'success', text: t('Device data reloaded') });
			break;
		case 'favorite':
			toggleFavorite(device.value?.id);
			break;
		case 'copy-id':
			await copy(device.value?.id ?? String(deviceId));
			snackbar.add({ type: 'success', text: t('Client ID copied') });
			break;
		case 'audit':
			selectTab('audit');
			break;
		case 'device-credential':
			navigateTo(`/device-credentials#${device.value?.client_auth_id}`);
			break;
		case 'move':
			isMoveOpen.value = true;
			break;
		case 'delete':
			isDeleteOpen.value = true;
			break;
	}
}
</script>

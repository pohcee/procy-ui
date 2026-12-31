<template>
	<!-- The Drives tab of a device: what can be mapped on a computer, the command for it, and what is mapped now. -->
	<div class="flex flex-col gap-[30px]">
		<p class="flex items-start gap-2.5 text-[13px] text-app-text-3">
			<span class="shrink-0 rounded-full bg-app-teal-bg px-2 py-0.5 text-xs font-semibold text-app-teal">{{ t('Beta') }}</span>
			<span class="pt-px">{{ t('Drives are new. Keep a backup of important files, and tell us if something goes wrong.') }}</span>
		</p>
		<p
			v-if="refusesServer(device)"
			role="status"
			class="rounded-[10px] border border-app-border bg-app-warn-row p-3.5 text-sm text-app-text-2"
		>
			{{ t('{device} doesn\'t accept connections made by the Procy server (its [connections] accept_from_server setting), so its drives can\'t be mapped. The commands below are refused.', { device: name }) }}
		</p>
		<section
			aria-labelledby="drives-device"
			class="flex flex-col gap-3.5"
		>
			<div>
				<h2
					id="drives-device"
					class="text-[17px] font-semibold text-app-text"
				>
					<SectionToggle id="drives-device">
						{{ t('On this device') }}
					</SectionToggle>
				</h2>
				<p class="mt-1 text-[13px] text-app-text-3">
					{{ t('Its own disks and folders.') }}
				</p>
			</div>
			<ul :class="gridClass">
				<SourceCard
					v-for="disk in shownDisks"
					:key="disk.mount"
					:title="disk.title"
					:description="disk.main ? t('System disk') : t('Disk')"
					:active="picked?.key === `disk:${disk.mount}`"
					@map="pick({ key: `disk:${disk.mount}`, source: disk.source })"
				>
					<div>
						<UsageMeter
							teal
							:label="t('{mount} used', { mount: disk.title })"
							:value="disk.usedPercent"
						/>
						<div class="mt-[7px] flex justify-between gap-3 text-xs text-app-text-3">
							<span>{{ t('{used} of {total} used', { used: fileSize(disk.total - disk.free), total: fileSize(disk.total) }) }}</span>
							<span class="font-semibold text-app-text-2">{{ Math.round(disk.usedPercent) }}%</span>
						</div>
					</div>
				</SourceCard>
				<ShareCard
					v-for="share in shares.device"
					:key="share.credential.id"
					:share="share"
					:active="picked?.key === shareKey(share)"
					:can-manage="canManage"
					@map="pick({ key: shareKey(share) })"
					@edit="modal?.openForEdit(share.credential)"
					@delete="deleteDialog?.openFor(share.credential)"
				/>
				<FolderCard
					:windows="windows"
					:active="picked?.key === 'typed'"
					@map="source => pick({ key: 'typed', source })"
				/>
			</ul>
			<button
				v-if="disks.length > DISKS_SHOWN + 1"
				type="button"
				:aria-expanded="allDisks"
				class="flex h-11 w-fit items-center rounded-[10px] px-2.5 text-[13px] font-medium text-app-link hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
				@click="allDisks = !allDisks"
			>
				{{ allDisks ? t('Show fewer disks') : tn('{n} more disk', '{n} more disks', disks.length - DISKS_SHOWN) }}
			</button>
		</section>

		<section
			v-if="credentialsOffered"
			aria-labelledby="drives-network"
			class="flex flex-col gap-3.5"
		>
			<div class="flex flex-wrap items-end justify-between gap-3">
				<div class="min-w-0">
					<h2
						id="drives-network"
						class="text-[17px] font-semibold text-app-text"
					>
						<SectionToggle id="drives-network">
							{{ t('On its network') }}
						</SectionToggle>
					</h2>
					<p class="mt-1 text-[13px] text-app-text-3 [overflow-wrap:anywhere]">
						{{ t('Shared drives that {device} can reach. Nothing is installed on them.', { device: name }) }}
					</p>
				</div>
				<AppButton
					v-if="canManage"
					variant="secondary"
					@click="modal?.openForCreate('smb', true)"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Add shared drive') }}
				</AppButton>
			</div>
			<p
				v-if="sharesState === 'loading'"
				:class="noteClass"
			>
				{{ t('Loading shared drives…') }}
			</p>
			<div
				v-else-if="sharesState === 'error'"
				:class="[noteClass, 'flex flex-wrap items-center gap-3']"
			>
				<p class="min-w-0 flex-1 basis-60 text-app-text-2 [overflow-wrap:anywhere]">
					{{ t('Couldn’t load the shared drives: {error}', { error: sharesError }) }}
				</p>
				<AppButton
					variant="secondary"
					@click="retryShares"
				>
					{{ t('Try again') }}
				</AppButton>
			</div>
			<p
				v-else-if="!shares.network.length"
				:class="noteClass"
			>
				{{ canManage
					? t('None saved yet. Add one, and people can map it without knowing its password.')
					: t('None saved yet. To map one with your own sign-in, enter its address under Another folder.') }}
			</p>
			<ul
				v-else
				:class="gridClass"
			>
				<ShareCard
					v-for="share in shares.network"
					:key="share.credential.id"
					:share="share"
					:active="picked?.key === shareKey(share)"
					:can-manage="canManage"
					@map="pick({ key: shareKey(share) })"
					@edit="modal?.openForEdit(share.credential)"
					@delete="deleteDialog?.openFor(share.credential)"
				/>
			</ul>
		</section>

		<MapCommand
			v-if="chosen"
			ref="command"
			:key="picked?.key"
			v-model:system="system"
			:device="{ id: deviceId, name: device.name }"
			:online="isClientOnline(device)"
			:windows="windows"
			:source="chosen.source"
			:account="chosen.account"
			:always-read-only="chosen.readOnly"
			:used="used"
		/>

		<MappedDrives
			:drives="drives"
			:state="drivesState"
			:error-text="drivesError"
			:disconnect="disconnect"
			@retry="retry"
		/>

		<CredentialModal
			ref="modal"
			:client-id="deviceId"
			:credentials="credentials"
			@saved="loadShares"
		/>
		<DeleteCredentialDialog
			ref="deleteDialog"
			:client-id="deviceId"
			:client-name="name"
			@deleted="loadShares"
		/>
	</div>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { t, tn } from '~/utils/i18n';
import { Plus } from 'lucide-vue-next';
import { isClientOnline } from '~/components/device/deviceHelpers';
import { refusesServer } from '~/utils/publicPorts';
import CredentialModal from '~/components/device/CredentialModal.vue';
import DeleteCredentialDialog from '~/components/device/DeleteCredentialDialog.vue';
import UsageMeter from '~/components/device/UsageMeter.vue';
import FolderCard from '~/components/drives/FolderCard.vue';
import MapCommand from '~/components/drives/MapCommand.vue';
import MappedDrives from '~/components/drives/MappedDrives.vue';
import ShareCard from '~/components/drives/ShareCard.vue';
import SourceCard from '~/components/drives/SourceCard.vue';
import type { Client, Credential, DiskUsage } from '~/types';
import { credentialErrorMessage } from '~/utils/credentials';
import { platformOf } from '~/utils/deviceList';
import { fileSize, savedShares, sourceOfDisk, systemOfBrowser, type ComputerSystem, type DriveSource, type SavedShare } from '~/utils/drives';

const props = defineProps<{ device: Client; disks: DiskUsage[] }>();

const gridClass = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-3.5';
const noteClass = 'rounded-[14px] border border-app-border bg-app-surface px-[18px] py-5 text-[13px] text-app-text-3';

const { $api } = useNuxtApp();
const { credentials: credentialsOffered } = useCapabilities();
const { can } = usePermissions();
const { profile } = storeToRefs(useProfile());
const canManage = computed(() => can('vault'));

// The page is made anew for another device.
const deviceId = props.device.id!;
const name = computed(() => props.device.name || deviceId);
const windows = computed(() => platformOf({ ...props.device, id: deviceId }) === 'windows');

// ---- What can be mapped ----
/** Some devices report a disk for every container. */
const DISKS_SHOWN = 6;
const allDisks = ref(false);
const disks = computed(() => props.disks.flatMap((disk) => {
	const source = sourceOfDisk(disk.mount, windows.value);
	return source ? [{ ...disk, source, title: disk.mount, main: ['/', 'C:', 'C:\\'].includes(disk.mount) }] : [];
}));
const shownDisks = computed(() => (allDisks.value || disks.value.length <= DISKS_SHOWN + 1 ? disks.value : disks.value.slice(0, DISKS_SHOWN)));

const credentials = ref<Credential[]>([]);
const sharesState = ref<'loading' | 'error' | 'ready'>('loading');
const sharesError = ref('');
const shares = computed(() => savedShares(credentials.value));
const shareKey = (share: SavedShare) => `share:${share.credential.id}`;

let asked = 0;
const loadShares = async () => {
	const current = ++asked;
	try {
		const list = await $api.credentials.list(deviceId);
		if (current !== asked) return;
		credentials.value = list;
		sharesState.value = 'ready';
	}
	catch (e) {
		if (current !== asked) return;
		sharesError.value = credentialErrorMessage(e);
		sharesState.value = 'error';
	}
};
const retryShares = () => {
	sharesState.value = 'loading';
	return loadShares();
};
watch(credentialsOffered, offered => offered && loadShares(), { immediate: true });

const modal = ref<InstanceType<typeof CredentialModal> | null>(null);
const deleteDialog = ref<InstanceType<typeof DeleteCredentialDialog> | null>(null);

// ---- The command ----
/** A saved shared drive is found by its key, so that the command follows when it is edited. */
const picked = ref<{ key: string; source?: DriveSource } | null>(null);
const chosen = computed((): { source: DriveSource; account?: string; readOnly: boolean } | null => {
	if (!picked.value) return null;
	if (picked.value.source) return { source: picked.value.source, readOnly: false };
	const share = [...shares.value.device, ...shares.value.network].find(s => shareKey(s) === picked.value?.key);
	return share ? { source: share.source, account: share.account, readOnly: share.credential.settings.read_only === true } : null;
});
const system = ref<ComputerSystem>(systemOfBrowser(navigator.userAgent));
const command = ref<InstanceType<typeof MapCommand> | null>(null);
const pick = async (choice: { key: string; source?: DriveSource }) => {
	picked.value = choice;
	await nextTick();
	command.value?.show();
};

// ---- What is mapped ----
const { drives, state: drivesState, errorText: drivesError, retry, disconnect } = useDeviceDrives(deviceId);
const used = computed(() => drives.value.filter(d => d.user === profile.value?.username).map(d => d.mounted_as).filter(Boolean));
</script>

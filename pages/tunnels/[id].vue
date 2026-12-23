<template>
	<new-page-wrapper>
		<AppPage>
			<template #header>
				<div class="min-w-0">
					<NuxtLink
						:to="TUNNELS_LIST"
						class="mb-2 inline-flex min-h-[32px] items-center gap-1 rounded text-[13px] font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
					>
						<ChevronLeft
							class="h-4 w-4"
							aria-hidden="true"
						/>
						All tunnels
					</NuxtLink>
					<h1 class="flex flex-wrap items-center gap-2.5 text-2xl font-bold tracking-tight text-app-text sm:text-[28px] sm:leading-tight">
						Tunnel between devices <BetaChip />
					</h1>
					<p class="mt-1.5 max-w-2xl text-sm text-app-text-3">
						Lets a machine on one network reach one service on another, through two of your devices. The machine needs no new software.
					</p>
				</div>
			</template>
			<template
				v-if="!missing && !forbidden"
				#actions
			>
				<AppButton
					variant="secondary"
					:disabled="loading"
					aria-label="Reload"
					@click="reload"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">Reload</span>
				</AppButton>
			</template>

			<AppCard
				v-if="missing"
				flush
			>
				<OpEmpty
					:icon="ArrowLeftRight"
					title="This server has no tunnels between devices"
					:description="`They are on by default from version ${DOORS_ON_SERVER} of the server. Whoever runs the server can update it, or remove enabled = false under [doors] in rportd.conf.`"
				/>
			</AppCard>
			<AppCard
				v-else-if="forbidden"
				flush
			>
				<OpEmpty
					:icon="Lock"
					title="You can’t see this tunnel"
					description="Tunnels need the tunnels permission. Ask an administrator to add you to a user group that has it."
				/>
			</AppCard>

			<template v-else>
				<div
					v-if="error"
					role="alert"
					class="rounded-xl bg-app-danger-bg p-4 text-sm text-app-danger"
				>
					{{ error }}
					<button
						type="button"
						class="font-semibold underline"
						@click="reload"
					>
						Try again
					</button>
				</div>
				<AppCard
					v-if="gone"
					flush
				>
					<OpEmpty
						:icon="ArrowLeftRight"
						title="Tunnel not found"
						description="It may have been deleted, or you can’t access one of its two devices."
					>
						<AppButton
							variant="secondary"
							:to="TUNNELS_LIST"
						>
							All tunnels
						</AppButton>
					</OpEmpty>
				</AppCard>
				<DoorView
					v-else-if="door"
					:door="door"
					:can-change="isAdmin"
					:busy="busy"
					:edited="edited"
					:entry="deviceOf(door.entryId)"
					:exit="deviceOf(door.exitId)"
					:devices="devices"
					@toggle="toggle"
					@edit="openForm"
					@delete="deleteOpen = true"
				/>
				<AppCard
					v-else-if="!error"
					flush
				>
					<OpEmpty
						loading
						title="Loading the tunnel…"
					/>
				</AppCard>
			</template>
		</AppPage>

		<DoorForm
			v-model="formOpen"
			:door="formDoor"
			entry-id=""
			:devices="devices"
			:devices-loading="devicesLoading"
			:devices-error="devicesError"
			@saved="saved"
			@reload-devices="loadDevices"
		/>
		<Modal
			v-model="turnOffOpen"
			title="Turn off this tunnel?"
			ok-text="Turn off"
			cancel-text="Cancel"
			show-cancel
			:ok-disabled="busy"
			@ok="setEnabled(false)"
		>
			<p class="text-sm text-app-text-2">
				<span class="font-semibold text-app-text [overflow-wrap:anywhere]">{{ door?.name }}</span> has open connections. They end now, and nobody can connect until the tunnel is turned on again.
			</p>
		</Modal>
		<Modal
			v-model="deleteOpen"
			title="Delete this tunnel?"
			ok-text="Delete tunnel"
			cancel-text="Cancel"
			show-cancel
			:ok-disabled="busy"
			@ok="remove"
		>
			<div class="flex flex-col gap-3 text-sm text-app-text-2">
				<p>
					<span class="font-semibold text-app-text [overflow-wrap:anywhere]">{{ door?.name }}</span> stops working and its open connections end. This can’t be undone.
				</p>
				<p>
					The lines in the config of {{ door ? listNames(door.devices.map(x => x.name)) : '' }} stay. They do nothing without the tunnel, but remove them there too.
				</p>
			</div>
		</Modal>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { ArrowLeftRight, ChevronLeft, Lock, RefreshCw } from 'lucide-vue-next';
import BetaChip from '~/components/doors/BetaChip.vue';
import DoorForm from '~/components/doors/DoorForm.vue';
import DoorView from '~/components/doors/DoorView.vue';
import Modal from '~/components/Modal.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import { httpStatusOf } from '~/utils/apiStatus';
import { doorErrorOf, DOORS_ON_SERVER, inputOfDoor, listNames, needsConfigChange, type Door } from '~/utils/doors';
import { BETWEEN_LIST, TUNNELS_LIST } from '~/utils/tunnelList';

definePageMeta({
	// One tunnel per page: nothing of the last one stays.
	key: route => `tunnel-${String(route.params.id)}`,
});
useHead({ title: 'Tunnel between devices' });

/** While a tunnel isn't working, its status is asked for often: somebody may be setting it up. */
const SETUP_MS = 5_000;
const REFRESH_MS = 30_000;

const { $api } = useNuxtApp();
const id = String(useRoute().params.id);
const snackbar = useSnackbar();
const { isAdmin } = useIsAdmin();

// ---- loading ----

const door = ref<Door | null>(null);
const gone = ref(false);
const missing = ref(false);
const forbidden = ref(false);
const error = ref('');
const loading = ref(false);
const busy = ref(false);
let seq = 0;
let loadedAt = 0;

/** A 404: this tunnel is gone, unless the server has no tunnels between devices at all. */
const load = async () => {
	const mine = ++seq;
	loading.value = true;
	try {
		const answer = await $api.doors.get(id);
		if (mine !== seq) return;
		door.value = answer;
		error.value = '';
		gone.value = missing.value = forbidden.value = false;
	}
	catch (e) {
		if (mine !== seq) return;
		const status = httpStatusOf(e);
		if (status === 403) forbidden.value = true;
		else if (status === 404) {
			const there = await $api.doors.available().catch(() => true);
			if (mine !== seq) return;
			missing.value = !there;
			gone.value = true;
			door.value = null;
			error.value = '';
		}
		else error.value = `Couldn’t load the tunnel: ${apiErrorMessage(e).replace(/[.\s]+$/, '')}.`;
	}
	finally {
		if (mine === seq) {
			loading.value = false;
			loadedAt = Date.now();
		}
	}
};

/** For the form, and which system and client version the two devices have. */
const { devices, loading: devicesLoading, error: devicesError, load: loadDevices } = useAllDevices();
const deviceOf = (deviceId: string) => devices.value.find(d => d.id === deviceId);
const reload = () => {
	void load();
	void loadDevices();
};
reload();

const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (visibility.value !== 'visible' || loading.value || busy.value || missing.value || forbidden.value || gone.value) return;
	const waiting = door.value && !['listening', 'disabled'].includes(door.value.status);
	if (Date.now() - loadedAt >= (waiting ? SETUP_MS : REFRESH_MS) - 500) void load();
}, SETUP_MS);

// ---- changes ----

const formOpen = ref(false);
const edited = ref(false);
/** As it was when the form opened. */
const formDoor = ref<Door | null>(null);
const openForm = () => {
	formDoor.value = door.value;
	formOpen.value = true;
	void loadDevices();
};

/** The answer of a change is newer than any load that is still on its way. */
const take = (d: Door) => {
	seq++;
	loading.value = false;
	loadedAt = Date.now();
	door.value = d;
};

const saved = (d: Door) => {
	take(d);
	if (formDoor.value && needsConfigChange(formDoor.value, d)) edited.value = true;
	snackbar.add({ type: 'success', text: 'Tunnel saved' });
};

const turnOffOpen = ref(false);
const deleteOpen = ref(false);

const failed = (e: unknown, what: string) => {
	snackbar.add({ type: 'error', text: `${what} ${doorErrorOf(e).text}` });
	if (httpStatusOf(e) === 404) void load();
};

const toggle = () => {
	if (door.value?.enabled && door.value.openConnections) turnOffOpen.value = true;
	else if (door.value) void setEnabled(!door.value.enabled);
};
const { doorMembers } = useCapabilities();
const setEnabled = async (enabled: boolean) => {
	if (busy.value) return;
	busy.value = true;
	try {
		// The whole tunnel is sent, so as it is now: somebody else may have changed it.
		// with all its devices where the server has several (door_members): none is lost
		take(await $api.doors.update(id, inputOfDoor(await $api.doors.get(id), enabled, doorMembers.value)));
		snackbar.add({ type: 'success', text: enabled ? 'Tunnel turned on' : 'Tunnel turned off' });
	}
	catch (e) {
		failed(e, `Couldn’t turn the tunnel ${enabled ? 'on' : 'off'}.`);
	}
	finally {
		busy.value = false;
		turnOffOpen.value = false;
	}
};

const remove = async () => {
	if (busy.value) return;
	busy.value = true;
	try {
		await $api.doors.delete(id);
	}
	catch (e) {
		// Already deleted by somebody else is fine too.
		if (httpStatusOf(e) !== 404) {
			failed(e, 'Couldn’t delete the tunnel.');
			return;
		}
	}
	finally {
		busy.value = false;
		deleteOpen.value = false;
	}
	snackbar.add({ type: 'success', text: 'Tunnel deleted' });
	await navigateTo(BETWEEN_LIST);
};
</script>

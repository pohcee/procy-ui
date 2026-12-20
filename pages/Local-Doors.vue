<template>
	<new-page-wrapper>
		<AppPage>
			<template #header>
				<div class="min-w-0">
					<NuxtLink
						v-if="doorId"
						to="/local-doors"
						class="mb-2 inline-flex min-h-[32px] items-center gap-1 rounded text-[13px] font-medium text-app-link hover:underline"
					>
						<ChevronLeft
							class="h-4 w-4"
							aria-hidden="true"
						/>
						All doors
					</NuxtLink>
					<h1 class="flex flex-wrap items-center gap-2.5 text-2xl font-bold tracking-tight text-app-text sm:text-[28px] sm:leading-tight">
						Local doors <BetaChip />
					</h1>
					<p class="mt-1.5 max-w-2xl text-sm text-app-text-3">
						Let a machine on one network reach one service on another, through two of your devices. The machine needs no new software.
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
				<AppButton
					v-if="isAdmin && !doorId"
					@click="openForm(null)"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					New door
				</AppButton>
			</template>

			<AppCard
				v-if="missing"
				flush
			>
				<OpEmpty
					:icon="DoorOpen"
					title="Local doors aren’t available on this server"
					description="They are turned off, or the server is older. Whoever runs the server can update it and turn them on with enabled = true under [doors] in rportd.conf."
				/>
			</AppCard>
			<AppCard
				v-else-if="forbidden"
				flush
			>
				<OpEmpty
					:icon="Lock"
					title="You can’t see local doors"
					description="They need the tunnels permission. Ask an administrator to add you to a user group that has it."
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

				<!-- One door -->
				<template v-if="doorId">
					<AppCard
						v-if="gone"
						flush
					>
						<OpEmpty
							:icon="DoorOpen"
							title="Door not found"
							description="It may have been deleted, or you can’t access one of its two devices."
						>
							<AppButton
								variant="secondary"
								to="/local-doors"
							>
								All doors
							</AppButton>
						</OpEmpty>
					</AppCard>
					<DoorView
						v-else-if="door"
						:key="door.id"
						:door="door"
						:can-change="isAdmin"
						:busy="busy"
						:edited="editedId === door.id"
						:entry-os="osOf(door.entryId)"
						:exit-os="osOf(door.exitId)"
						@toggle="toggle"
						@edit="openForm(door)"
						@delete="deleteOpen = true"
					/>
					<AppCard
						v-else-if="!error"
						flush
					>
						<OpEmpty
							loading
							title="Loading the door…"
						/>
					</AppCard>
				</template>

				<!-- All doors -->
				<AppCard
					v-else-if="doors || !error"
					flush
				>
					<OpEmpty
						v-if="!doors"
						loading
						title="Loading doors…"
					/>
					<OpEmpty
						v-else-if="!doors.length"
						:icon="DoorOpen"
						title="No doors yet"
						:description="isAdmin ? EMPTY_ADMIN : EMPTY_OTHERS"
					>
						<AppButton
							v-if="isAdmin"
							@click="openForm(null)"
						>
							<Plus
								class="h-4 w-4"
								aria-hidden="true"
							/>
							New door
						</AppButton>
						<AppButton
							variant="secondary"
							@click="openDocs"
						>
							Read the guide
						</AppButton>
					</OpEmpty>
					<DoorsTable
						v-else
						:doors="doors"
					/>
				</AppCard>
				<p
					v-if="!doorId && doors?.length && profileReady && !isAdmin"
					class="text-[13px] text-app-text-3"
				>
					You see the doors whose two devices you can access. Only administrators can change them.
				</p>
			</template>
		</AppPage>

		<DoorForm
			v-model="formOpen"
			:door="formDoor"
			:entry-id="formEntryId"
			:devices="devices"
			:devices-loading="devicesLoading"
			:devices-error="devicesError"
			@saved="saved"
			@reload-devices="loadDevices"
		/>
		<Modal
			v-model="turnOffOpen"
			title="Turn off this door?"
			ok-text="Turn off"
			cancel-text="Cancel"
			show-cancel
			:ok-disabled="busy"
			@ok="setEnabled(false)"
		>
			<p class="text-sm text-app-text-2">
				<span class="font-semibold text-app-text [overflow-wrap:anywhere]">{{ door?.name }}</span> has open connections. They end now, and nobody can connect until the door is turned on again.
			</p>
		</Modal>
		<Modal
			v-model="deleteOpen"
			title="Delete this door?"
			ok-text="Delete door"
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
					The lines in the config of {{ door?.entryName }} and {{ door?.exitName }} stay. They do nothing without the door, but remove them there too.
				</p>
			</div>
		</Modal>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import { ChevronLeft, DoorOpen, Lock, Plus, RefreshCw } from 'lucide-vue-next';
import BetaChip from '~/components/doors/BetaChip.vue';
import DoorForm from '~/components/doors/DoorForm.vue';
import DoorView from '~/components/doors/DoorView.vue';
import DoorsTable from '~/components/doors/DoorsTable.vue';
import Modal from '~/components/Modal.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import type { Client } from '~/types';
import { httpStatusOf } from '~/utils/apiStatus';
import { doorErrorOf, DOORS_DOCS_URL, inputOfDoor, needsConfigChange, osKind, type Door } from '~/utils/doors';

useHead({ title: 'Local doors' });

const EMPTY_ADMIN = 'A door is an address on one device that leads to one service near another device. Use it when a machine can’t run Procy itself, such as a scanner that sends to a server at another site. You need two connected devices: one near the machine and one near the service.';
const EMPTY_OTHERS = 'A door is an address on one device that leads to one service near another device. An administrator can create one. You see a door only if you can access both of its devices.';

/** While a door isn't working, its status is asked for often: somebody may be setting it up. */
const SETUP_MS = 5_000;
const REFRESH_MS = 30_000;

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { isAdmin, profileReady } = useIsAdmin();
const { available } = useDoors();

const one = (v: unknown) => String((Array.isArray(v) ? v[0] : v) ?? '');
const doorId = computed(() => one(route.query.door));

// ---- loading ----

const doors = ref<Door[] | null>(null);
const door = ref<Door | null>(null);
const gone = ref(false);
const missing = ref(false);
const forbidden = ref(false);
const error = ref('');
const loading = ref(false);
const busy = ref(false);
let seq = 0;
let loadedAt = 0;

/** A 404 of the list: the server has no doors. Of one door: that door is gone, unless the list is gone too. */
const load = async () => {
	const mine = ++seq;
	const id = doorId.value;
	loading.value = true;
	try {
		const answer = id ? await $api.doors.get(id) : await $api.doors.list();
		if (mine !== seq) return;
		if (Array.isArray(answer)) doors.value = answer;
		else door.value = answer;
		error.value = '';
		gone.value = missing.value = forbidden.value = false;
	}
	catch (e) {
		if (mine !== seq) return;
		const status = httpStatusOf(e);
		if (status === 403) forbidden.value = true;
		else if (status === 404 && id) {
			gone.value = true;
			door.value = null;
			const there = await $api.doors.available().catch(() => true);
			if (mine === seq) missing.value = !there;
		}
		else if (status === 404) missing.value = true;
		else error.value = `Couldn’t load ${id ? 'the door' : 'the doors'}: ${apiErrorMessage(e).replace(/\.$/, '')}.`;
	}
	finally {
		if (mine === seq) {
			loading.value = false;
			loadedAt = Date.now();
		}
	}
};
const reload = () => {
	void load();
	if (!devices.value.length) void loadDevices();
};

watch(doorId, (id) => {
	if (door.value?.id !== id) door.value = null;
	gone.value = false;
	error.value = '';
	void load();
}, { immediate: true });

const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (visibility.value !== 'visible' || loading.value || busy.value || missing.value || forbidden.value || gone.value) return;
	const waiting = doorId.value && door.value && !['listening', 'disabled'].includes(door.value.status);
	if (Date.now() - loadedAt >= (waiting ? SETUP_MS : REFRESH_MS) - 500) void load();
}, SETUP_MS);

// ---- devices: for the form, and which system a door's devices run ----

const devices = ref<Client[]>([]);
const devicesLoading = ref(false);
const devicesError = ref('');
const loadDevices = async () => {
	if (devicesLoading.value) return;
	devicesLoading.value = true;
	devicesError.value = '';
	try {
		devices.value = await $api.clients.listAll();
	}
	catch (e) {
		devicesError.value = `Couldn’t load the devices: ${apiErrorMessage(e).replace(/\.$/, '')}.`;
	}
	finally {
		devicesLoading.value = false;
	}
};
watch(doorId, (id) => {
	if (id && !devices.value.length) void loadDevices();
}, { immediate: true });
const osOf = (id: string) => osKind(devices.value.find(d => d.id === id));

// ---- changes ----

const formOpen = ref(false);
const formDoor = ref<Door | null>(null);
const editedId = ref('');
const formEntryId = ref('');
const openForm = (d: Door | null, entryId = '') => {
	formDoor.value = d;
	formEntryId.value = entryId;
	formOpen.value = true;
	void loadDevices();
};
const openDocs = () => window.open(DOORS_DOCS_URL, '_blank', 'noopener');

// ?new from a device's page opens the form.
watch([() => route.query.new, isAdmin, missing], ([wanted, admin]) => {
	if (wanted === undefined || !admin || missing.value || forbidden.value) return;
	openForm(null, one(wanted));
	void router.replace({ query: { ...route.query, new: undefined } });
}, { immediate: true });

/** The answer of a change is newer than any load that is still on its way. */
const take = (d: Door) => {
	seq++;
	loading.value = false;
	loadedAt = Date.now();
	door.value = d;
	doors.value = null;
	available.value = true;
};

const saved = async (d: Door) => {
	const before = formDoor.value;
	take(d);
	if (before && needsConfigChange(before, d)) editedId.value = d.id;
	snackbar.add({ type: 'success', text: before ? 'Door saved' : 'Door created. Now set up both devices.' });
	if (!before) await router.push({ query: { door: d.id } });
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
const setEnabled = async (enabled: boolean) => {
	const id = door.value?.id;
	if (!id || busy.value) return;
	busy.value = true;
	try {
		// The whole door is sent, so as it is now: somebody else may have changed it.
		const now = await $api.doors.get(id);
		const after = await $api.doors.update(id, inputOfDoor(now, enabled));
		if (doorId.value === id) take(after);
		snackbar.add({ type: 'success', text: enabled ? 'Door turned on' : 'Door turned off' });
	}
	catch (e) {
		failed(e, `Couldn’t turn the door ${enabled ? 'on' : 'off'}.`);
	}
	finally {
		busy.value = false;
		turnOffOpen.value = false;
	}
};

const remove = async () => {
	const id = door.value?.id;
	if (!id || busy.value) return;
	busy.value = true;
	try {
		await $api.doors.delete(id);
	}
	catch (e) {
		// Already deleted by somebody else is fine too.
		if (httpStatusOf(e) !== 404) {
			failed(e, 'Couldn’t delete the door.');
			return;
		}
	}
	finally {
		busy.value = false;
		deleteOpen.value = false;
	}
	snackbar.add({ type: 'success', text: 'Door deleted' });
	doors.value = null;
	if (doorId.value === id) await router.push('/local-doors');
};
</script>

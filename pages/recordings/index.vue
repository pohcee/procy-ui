<!--
	Recordings of terminal sessions and remote desktops in the browser (GET /recordings, permission `recordings`):
	filters, the list, and deletion for administrators. Desktops only on servers that record them (`desktop` in GET
	/recordings/settings); others list terminals only, as before.
-->
<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Recordings')"
			:description="desktops ? t('Terminals and remote desktops opened on the website, as they appeared on screen.') : t('Terminal sessions in the browser, as they appeared on screen.')"
		>
			<template
				v-if="sessionRecording && !forbidden"
				#actions
			>
				<AppButton
					variant="secondary"
					:disabled="loading"
					:aria-label="t('Reload recordings')"
					@click="load"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">{{ t('Reload') }}</span>
				</AppButton>
			</template>

			<AppCard
				v-if="!sessionRecording"
				flush
			>
				<OpEmpty
					:icon="CirclePlay"
					:title="t('This server doesn’t record terminals')"
					:description="t('Recordings are available on Procy servers from the release that added them.')"
				/>
			</AppCard>

			<AppCard
				v-else-if="forbidden"
				flush
			>
				<OpEmpty
					:icon="Lock"
					:title="t('You can’t see recordings')"
					:description="t('Recordings need the “View recordings” permission. Ask an administrator to add you to a user group that grants it.')"
				/>
			</AppCard>

			<template v-else>
				<div class="flex flex-col gap-1 text-[13px] text-app-text-3">
					<p v-if="desktops">
						{{ t('Only terminals and remote desktops opened on the website are recorded, each when the organization turns it on (Settings, Organization).') }}
						{{ recordedScreen() }} {{ desktopRecordedText(settings?.desktop?.picturesPerSecond) }}
					</p>
					<p v-else>
						{{ t('Only terminal sessions in the browser are recorded, when the organization turns it on (Settings, Organization).') }}
						{{ recordedScreen() }}
					</p>
					<p>{{ notRecorded(settings) }}</p>
					<p
						v-if="desktopsOffText"
						class="font-medium text-app-text-2"
					>
						{{ desktopsOffText }}
					</p>
					<p v-if="filters.accessRequestId">
						<AppRich :text="t('Sessions of the {request} for a recorded terminal.')">
							<template #request>
								<NuxtLink
									:to="requestPath(filters.accessRequestId)"
									class="text-app-link hover:underline"
								>{{ t('approved access request') }}</NuxtLink>
							</template>
						</AppRich>
					</p>
				</div>

				<!-- Filters -->
				<form
					:class="['grid grid-cols-1 gap-3 rounded-xl border border-app-border bg-app-surface p-4 sm:grid-cols-2', desktops ? 'lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]' : 'lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]']"
					:aria-label="t('Filter recordings')"
					@submit.prevent="apply"
				>
					<CustomThemedSelect
						v-if="desktops"
						id="rec-kind"
						v-model="draft.kind"
						:label="t('Kind')"
						:options="kindOptions"
					/>
					<OpField
						:label="t('Device')"
						for-id="rec-device"
					>
						<OpCombobox
							id="rec-device"
							v-model="draft.clientId"
							:label="t('Device')"
							:options="deviceOptions"
							:placeholder="t('Any device')"
							:strict="allDevices"
						/>
					</OpField>
					<OpField
						:label="t('User')"
						for-id="rec-user"
					>
						<OpCombobox
							id="rec-user"
							v-model="draft.username"
							:label="t('User')"
							:options="userOptions"
							:placeholder="t('Any user')"
							:strict="!!values && !values.truncated"
						/>
					</OpField>
					<OpField
						:label="tc('date', 'From')"
						for-id="rec-since"
					>
						<OpInput
							id="rec-since"
							v-model="draft.since"
							type="date"
						/>
					</OpField>
					<OpField
						:label="tc('date', 'To')"
						for-id="rec-until"
					>
						<OpInput
							id="rec-until"
							v-model="draft.until"
							type="date"
						/>
					</OpField>
					<div class="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
						<AppButton
							variant="secondary"
							class="flex-1 lg:flex-none"
							@click="clear"
						>
							{{ t('Clear') }}
						</AppButton>
						<AppButton
							type="submit"
							class="flex-1 lg:flex-none"
						>
							{{ t('Apply') }}
						</AppButton>
					</div>
				</form>

				<!-- The list -->
				<section
					:aria-label="t('Recordings')"
					class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
				>
					<div class="flex flex-wrap items-center justify-between gap-3 border-b border-app-border px-4 py-3.5">
						<h2 class="text-[15px] font-semibold text-app-text">
							<SectionToggle id="recordings">
								{{ t('Recordings') }} <span
									v-if="page"
									class="font-medium text-app-text-3"
								>· {{ formatCount(page.count) }}</span>
							</SectionToggle>
						</h2>
					</div>
					<div
						v-if="listError"
						role="alert"
						class="m-4 rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
					>
						{{ listError }}
					</div>
					<OpEmpty
						v-if="!page && !listError"
						loading
						:title="t('Loading recordings…')"
					/>
					<OpEmpty
						v-else-if="page && !page.rows.length"
						:icon="CirclePlay"
						:title="hasRecordingFilters(filters) ? t('No matching recordings') : t('No recordings yet')"
						:description="hasRecordingFilters(filters) ? t('Try different filters, or clear them.') : desktops ? t('When the organization records terminals or remote desktops, they show here.') : t('When the organization records terminals, their sessions show here.')"
					>
						<AppButton
							v-if="hasRecordingFilters(filters)"
							variant="secondary"
							@click="clear"
						>
							{{ t('Clear filters') }}
						</AppButton>
					</OpEmpty>
					<template v-else-if="page">
						<div
							v-list-scroll="filters.page"
							class="relative overflow-x-auto"
						>
							<table :class="['w-full border-collapse text-left', loading ? 'opacity-60' : '']">
								<caption class="sr-only">
									{{ desktops ? t('Recordings of terminals and remote desktops, newest first') : t('Terminal recordings, newest first') }}
								</caption>
								<thead>
									<tr class="bg-app-surface-2">
										<th
											v-for="h in columns"
											:key="h"
											scope="col"
											class="whitespace-nowrap border-b border-app-border px-3 py-2 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4"
										>
											{{ h }}
										</th>
									</tr>
								</thead>
								<tbody>
									<tr
										v-for="r in page.rows"
										:key="r.id"
										class="hover:bg-app-hover [&:last-child>td]:border-b-0"
									>
										<td class="border-b border-app-border-subtle py-2.5 pl-4 pr-3 text-[13px]">
											<NuxtLink
												:to="`/recordings/${encodeURIComponent(r.id)}`"
												class="font-mono text-app-text hover:text-app-link hover:underline"
											>{{ r.clientName || r.clientId }}</NuxtLink>
										</td>
										<td
											v-if="desktops"
											class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px] text-app-text-2"
										>
											<span class="inline-flex items-center gap-1.5">
												<component
													:is="isDesktopRecording(r) ? Monitor : SquareTerminal"
													class="h-4 w-4 flex-none text-app-text-3"
													aria-hidden="true"
												/>
												{{ recordingKindLabel(r) }}
											</span>
										</td>
										<td class="border-b border-app-border-subtle px-3 py-2.5 text-[13px] text-app-text-2">
											<span class="font-mono">{{ recordingWho(r) }}</span>
										</td>
										<td
											class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px] text-app-text-2"
											data-second
											:title="r.startedAt ?? undefined"
										>
											{{ r.startedAt ? formatStarted(r.startedAt) : '' }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px] tabular-nums text-app-text-2">
											{{ formatRecordingDuration(r.durationMs) }}
										</td>
										<td
											class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px] tabular-nums text-app-text-2"
											:title="recordingSize(r, formatBytes).title"
										>
											{{ recordingSize(r, formatBytes).text }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px]">
											<span
												:class="['inline-flex items-center gap-1.5', r.state === 'complete' ? 'text-app-text-2' : r.state === 'recording' ? 'text-app-danger' : 'text-app-warn']"
												:title="r.state ? recordingEndLine({ state: r.state, endReason: r.endReason }) : undefined"
											>
												<span
													v-if="r.state === 'recording'"
													class="h-2 w-2 rounded-full bg-app-danger"
													aria-hidden="true"
												/>
												{{ r.state ? RECORDING_STATE_TEXT[r.state].label : t('Unknown') }}
											</span>
											<span
												v-if="r.missingParts"
												class="mt-0.5 flex items-center gap-1 text-xs text-app-warn"
												:title="missingPartsText(r)"
											>
												<CircleAlert
													class="h-3.5 w-3.5 flex-none"
													aria-hidden="true"
												/>
												{{ tn('{n} part missing', '{n} parts missing', r.missingParts) }}
											</span>
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle py-2.5 pl-3 pr-4 text-right text-[13px]">
											<div class="flex items-center justify-end gap-1">
												<AppButton
													variant="ghost"
													:to="`/recordings/${encodeURIComponent(r.id)}`"
												>
													{{ t('Play') }}
												</AppButton>
												<AppButton
													v-if="isAdmin"
													variant="danger"
													:disabled="r.state === 'recording'"
													:title="r.state === 'recording' ? t('It can be deleted once the session ends.') : undefined"
													:aria-label="t('Delete the recording of {name}', { name: r.clientName || r.clientId })"
													@click="deleting = r"
												>
													<Trash2
														class="h-4 w-4"
														aria-hidden="true"
													/>
												</AppButton>
											</div>
										</td>
									</tr>
								</tbody>
							</table>
						</div>
						<OpPagination
							:page="filters.page"
							:per-page="PER_PAGE"
							:count="page.count"
							:shown="page.rows.length"
							@previous="go({ ...filters, page: Math.max(0, filters.page - 1) })"
							@next="go({ ...filters, page: filters.page + 1 })"
						/>
					</template>
				</section>
			</template>
		</AppPage>

		<Modal
			:model-value="!!deleting"
			:title="t('Delete this recording?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			:ok-disabled="removing"
			@update:model-value="(open: boolean) => { if (!open) deleting = null }"
			@ok="remove"
		>
			<p
				v-if="deleting"
				class="text-sm text-app-text-2"
			>
				<AppRich
					:text="isDesktopRecording(deleting)
						? t('The recording of the remote desktop of {name} by {who}, started {started}, is deleted for good. The deletion is written to the audit log.')
						: t('The recording of {name} by {who}, started {started}, is deleted for good. The deletion is written to the audit log.')"
					:params="{ who: recordingWho(deleting), started: deleting.startedAt ? formatStarted(deleting.startedAt) : '' }"
				>
					<template #name>
						<span class="font-mono text-app-text">{{ deleting.clientName || deleting.clientId }}</span>
					</template>
				</AppRich>
			</p>
		</Modal>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { CircleAlert, CirclePlay, Lock, Monitor, RefreshCw, SquareTerminal, Trash2 } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import Modal from '~/components/Modal.vue';
import OpCombobox from '~/components/operate/OpCombobox.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OpPagination from '~/components/operate/OpPagination.vue';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import type { RecordingValues } from '~/utils/filterValues';
import { t, tc, tn } from '~/utils/i18n';
import { deviceSuggestions, toSuggestions } from '~/utils/suggest';
import {
	desktopRecordedText, desktopsNotRecordedWarning, emptyRecordingFilters, formatRecordingDuration, formatWhen, hasRecordingFilters, isDesktopRecording,
	missingPartsText, notRecorded, parseRecordingQuery, recordedScreen, RECORDING_KIND_FILTER_TEXT, RECORDING_KIND_FILTERS, recordingKindLabel,
	recordingEndLine, recordingQuery, recordingSize, recordingWho, RECORDING_STATE_TEXT, type Recording, type RecordingFilters, type RecordingKindFilter,
	type RecordingPage, type RecordingSettings,
} from '~/utils/recordings';
import { requestPath } from '~/utils/accessRequests';
import { formatBytes, formatCount } from '~/utils/usage';

useHead({ title: () => t('Recordings') });

const PER_PAGE = 50;
/** Select values can't be empty: "any" stands for no filter. */
const ANY = 'any';

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { sessionRecording, filterValues } = useCapabilities();
const { isAdmin } = useIsAdmin();

const filters = computed(() => parseRecordingQuery(route.query));
const go = (f: RecordingFilters) => router.push({ query: recordingQuery(f) });

interface Draft { clientId: string; username: string; since: string; until: string; kind: string }
const toDraft = (f: RecordingFilters): Draft => ({ clientId: f.clientId, username: f.username, since: f.since, until: f.until, kind: f.kind || ANY });
const draft = reactive<Draft>(toDraft(filters.value));
watch(filters, f => Object.assign(draft, toDraft(f)));

const apply = () => go({
	clientId: draft.clientId,
	username: draft.username.trim(),
	since: draft.since,
	until: draft.until,
	page: 0,
	accessRequestId: filters.value.accessRequestId,
	kind: draft.kind === ANY ? '' : draft.kind as RecordingKindFilter,
});
const clear = () => go(emptyRecordingFilters());

const formatStarted = (iso: string) => formatWhen(iso);

// ---- people and devices to choose from ----

const devices = ref<{ id: string; name: string }[]>([]);
watch(sessionRecording, async (on) => {
	if (!on) return;
	try {
		const res = await $api.clients.listForTargeting(500);
		devices.value = (res?.data ?? []).map(c => ({ id: c.id, name: c.name || c.id }));
	}
	catch {
		// The list still filters by the device in the URL.
	}
}, { immediate: true });
/** The people and devices that have recordings; null from an older server, or until it is there. */
const values = ref<RecordingValues | null>(null);
watch(() => sessionRecording.value && filterValues.value, async (on) => {
	if (!on) return;
	try {
		values.value = await $api.recordings.values();
	}
	catch {
		// The devices of the organization and the people on the page are there to choose from.
	}
}, { immediate: true });
/** Every device there is to choose is in the list: a typed text is one of them. */
const allDevices = computed(() => (values.value ? !values.value.truncated : devices.value.length > 0 && devices.value.length < 500));
const deviceOptions = computed(() => {
	const rows = (page.value?.rows ?? []).map(r => ({ id: r.clientId, name: r.clientName }));
	const names = new Map([...rows, ...devices.value].map(d => [d.id, d.name]));
	const list = values.value ? values.value.devices.map(d => ({ id: d.id, name: names.get(d.id) || d.name })) : [...devices.value];
	const current = filters.value.clientId;
	return deviceSuggestions(current ? [...list, { id: current, name: names.get(current) }] : list);
});
const userOptions = computed(() => toSuggestions(values.value?.usernames ?? (page.value?.rows ?? []).map(r => r.username)));

// ---- whether the server records remote desktops (`desktop` in the settings) ----

const settings = ref<RecordingSettings | null>(null);
const desktops = computed(() => !!settings.value?.desktop);
const desktopsOffText = computed(() => desktopsNotRecordedWarning(settings.value));
const kindOptions = computed(() => RECORDING_KIND_FILTERS.map(k => ({ value: k || ANY, label: RECORDING_KIND_FILTER_TEXT[k] })));
const columns = computed(() => (desktops.value
	? [t('Device'), t('Kind'), t('User'), t('Started'), tc('recording', 'Duration'), t('Size'), t('State'), '']
	: [t('Device'), t('User'), t('Started'), tc('recording', 'Duration'), t('Size'), t('State'), '']));
let settingsLoaded: Promise<void> | null = null;
const loadSettings = () => settingsLoaded ??= (async () => {
	try {
		settings.value = await $api.recordings.settings();
	}
	catch {
		// Without it the list shows terminals, as from an older server.
	}
})();

// ---- loading ----

const page = ref<RecordingPage | null>(null);
const listError = ref('');
const loading = ref(false);
const forbidden = ref(false);

let seq = 0;
const load = async () => {
	const mine = ++seq;
	loading.value = true;
	listError.value = '';
	try {
		await loadSettings();
		const res = await $api.recordings.list(filters.value, PER_PAGE, desktops.value);
		if (mine === seq) page.value = res;
	}
	catch (e) {
		if (mine !== seq) return;
		page.value = null;
		if (httpStatusOf(e) === 403) forbidden.value = true;
		listError.value = t('Couldn\'t load recordings: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		if (mine === seq) loading.value = false;
	}
};
watch(() => route.fullPath, () => {
	if (sessionRecording.value) load();
});
watch(sessionRecording, (on) => {
	if (on) load();
}, { immediate: true });

// ---- deleting ----

const deleting = ref<Recording | null>(null);
const removing = ref(false);
const remove = async () => {
	const r = deleting.value;
	if (!r) return;
	removing.value = true;
	try {
		const how = await $api.recordings.remove(r.id);
		snackbar.add({
			type: 'success',
			text: how === 'later' ? t('Recording deleted. Some of its pictures are removed from storage within a few hours.') : t('Recording deleted'),
		});
		deleting.value = null;
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: httpStatusOf(e) === 409 ? t('It can be deleted once the session ends.') : t('Couldn\'t delete: {reason}', { reason: apiErrorMessage(e) }) });
	}
	finally {
		removing.value = false;
	}
};
</script>

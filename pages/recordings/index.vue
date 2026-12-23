<!--
	Recordings of terminal sessions in the browser (GET /recordings, permission `recordings`): filters, the list, and
	deletion for administrators. A recording is what appeared on the screen of a terminal in the browser.
-->
<template>
	<new-page-wrapper>
		<AppPage
			title="Recordings"
			description="Terminal sessions in the browser, as they appeared on screen."
		>
			<template
				v-if="sessionRecording && !forbidden"
				#actions
			>
				<AppButton
					variant="secondary"
					:disabled="loading"
					aria-label="Reload recordings"
					@click="load"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">Reload</span>
				</AppButton>
			</template>

			<AppCard
				v-if="!sessionRecording"
				flush
			>
				<OpEmpty
					:icon="CirclePlay"
					title="This server doesn’t record terminals"
					description="Recordings are available on Procy servers from the release that added them."
				/>
			</AppCard>

			<AppCard
				v-else-if="forbidden"
				flush
			>
				<OpEmpty
					:icon="Lock"
					title="You can’t see recordings"
					description="Recordings need the “View terminal recordings” permission. Ask an administrator to add you to a user group that grants it."
				/>
			</AppCard>

			<template v-else>
				<div class="flex flex-col gap-1 text-[13px] text-app-text-3">
					<p>
						Only terminal sessions in the browser are recorded, when the organization turns it on (Settings, Organization).
						{{ RECORDED_SCREEN }}
					</p>
					<p>{{ NOT_RECORDED }}</p>
					<p v-if="filters.accessRequestId">
						Sessions of the
						<NuxtLink
							:to="requestPath(filters.accessRequestId)"
							class="text-app-link hover:underline"
						>approved access request</NuxtLink>
						for a recorded terminal.
					</p>
				</div>

				<!-- Filters -->
				<form
					class="grid grid-cols-1 gap-3 rounded-xl border border-app-border bg-app-surface p-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
					aria-label="Filter recordings"
					@submit.prevent="apply"
				>
					<CustomThemedSelect
						id="rec-device"
						v-model="draft.clientId"
						label="Device"
						mono
						:options="deviceOptions"
					/>
					<OpField
						label="User"
						for-id="rec-user"
					>
						<OpInput
							id="rec-user"
							v-model="draft.username"
							mono
							placeholder="Username"
						/>
					</OpField>
					<OpField
						label="From"
						for-id="rec-since"
					>
						<OpInput
							id="rec-since"
							v-model="draft.since"
							type="date"
						/>
					</OpField>
					<OpField
						label="To"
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
							Clear
						</AppButton>
						<AppButton
							type="submit"
							class="flex-1 lg:flex-none"
						>
							Apply
						</AppButton>
					</div>
				</form>

				<!-- The list -->
				<section
					aria-label="Recordings"
					class="overflow-hidden rounded-xl border border-app-border bg-app-surface"
				>
					<div class="flex flex-wrap items-center justify-between gap-3 border-b border-app-border px-4 py-3.5">
						<h2 class="text-[15px] font-semibold text-app-text">
							Recordings <span
								v-if="page"
								class="font-medium text-app-text-3"
							>· {{ formatCount(page.count) }}</span>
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
						title="Loading recordings…"
					/>
					<OpEmpty
						v-else-if="page && !page.rows.length"
						:icon="CirclePlay"
						:title="hasRecordingFilters(filters) ? 'No matching recordings' : 'No recordings yet'"
						:description="hasRecordingFilters(filters) ? 'Try different filters, or clear them.' : 'When the organization records terminals, their sessions show here.'"
					>
						<AppButton
							v-if="hasRecordingFilters(filters)"
							variant="secondary"
							@click="clear"
						>
							Clear filters
						</AppButton>
					</OpEmpty>
					<template v-else-if="page">
						<div class="overflow-x-auto">
							<table :class="['w-full min-w-[820px] border-collapse text-left', loading ? 'opacity-60' : '']">
								<caption class="sr-only">
									Terminal recordings, newest first
								</caption>
								<thead>
									<tr class="bg-app-surface-2">
										<th
											v-for="h in ['Device', 'User', 'Started', 'Duration', 'Size', 'State', '']"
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
										<td class="border-b border-app-border-subtle px-3 py-2.5 text-[13px] text-app-text-2">
											<span class="font-mono">{{ recordingWho(r) }}</span>
										</td>
										<td
											class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px] text-app-text-2"
											:title="r.startedAt ?? undefined"
										>
											{{ r.startedAt ? formatStarted(r.startedAt) : '' }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px] tabular-nums text-app-text-2">
											{{ formatRecordingDuration(r.durationMs) }}
										</td>
										<td
											class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px] tabular-nums text-app-text-2"
											:title="`${formatBytes(r.outputBytes)} of output, ${formatBytes(r.storedBytes)} stored`"
										>
											{{ formatBytes(r.storedBytes) }}
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-2.5 text-[13px]">
											<span
												:class="['inline-flex items-center gap-1.5', r.state === 'complete' ? 'text-app-text-2' : r.state === 'recording' ? 'text-app-danger' : 'text-app-warn']"
												:title="r.state ? RECORDING_STATE_TEXT[r.state].line : undefined"
											>
												<span
													v-if="r.state === 'recording'"
													class="h-2 w-2 rounded-full bg-app-danger"
													aria-hidden="true"
												/>
												{{ r.state ? RECORDING_STATE_TEXT[r.state].label : 'Unknown' }}
											</span>
										</td>
										<td class="whitespace-nowrap border-b border-app-border-subtle py-2.5 pl-3 pr-4 text-right text-[13px]">
											<div class="flex items-center justify-end gap-1">
												<AppButton
													variant="ghost"
													:to="`/recordings/${encodeURIComponent(r.id)}`"
												>
													Play
												</AppButton>
												<AppButton
													v-if="isAdmin"
													variant="danger"
													:disabled="r.state === 'recording'"
													:title="r.state === 'recording' ? 'It can be deleted once the session ends.' : undefined"
													:aria-label="`Delete the recording of ${r.clientName || r.clientId}`"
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
			title="Delete this recording?"
			ok-text="Delete"
			cancel-text="Cancel"
			:show-cancel="true"
			:ok-disabled="removing"
			@update:model-value="(open: boolean) => { if (!open) deleting = null }"
			@ok="remove"
		>
			<p
				v-if="deleting"
				class="text-sm text-app-text-2"
			>
				The recording of <span class="font-mono text-app-text">{{ deleting.clientName || deleting.clientId }}</span>
				by {{ recordingWho(deleting) }}, started {{ deleting.startedAt ? formatStarted(deleting.startedAt) : '' }}, is
				deleted for good. The deletion is written to the audit log.
			</p>
		</Modal>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { CirclePlay, Lock, RefreshCw, Trash2 } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpField from '~/components/operate/OpField.vue';
import OpInput from '~/components/operate/OpInput.vue';
import OpPagination from '~/components/operate/OpPagination.vue';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	emptyRecordingFilters, formatRecordingDuration, formatWhen, hasRecordingFilters, NOT_RECORDED, parseRecordingQuery, RECORDED_SCREEN,
	recordingQuery, recordingWho, RECORDING_STATE_TEXT, type Recording, type RecordingFilters, type RecordingPage,
} from '~/utils/recordings';
import { requestPath } from '~/utils/accessRequests';
import { formatBytes, formatCount } from '~/utils/usage';

useHead({ title: 'Recordings' });

const PER_PAGE = 50;
/** Select values can't be empty: "any" stands for no filter. */
const ANY = 'any';

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { sessionRecording } = useCapabilities();
const { isAdmin } = useIsAdmin();

const filters = computed(() => parseRecordingQuery(route.query));
const go = (f: RecordingFilters) => router.push({ query: recordingQuery(f) });

interface Draft { clientId: string; username: string; since: string; until: string }
const toDraft = (f: RecordingFilters): Draft => ({ clientId: f.clientId || ANY, username: f.username, since: f.since, until: f.until });
const draft = reactive<Draft>(toDraft(filters.value));
watch(filters, f => Object.assign(draft, toDraft(f)));

const apply = () => go({
	clientId: draft.clientId === ANY ? '' : draft.clientId,
	username: draft.username.trim(),
	since: draft.since,
	until: draft.until,
	page: 0,
	accessRequestId: filters.value.accessRequestId,
});
const clear = () => go(emptyRecordingFilters());

const formatStarted = (iso: string) => formatWhen(iso);

// ---- devices for the select ----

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
const deviceOptions = computed(() => {
	const list = devices.value.map(d => ({ value: d.id, label: d.name }));
	const current = filters.value.clientId;
	if (current && !list.some(o => o.value === current)) {
		list.unshift({ value: current, label: page.value?.rows.find(r => r.clientId === current)?.clientName || current });
	}
	return [{ value: ANY, label: 'Any device' }, ...list];
});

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
		const res = await $api.recordings.list(filters.value, PER_PAGE);
		if (mine === seq) page.value = res;
	}
	catch (e) {
		if (mine !== seq) return;
		page.value = null;
		if (httpStatusOf(e) === 403) forbidden.value = true;
		listError.value = `Couldn't load recordings: ${apiErrorMessage(e)}`;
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
		await $api.recordings.remove(r.id);
		snackbar.add({ type: 'success', text: 'Recording deleted' });
		deleting.value = null;
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: httpStatusOf(e) === 409 ? 'It can be deleted once the session ends.' : `Couldn't delete: ${apiErrorMessage(e)}` });
	}
	finally {
		removing.value = false;
	}
};
</script>

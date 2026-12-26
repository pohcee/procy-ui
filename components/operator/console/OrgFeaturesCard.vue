<template>
	<!--
		Operator-enabled features of one organization (GET/PUT /operator/organizations/{id}/features): Procy storage
		(with its size limit and this month's usage) and desktop recordings. Turning one on also approves an open
		request; a request can be declined with an answer the organization's administrators are emailed.
	-->
	<AppCard
		v-if="features === undefined || features.length || error"
		title="Operator-enabled features"
	>
		<p
			v-if="error"
			class="text-[13px] text-app-danger"
		>
			Couldn’t load the features: {{ error }}
		</p>
		<p
			v-else-if="features === undefined"
			class="text-[13px] text-app-text-3"
		>
			Loading…
		</p>
		<ul
			v-else
			class="-my-2 divide-y divide-app-border-subtle"
		>
			<li
				v-for="f in features"
				:key="f.key"
				class="flex flex-col gap-3 py-3"
			>
				<div class="flex items-start justify-between gap-4">
					<div class="min-w-0">
						<p
							:id="`op-feature-${f.key}`"
							class="text-sm font-medium text-app-text"
						>
							{{ featureName(f.key) }}
						</p>
						<p class="mt-0.5 text-[13px] text-app-text-3">
							{{ f.enabled ? 'On.' : 'Off.' }}
							<template v-if="f.key === 'procy_storage'">
								Shared storage in the operator’s bucket, one folder per organization; turning it off deletes the folder after 30 days.
							</template>
							<template v-else-if="f.key === 'desktop_recordings'">
								Recordings of remote desktops, kept in the operator’s bucket.
							</template>
						</p>
					</div>
					<button
						type="button"
						role="switch"
						:aria-checked="f.enabled"
						:aria-labelledby="`op-feature-${f.key}`"
						:disabled="busy === f.key"
						:class="[
							'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50',
							f.enabled ? 'bg-app-accent' : 'bg-app-border-strong',
						]"
						@click="f.enabled ? confirmOff = f : save(f, true)"
					>
						<span
							:class="['inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform', f.enabled ? 'translate-x-[22px]' : 'translate-x-0.5']"
							aria-hidden="true"
						/>
					</button>
				</div>

				<template v-if="f.key === 'procy_storage'">
					<div class="flex flex-wrap items-end gap-2">
						<label class="flex flex-col gap-1 text-[13px] text-app-text-2">
							Size limit
							<input
								v-model="limits[f.key]"
								type="text"
								class="st-ctl !h-9 !w-40"
								:placeholder="`Server default`"
								autocomplete="off"
								:aria-invalid="limitInvalid(f.key) || undefined"
							>
						</label>
						<AppButton
							size="sm"
							variant="secondary"
							:disabled="busy === f.key || limitInvalid(f.key) || !limitChanged(f)"
							@click="save(f, f.enabled)"
						>
							Save limit
						</AppButton>
						<span class="text-xs text-app-text-3">
							Now {{ limitText(f.settings?.limit_bytes) }}. Soft: new writes stop once the organization is known to be over it; deleting files still works. Empty = the server’s default.
						</span>
					</div>
					<p
						v-if="limitInvalid(f.key)"
						class="text-xs text-app-danger"
					>
						Enter a size such as 50GB or 1TB, or leave it empty.
					</p>
					<p
						v-if="usage"
						class="text-[13px] text-app-text-3"
					>
						This month: {{ formatStorageMonths(usage.byteMonths) }} stored, {{ formatStorageBytes(usage.downloads) }} downloaded, {{ formatCount(usage.requests) }} requests.
					</p>
				</template>

				<div
					v-if="f.request?.status === 'open'"
					class="flex flex-col gap-2 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text-2"
				>
					<p>
						<span class="font-medium text-app-text">Requested</span> {{ shortDate(f.request.created_at) }} by {{ f.request.created_by }}{{ f.request.message ? `: “${f.request.message}”` : '' }}
					</p>
					<div
						v-if="declining === f.key"
						class="flex flex-col gap-2"
					>
						<label
							:for="`op-decline-${f.key}`"
							class="font-medium text-app-text"
						>Answer to the administrators</label>
						<textarea
							:id="`op-decline-${f.key}`"
							v-model="answer"
							rows="2"
							maxlength="1000"
							class="st-ctl"
						/>
						<div class="flex gap-2">
							<AppButton
								size="sm"
								variant="danger"
								:disabled="busy === f.key"
								@click="decline(f)"
							>
								Decline
							</AppButton>
							<AppButton
								size="sm"
								variant="secondary"
								@click="declining = null"
							>
								Cancel
							</AppButton>
						</div>
					</div>
					<div
						v-else
						class="flex gap-2"
					>
						<AppButton
							size="sm"
							:disabled="busy === f.key"
							@click="save(f, true)"
						>
							Turn on
						</AppButton>
						<AppButton
							size="sm"
							variant="secondary"
							@click="declining = f.key; answer = ''"
						>
							Decline…
						</AppButton>
					</div>
				</div>
				<p
					v-else-if="f.request?.status === 'declined'"
					class="text-xs text-app-text-3"
				>
					Last request declined{{ f.request.answer ? `: “${f.request.answer}”` : '' }}.
				</p>
			</li>
		</ul>

		<Modal
			:model-value="!!confirmOff"
			:title="`Turn off ${confirmOff ? featureName(confirmOff.key) : ''}?`"
			ok-text="Turn off"
			cancel-text="Cancel"
			:show-cancel="true"
			@update:model-value="(open: boolean) => { if (!open) confirmOff = null }"
			@ok="confirmOff && save(confirmOff, false); confirmOff = null"
		>
			<p
				v-if="confirmOff?.key === 'procy_storage'"
				class="text-sm text-app-text-2"
			>
				{{ org.name || org.id }} can no longer use Procy storage: drives and copies stop getting access, and its folder is
				deleted after 30 days unless it is turned on again before then. The organization’s administrators are emailed.
			</p>
			<p
				v-else
				class="text-sm text-app-text-2"
			>
				{{ org.name || org.id }}’s administrators can no longer turn on recordings of remote desktops. Recordings made so far are kept.
			</p>
		</Modal>
	</AppCard>
</template>

<script setup lang="ts">
import Modal from '~/components/Modal.vue';
import type { Organization } from '~/repository/modules/operator';
import type { FeatureState } from '~/types';
import { httpStatusOf } from '~/utils/apiStatus';
import { featureName, limitText, operatorFeatureInput, parseLimit } from '~/utils/features';
import { shortDate } from '~/utils/operatorConsole';
import { currentMonth, formatCount, formatStorageBytes, formatStorageMonths, monthQuery, procyStorageOf } from '~/utils/usage';

const props = defineProps<{ org: Organization }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

/** undefined: loading; [] on a server without operator-enabled features (the card hides). */
const features = ref<FeatureState[] | undefined>(undefined);
const error = ref('');
const limits = reactive<Record<string, string>>({});
const busy = ref<string | null>(null);
const declining = ref<string | null>(null);
const answer = ref('');
const confirmOff = ref<FeatureState | null>(null);
const usage = ref<ReturnType<typeof procyStorageOf> | null>(null);

const limitInvalid = (key: string) => parseLimit(limits[key] ?? '') === undefined;
const limitEdited = (key: string) => (limits[key] ?? '').trim() !== (shownLimits[key] ?? '').trim();
const limitChanged = (f: FeatureState) => limitEdited(f.key) && (parseLimit(limits[f.key] ?? '') ?? null) !== (f.settings?.limit_bytes ?? null);

/** The limit as shown when loaded: sent back only when the operator changed the field. */
const shownLimits: Record<string, string> = {};

const load = async () => {
	error.value = '';
	try {
		const list = await $api.operator.orgFeatures(props.org.id);
		features.value = list;
		usage.value = null;
		for (const f of list) {
			limits[f.key] = f.settings?.limit_bytes ? limitText(f.settings.limit_bytes) : '';
			shownLimits[f.key] = limits[f.key]!;
		}
		if (list.some(f => f.key === 'procy_storage')) void loadUsage();
	}
	catch (e) {
		if (httpStatusOf(e) === 404) features.value = [];
		else error.value = apiErrorMessage(e);
	}
};

const loadUsage = async () => {
	try {
		const report = await $api.operator.orgUsage(props.org.id, { ...monthQuery(currentMonth()), granularity: 'day' });
		const u = procyStorageOf(report?.totals);
		usage.value = u.any ? u : null;
	}
	catch {
		usage.value = null;
	}
};

const save = async (f: FeatureState, enabled: boolean) => {
	const limit = parseLimit(limits[f.key] ?? '');
	if (limit === undefined) return;
	busy.value = f.key;
	try {
		// The limit only when edited: the field shows it rounded, and without limit_bytes the server keeps it.
		const body = limitEdited(f.key) ? operatorFeatureInput(f.key, enabled, limit) : { enabled };
		await $api.operator.setOrgFeature(props.org.id, f.key, body);
		snackbar.add({ type: 'success', text: `${featureName(f.key)} ${enabled === f.enabled ? 'saved' : enabled ? 'turned on' : 'turned off'}` });
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn't change ${featureName(f.key)}: ${apiErrorMessage(e)}` });
	}
	finally {
		busy.value = null;
		await load();
	}
};

const decline = async (f: FeatureState) => {
	if (!f.request) return;
	busy.value = f.key;
	try {
		await $api.operator.declineFeatureRequest(f.request.id, answer.value.trim());
		declining.value = null;
		snackbar.add({ type: 'success', text: 'Request declined' });
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn't decline the request: ${apiErrorMessage(e)}` });
	}
	finally {
		busy.value = null;
		await load();
	}
};

watch(() => props.org.id, load, { immediate: true });
</script>

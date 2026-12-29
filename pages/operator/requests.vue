<template>
	<new-page-wrapper>
		<AppPage
			title="Feature requests"
			description="Organizations asking for an operator-enabled feature (Procy storage, desktop recordings). Turning the feature on approves the request; declining emails your answer to the organization’s administrators."
		>
			<template #actions>
				<AppButton
					variant="secondary"
					:disabled="loading"
					aria-label="Reload requests"
					@click="load"
				>
					<RefreshCw
						:class="['h-4 w-4', loading ? 'animate-spin' : '']"
						aria-hidden="true"
					/>
					<span class="hidden sm:inline">Reload</span>
				</AppButton>
			</template>

			<AppCard flush>
				<OpEmpty
					v-if="rows === null || error || !rows.length"
					:icon="Inbox"
					:loading="rows === null && !error"
					:title="error ? 'Couldn’t load the requests' : rows === null ? 'Loading requests…' : 'No open requests'"
					:description="error || undefined"
				/>
				<ul
					v-else
					v-list-scroll
					class="divide-y divide-app-border-subtle"
				>
					<li
						v-for="r in rows"
						:key="r.id"
						class="flex flex-col gap-2 px-4 py-3.5"
					>
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="min-w-0 text-[13px] text-app-text-2">
								<p class="text-sm font-medium text-app-text">
									{{ featureName(r.key) }}
									<span class="font-normal text-app-text-3">for</span>
									{{ ' ' }}
									<NuxtLink
										:to="orgConsoleLink(r.organization_id, 'settings')"
										class="hover:text-app-link hover:underline"
									>
										{{ r.organization_name || r.organization_id }}
									</NuxtLink>
								</p>
								<p class="mt-0.5 text-app-text-3">
									{{ shortDate(r.created_at) }} by {{ r.created_by }}
								</p>
								<p
									v-if="r.message"
									class="mt-1 [overflow-wrap:anywhere]"
								>
									“{{ r.message }}”
								</p>
							</div>
							<div
								v-if="declining !== r.id"
								class="flex gap-2"
							>
								<AppButton
									size="sm"
									:disabled="busy === r.id"
									@click="approve(r)"
								>
									Turn on
								</AppButton>
								<AppButton
									size="sm"
									variant="secondary"
									@click="declining = r.id; answer = ''"
								>
									Decline…
								</AppButton>
							</div>
						</div>
						<div
							v-if="declining === r.id"
							class="flex flex-col gap-2"
						>
							<label
								:for="`op-answer-${r.id}`"
								class="text-[13px] font-medium text-app-text"
							>Answer to the administrators</label>
							<textarea
								:id="`op-answer-${r.id}`"
								v-model="answer"
								rows="2"
								maxlength="1000"
								class="st-ctl"
							/>
							<div class="flex gap-2">
								<AppButton
									size="sm"
									variant="danger"
									:disabled="busy === r.id"
									@click="decline(r)"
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
					</li>
				</ul>
			</AppCard>
			<p class="text-[13px] text-app-text-3">
				Procy storage is turned on with the organization’s current size limit (the server’s default unless set); change it on the organization’s Settings tab.
			</p>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { Inbox, RefreshCw } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import type { OperatorFeatureRequest } from '~/types';
import { featureName } from '~/utils/features';
import { orgConsoleLink, shortDate } from '~/utils/operatorConsole';

definePageMeta({ layout: 'operator' });
useHead({ title: 'Feature requests' });

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const rows = ref<OperatorFeatureRequest[] | null>(null);
const error = ref<string | null>(null);
const loading = ref(false);
const busy = ref<string | null>(null);
const declining = ref<string | null>(null);
const answer = ref('');

const load = async () => {
	loading.value = true;
	error.value = null;
	try {
		rows.value = await $api.operator.featureRequests('open');
	}
	catch (e) {
		error.value = httpStatusOf(e) === 404 ? 'This server has no operator-enabled features.' : apiErrorMessage(e);
	}
	finally {
		loading.value = false;
	}
};
onMounted(load);

const approve = async (r: OperatorFeatureRequest) => {
	busy.value = r.id;
	try {
		// Turning it on closes the request as approved; without limit_bytes the limit stays as it is.
		await $api.operator.setOrgFeature(r.organization_id, r.key, { enabled: true });
		snackbar.add({ type: 'success', text: `${featureName(r.key)} turned on for ${r.organization_name || r.organization_id}` });
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn't turn it on: ${apiErrorMessage(e)}` });
	}
	finally {
		busy.value = null;
	}
};

const decline = async (r: OperatorFeatureRequest) => {
	busy.value = r.id;
	try {
		await $api.operator.declineFeatureRequest(r.id, answer.value.trim());
		declining.value = null;
		snackbar.add({ type: 'success', text: 'Request declined; the administrators were emailed' });
		await load();
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn't decline it: ${apiErrorMessage(e)}` });
	}
	finally {
		busy.value = null;
	}
};
</script>

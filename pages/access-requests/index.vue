<!--
	Access requests (pohcee/procy#46): pending, running and past requests. Requesters see theirs, approvers those they may
	decide, administrators all (the server decides). Approving happens only by a click here, signed in.
-->
<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Access requests')"
			:description="t('Time-limited access to devices that need an approved request. Open sessions end when the approval ends. Administrators keep their access.')"
		>
			<template #actions>
				<AppButton
					variant="secondary"
					size="sm"
					:disabled="loading"
					@click="load"
				>
					{{ t('Refresh') }}
				</AppButton>
			</template>

			<div
				v-if="access.loaded.value && !access.available.value"
				class="rounded-xl border border-app-border bg-app-surface px-6 py-12 text-center text-sm text-app-text-3"
			>
				{{ t('This server doesn’t have access requests.') }}
			</div>
			<template v-else>
				<div
					role="tablist"
					:aria-label="t('Requests')"
					class="flex gap-1 border-b border-app-border"
				>
					<button
						v-for="tb in tabs"
						:id="`ar-tab-${tb.id}`"
						:key="tb.id"
						type="button"
						role="tab"
						:aria-selected="tab === tb.id"
						:aria-controls="`ar-panel-${tb.id}`"
						:class="[
							'-mb-px h-11 border-b-2 px-3.5 text-sm transition-colors',
							tab === tb.id ? 'border-app-accent font-semibold text-app-text' : 'border-transparent font-medium text-app-text-3 hover:text-app-text',
						]"
						@click="tab = tb.id"
					>
						{{ tb.label }}
						<span
							v-if="groups[tb.id].length"
							class="ml-1 rounded-full bg-app-chip px-1.5 text-xs text-app-text-2"
						>{{ groups[tb.id].length }}</span>
					</button>
				</div>

				<div
					:id="`ar-panel-${tab}`"
					role="tabpanel"
					:aria-labelledby="`ar-tab-${tab}`"
					class="flex flex-col gap-3"
				>
					<p
						v-if="error"
						class="rounded-[10px] bg-app-danger-bg px-3 py-2 text-sm text-app-danger"
						role="alert"
					>
						{{ t('Couldn’t load the requests: {error}', { error }) }}
					</p>
					<p
						v-else-if="loading && !list"
						class="py-10 text-center text-sm text-app-text-3"
						role="status"
					>
						{{ t('Loading requests…') }}
					</p>
					<p
						v-else-if="!groups[tab].length"
						class="rounded-xl border border-app-border bg-app-surface px-6 py-10 text-center text-sm text-app-text-3"
					>
						{{ emptyText(tab) }}
					</p>
					<AccessRequestCard
						v-for="r in groups[tab]"
						:key="r.id"
						:request="r"
						link
						@changed="onChanged"
					/>
				</div>
			</template>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import AccessRequestCard from '~/components/accessRequests/AccessRequestCard.vue';
import { partitionRequests, type AccessRequest, type RequestTab } from '~/utils/accessRequests';
import { t } from '~/utils/i18n';

useHead({ title: () => t('Access requests') });

const tabs = computed((): { id: RequestTab; label: string }[] => [
	{ id: 'pending', label: t('Pending') },
	{ id: 'active', label: t('Running') },
	{ id: 'past', label: t('Past') },
]);
const emptyText = (tb: RequestTab): string => ({
	pending: () => t('No requests wait for an answer.'),
	active: () => t('No approval is running.'),
	past: () => t('No earlier requests.'),
}[tb])();

const { $api } = useNuxtApp();
const access = useAccessRequests();
const tab = ref<RequestTab>('pending');
const list = ref<AccessRequest[] | null>(null);
const loading = ref(false);
const error = ref('');
const groups = computed(() => partitionRequests(list.value ?? []));

const load = async () => {
	await access.load();
	if (!access.available.value) return;
	loading.value = true;
	error.value = '';
	try {
		list.value = await $api.accessRequests.list('all');
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		loading.value = false;
	}
};

const onChanged = async () => {
	await load();
	void access.refreshPending();
	void access.refreshDevices();
};

onMounted(load);
</script>

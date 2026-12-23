<!--
	One access request, the page the emails link to (/access-requests/<id>). It needs a sign-in, and loading it decides
	nothing: approving or denying takes a click here.
-->
<template>
	<new-page-wrapper>
		<AppPage>
			<template #header>
				<div class="min-w-0">
					<NuxtLink
						to="/access-requests"
						class="mb-2 inline-flex min-h-[32px] items-center gap-1 rounded text-[13px] font-medium text-app-link hover:underline"
					>
						<ChevronLeft
							class="h-4 w-4"
							aria-hidden="true"
						/>
						All access requests
					</NuxtLink>
					<h1 class="text-2xl font-bold tracking-tight text-app-text sm:text-[28px] sm:leading-tight">
						Access request
					</h1>
					<p class="mt-1.5 max-w-2xl text-sm text-app-text-3">
						Open sessions end when the approval ends. Administrators keep their access.
					</p>
				</div>
			</template>

			<div class="flex w-full max-w-[720px] flex-col gap-4">
				<p
					v-if="loading && !request"
					class="py-10 text-center text-sm text-app-text-3"
					role="status"
				>
					Loading the request…
				</p>
				<div
					v-else-if="error"
					class="rounded-xl border border-app-border bg-app-surface px-6 py-10 text-center"
					role="alert"
				>
					<p class="text-sm font-medium text-app-text">
						{{ error.title }}
					</p>
					<p class="mt-1 text-[13px] text-app-text-3">
						{{ error.text }}
					</p>
					<AppButton
						v-if="error.retry"
						class="mt-4"
						variant="secondary"
						@click="load"
					>
						Try again
					</AppButton>
				</div>
				<template v-else-if="request">
					<AccessRequestCard
						:request="request"
						@changed="onChanged"
					/>
					<AgentRequestDetails
						v-if="isAgentRequester(request.requested_by)"
						:request-id="request.id"
					/>
				</template>
			</div>
		</AppPage>
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { ChevronLeft } from 'lucide-vue-next';
import AccessRequestCard from '~/components/accessRequests/AccessRequestCard.vue';
import AgentRequestDetails from '~/components/agentAccess/AgentRequestDetails.vue';
import { isAgentRequester } from '~/utils/agentAccess';
import { httpStatusOf } from '~/utils/apiStatus';
import type { AccessRequest } from '~/utils/accessRequests';

useHead({ title: 'Access request' });

const route = useRoute();
const { $api } = useNuxtApp();
const access = useAccessRequests();
const id = computed(() => String(route.params.id || ''));
const request = ref<AccessRequest | null>(null);
const loading = ref(false);
const error = ref<{ title: string; text: string; retry: boolean } | null>(null);

const load = async () => {
	loading.value = true;
	error.value = null;
	try {
		request.value = await $api.accessRequests.get(id.value);
	}
	catch (e) {
		const status = httpStatusOf(e);
		request.value = null;
		if (status === 404) error.value = { title: 'Request not found', text: 'It may belong to another organization, or you may not see it. Check the organization you are signed in to.', retry: false };
		else if (status === 403) error.value = { title: 'You can’t see this request', text: apiErrorMessage(e), retry: false };
		else error.value = { title: 'Couldn’t load the request', text: apiErrorMessage(e), retry: true };
	}
	finally {
		loading.value = false;
	}
};

const onChanged = async (updated: AccessRequest | null) => {
	if (updated && updated.id === id.value) request.value = updated;
	else await load();
	void access.refreshPending();
	void access.refreshDevices();
};

watch(id, load, { immediate: true });
</script>

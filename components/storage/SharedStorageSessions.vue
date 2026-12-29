<!--
	Open shared storage drives on people's computers (GET /shared-storage/sessions): administrators see everyone's and
	can disconnect one (no more access for it; procy unmounts it within 15 minutes, keeping unsaved files), others see
	their own.
-->
<template>
	<AppCard
		flush
		:title="isAdmin ? t('Open drives') : t('Your open drives')"
	>
		<p
			v-if="error"
			role="alert"
			class="px-4 py-3 text-[13px] text-app-danger"
		>
			{{ error }}
		</p>
		<p
			v-else-if="!rows.length"
			class="px-4 py-4 text-[13px] text-app-text-3"
		>
			{{ loading ? t('Loading…') : t('No open drives. People open shared storage with procy mount shared.') }}
		</p>
		<ul
			v-else
			v-list-scroll
			class="divide-y divide-app-border-subtle"
		>
			<li
				v-for="row in rows"
				:key="row.id"
				class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-[13px]"
			>
				<div class="min-w-[min(100%,220px)] flex-1">
					<p class="font-medium text-app-text [overflow-wrap:anywhere]">
						{{ row.user }}
					</p>
					<p class="font-mono text-xs text-app-text-3 [overflow-wrap:anywhere]">
						{{ row.where }}
					</p>
				</div>
				<span
					v-if="row.stale"
					class="text-app-text-3"
				>{{ t('Not heard from for a while') }}</span>
				<span class="shrink-0 text-app-text-2">{{ row.access }}</span>
				<AppButton
					v-if="isAdmin"
					size="sm"
					variant="secondary"
					class="shrink-0"
					:disabled="busy === row.id"
					@click="disconnect(row.id)"
				>
					{{ t('Disconnect') }}
				</AppButton>
			</li>
		</ul>
	</AppCard>
</template>

<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';
import type { SharedStorageSession } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { httpStatusOf } from '~/utils/apiStatus';
import { t } from '~/utils/i18n';
import { sessionRows } from '~/utils/sharedStorage';

defineProps<{ isAdmin: boolean }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const sessions = ref<SharedStorageSession[]>([]);
const loading = ref(true);
const error = ref('');
const busy = ref<string | null>(null);
const rows = computed(() => sessionRows(sessions.value));

const load = async (first = false) => {
	try {
		sessions.value = await $api.sharedStorage.sessions(first ? undefined : { retry: false });
		error.value = '';
	}
	catch (e) {
		if (first) error.value = t('Couldn’t load the open drives: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
};
onMounted(() => load(true));
const visibility = useDocumentVisibility();
useIntervalFn(() => {
	if (visibility.value === 'visible') void load();
}, 30_000);

const disconnect = async (id: string) => {
	busy.value = id;
	try {
		await $api.sharedStorage.disconnect(id);
		snackbar.add({ type: 'success', text: t('Disconnected. The drive closes within 15 minutes; unsaved files stay on that computer.') });
	}
	catch (e) {
		if (httpStatusOf(e) !== 404) snackbar.add({ type: 'error', text: t('Couldn’t disconnect it: {reason}', { reason: apiErrorMessage(e) }) });
	}
	finally {
		busy.value = null;
		await load();
	}
};
</script>

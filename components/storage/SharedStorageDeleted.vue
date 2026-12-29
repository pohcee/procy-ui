<!--
	Recently deleted files of shared storage (GET /shared-storage/deleted, administrators): files deleted or overwritten
	in the last days that the bucket's soft delete still keeps, with Restore. Restoring puts the file back where it was.
-->
<template>
	<AppCard
		flush
		:title="t('Recently deleted')"
		:description="t('Deleted and overwritten files can be restored while the bucket keeps them: 7 days in Procy storage, and as long as its soft-delete policy says in your own bucket.')"
	>
		<div class="flex flex-wrap items-end gap-2 border-b border-app-border-subtle px-4 py-3">
			<div class="st-field min-w-[min(100%,260px)] flex-1">
				<label
					class="st-label"
					:for="`${uid}-folder`"
				>{{ t('Folder') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
				<input
					:id="`${uid}-folder`"
					v-model="folder"
					type="text"
					class="st-ctl font-mono"
					placeholder="reports/"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					@keydown.enter.prevent="load"
				>
			</div>
			<AppButton
				variant="secondary"
				:disabled="loading"
				@click="load"
			>
				{{ asked ? t('Refresh') : t('Show deleted files') }}
			</AppButton>
		</div>
		<p
			v-if="error"
			role="alert"
			class="px-4 py-3 text-[13px] text-app-danger [overflow-wrap:anywhere]"
		>
			{{ error }}
		</p>
		<p
			v-else-if="asked && !rows.length"
			class="px-4 py-4 text-[13px] text-app-text-3"
		>
			{{ loading ? t('Loading…') : t('Nothing deleted that can be restored.') }}
		</p>
		<ul
			v-else-if="rows.length"
			v-list-scroll
			class="divide-y divide-app-border-subtle"
		>
			<li
				v-for="row in rows"
				:key="row.key"
				class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-[13px]"
			>
				<div class="min-w-[min(100%,260px)] flex-1">
					<p class="font-mono font-medium text-app-text [overflow-wrap:anywhere]">
						{{ row.name }}
					</p>
					<p class="text-xs text-app-text-3">
						{{ t('{size} · deleted {date}', { size: row.size, date: row.deleted }) }} · {{ row.until }}
					</p>
				</div>
				<AppButton
					size="sm"
					variant="secondary"
					:disabled="busy === row.key"
					@click="restore(row)"
				>
					{{ t('Restore') }}
				</AppButton>
			</li>
		</ul>
	</AppCard>
</template>

<script setup lang="ts">
import type { SharedDeletedObject } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { t } from '~/utils/i18n';
import { deletedRows, type DeletedRow } from '~/utils/sharedStorage';
import { normalizePrefix } from '~/utils/storage';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const uid = useId();

const folder = ref('');
const objects = ref<SharedDeletedObject[]>([]);
const asked = ref(false);
const loading = ref(false);
const error = ref('');
const busy = ref<string | null>(null);
const rows = computed(() => deletedRows(objects.value));

// Listing reads the bucket: only when asked for.
const load = async () => {
	asked.value = true;
	loading.value = true;
	error.value = '';
	try {
		objects.value = await $api.sharedStorage.deleted(normalizePrefix(folder.value), { retry: false });
	}
	catch (e) {
		error.value = t('Couldn’t list the deleted files: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
};

const restore = async (row: DeletedRow) => {
	busy.value = row.key;
	try {
		await $api.sharedStorage.restore(row.object.name, row.object.generation);
		snackbar.add({ type: 'success', text: t('{name} restored', { name: row.name }) });
		objects.value = objects.value.filter(o => !(o.name === row.object.name && o.generation === row.object.generation));
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t restore it: {reason}', { reason: apiErrorMessage(e) }) });
	}
	finally {
		busy.value = null;
	}
};
</script>

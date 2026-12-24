<template>
	<AppCard :title="t('Tags & labels')">
		<template #actions>
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="!editState.can"
				:title="editState.reason || undefined"
				@click="openTagsLabel"
			>
				<Pencil
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
				{{ t('Edit') }}
			</AppButton>
		</template>
		<div
			v-if="tags.length || labels.length"
			class="flex flex-wrap gap-1.5"
		>
			<span
				v-for="(tag, index) in tags"
				:key="index"
				class="inline-flex max-w-full items-center gap-1 rounded-md border border-app-border-strong bg-app-surface px-2 py-[3px] text-xs font-medium text-app-text-2"
				:title="tagUse[tag]?.length ? t('Puts this device in {groups}', { groups: tagUse[tag]!.join(', ') }) : undefined"
			>
				<Tag
					class="h-3 w-3 flex-none text-app-text-3"
					aria-hidden="true"
				/>
				<span class="min-w-0 truncate">{{ tag }}</span>
			</span>
			<span
				v-for="label in labels"
				:key="label[0]"
				class="inline-flex max-w-full overflow-hidden rounded-md border border-app-border-strong text-xs font-medium"
			>
				<span class="max-w-[50%] flex-none truncate bg-app-chip px-2 py-[3px] font-mono text-app-text-2">{{ label[0] }}</span>
				<span class="min-w-0 truncate bg-app-surface px-2 py-[3px] font-mono text-app-text">{{ label[1] }}</span>
			</span>
		</div>
		<p
			v-else
			class="text-[13px] text-app-text-3"
		>
			{{ t('No tags or labels yet.') }}
		</p>
		<ul
			v-if="usedLines.length"
			class="mt-2.5 flex flex-col gap-0.5 text-xs text-app-text-3"
		>
			<li
				v-for="line in usedLines"
				:key="line"
			>
				{{ line }}
			</li>
		</ul>
		<p
			v-if="editState.reason && !needsRequest"
			class="mt-2.5 text-xs text-app-text-3"
		>
			{{ editState.reason }}
		</p>
		<TagsLabelDialog
			v-model="isModalOpen"
			:model-value-client="client"
		/>
	</AppCard>
</template>

<script setup lang="ts">
import { t, tn } from '~/utils/i18n';
import { Pencil, Tag } from 'lucide-vue-next';
import TagsLabelDialog from '~/components/device/TagsLabelDialog.vue';
import { isClientOnline } from '~/components/device/deviceHelpers';
import { labelsUsedBy, tagEditState, tagsUsedBy } from '~/utils/deviceAccess';
import type { Client } from '~/types';

const props = defineProps<{
	client?: Client;
}>();
const isModalOpen = ref(false);
const { serverAttributes } = useCapabilities();
const accessRequests = useAccessRequests();
const { access } = useDeviceAccess(() => props.client?.id);
// Follows the prop, so the card updates when the device loads or is replaced in the store.
const internalClient = computed(() => props.client);
const labels = computed(() => {
	const l = internalClient.value?.labels;
	if (!l) return [];
	return Object.entries(l);
});

const tags = computed(() => {
	const list = internalClient.value?.tags;
	if (!list) return [];
	return list;
});
const needsRequest = computed(() => accessRequests.blocked(props.client?.id));
const editState = computed(() => tagEditState({
	serverAttributes: serverAttributes.value,
	online: isClientOnline(props.client),
	needsRequest: needsRequest.value,
}));
const tagUse = computed(() => tagsUsedBy(access.value?.groups ?? []));
/** "Tag ci puts it in device group ci-runners." for each tag or label a device group takes it by. */
const usedLines = computed(() => [
	...Object.entries(tagUse.value).map(([tag, ids]) => tn(
		'Tag {tag} puts it in device group {groups}.', 'Tag {tag} puts it in device groups {groups}.', ids.length, { tag, groups: ids.join(', ') },
	)),
	...Object.entries(labelsUsedBy(access.value?.groups ?? [])).map(([k, ids]) => tn(
		'Label {key} puts it in device group {groups}.', 'Label {key} puts it in device groups {groups}.', ids.length, { key: k, groups: ids.join(', ') },
	)),
]);
const openTagsLabel = () => {
	isModalOpen.value = true;
};
</script>

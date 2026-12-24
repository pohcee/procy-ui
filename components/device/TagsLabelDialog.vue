<template>
	<Modal
		v-model="internalIsOpen"
		:title="t('Tags & labels')"
		:ok-text="t('Done')"
		:show-cancel="false"
		@close="close"
		@ok="save"
	>
		<div class="relative w-full">
			<div
				v-if="isLoading"
				class="absolute inset-0 z-30 flex items-center justify-center rounded-lg bg-app-surface/70"
				role="status"
			>
				<Loader2
					class="h-8 w-8 animate-spin text-app-accent"
					aria-hidden="true"
				/>
				<span class="sr-only">{{ t('Saving…') }}</span>
			</div>

			<p class="mb-4 text-[13px] text-app-text-2">
				<template v-if="serverAttributes">
					{{ t('Tags and labels are saved on Procy and take effect at once, also while the device is offline.') }}
					{{ t('Device groups can take devices by them.') }}
					{{ t('Editing the device’s attributes file no longer changes them.') }}
				</template>
				<template v-else>
					{{ t('Tags and labels are saved in the device’s attributes file, so the device has to be online to change them.') }}
				</template>
			</p>
			<p
				v-if="!editState.can"
				role="status"
				class="mb-4 rounded-lg bg-app-warn-bg px-3 py-2 text-[13px] text-app-warn"
			>
				{{ editState.reason }}
			</p>
			<div class="grid grid-cols-1 gap-6 md:grid-cols-2">
				<section aria-labelledby="tld-tags-heading">
					<div class="mb-2 flex items-center justify-between gap-3">
						<h3
							id="tld-tags-heading"
							class="flex items-center gap-2 text-[13px] font-semibold text-app-text-3"
						>
							<Tag
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ t('Tags') }}
						</h3>
						<button
							type="button"
							class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-app-border-strong px-2.5 text-xs font-medium text-app-text-2 hover:bg-app-hover disabled:cursor-not-allowed disabled:opacity-50"
							:disabled="!editState.can"
							@click="addTag"
						>
							<Plus
								class="h-3.5 w-3.5"
								aria-hidden="true"
							/>
							{{ t('Add tag') }}
						</button>
					</div>
					<ul class="flex flex-col">
						<li
							v-for="(tag, index) in modelValueClient?.tags"
							:key="index"
							class="flex min-h-11 items-center justify-between gap-2 border-t border-app-border-subtle py-1"
						>
							<span class="flex min-w-0 flex-col items-start gap-0.5">
								<span class="max-w-full truncate rounded-md bg-app-chip px-2 py-1 text-xs font-medium text-app-text-2">{{ tag }}</span>
								<span
									v-if="tagUse[tag]?.length"
									class="text-[11px] text-app-text-3"
								>{{ t('Puts it in {groups}', { groups: tagUse[tag]!.join(', ') }) }}</span>
							</span>
							<span
								v-if="editState.can"
								class="flex flex-none items-center"
							>
								<button
									type="button"
									class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
									:aria-label="t('Edit tag {tag}', { tag })"
									@click="editTag(tag)"
								>
									<Pencil
										class="h-4 w-4"
										aria-hidden="true"
									/>
								</button>
								<button
									type="button"
									class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-danger-bg hover:text-app-danger"
									:aria-label="t('Delete tag {tag}', { tag })"
									@click="deleteTag(tag)"
								>
									<Trash2
										class="h-4 w-4"
										aria-hidden="true"
									/>
								</button>
							</span>
						</li>
						<li
							v-if="!modelValueClient?.tags?.length"
							class="border-t border-app-border-subtle py-3 text-xs text-app-text-3"
						>
							{{ t('No tags set') }}
						</li>
					</ul>
				</section>
				<section aria-labelledby="tld-labels-heading">
					<div class="mb-2 flex items-center justify-between gap-3">
						<h3
							id="tld-labels-heading"
							class="flex items-center gap-2 text-[13px] font-semibold text-app-text-3"
						>
							<Tags
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ t('Labels') }}
						</h3>
						<button
							type="button"
							class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-app-border-strong px-2.5 text-xs font-medium text-app-text-2 hover:bg-app-hover disabled:cursor-not-allowed disabled:opacity-50"
							:disabled="!editState.can"
							@click="addLabel"
						>
							<Plus
								class="h-3.5 w-3.5"
								aria-hidden="true"
							/>
							{{ t('Add label') }}
						</button>
					</div>
					<ul class="flex flex-col">
						<li
							v-for="[key, value] in Object.entries(modelValueClient?.labels ?? {})"
							:key="key"
							class="flex min-h-11 items-center justify-between gap-2 border-t border-app-border-subtle py-1"
						>
							<span class="inline-flex min-w-0 items-center overflow-hidden rounded-md border border-app-border-strong text-xs font-medium text-app-text-2">
								<span class="truncate bg-app-chip px-2 py-1">{{ key }}</span>
								<span class="truncate px-2 py-1">{{ value }}</span>
							</span>
							<span
								v-if="labelUse[key]?.length"
								class="min-w-0 flex-1 truncate text-[11px] text-app-text-3"
							>{{ t('Puts it in {groups}', { groups: labelUse[key]!.join(', ') }) }}</span>
							<span
								v-if="editState.can"
								class="flex flex-none items-center"
							>
								<button
									type="button"
									class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
									:aria-label="t('Edit label {label}', { label: key })"
									@click="editLabel(key, value)"
								>
									<Pencil
										class="h-4 w-4"
										aria-hidden="true"
									/>
								</button>
								<button
									type="button"
									class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-danger-bg hover:text-app-danger"
									:aria-label="t('Delete label {label}', { label: key })"
									@click="deleteLabel(key)"
								>
									<Trash2
										class="h-4 w-4"
										aria-hidden="true"
									/>
								</button>
							</span>
						</li>
						<li
							v-if="!modelValueClient?.labels || Object.keys(modelValueClient.labels).length === 0"
							class="border-t border-app-border-subtle py-3 text-xs text-app-text-3"
						>
							{{ t('No labels set') }}
						</li>
					</ul>
				</section>
			</div>
			<form
				v-if="mode && editState.can"
				class="mt-6 flex flex-col gap-3 rounded-lg border border-app-border bg-app-surface-2 p-4 sm:flex-row sm:items-end"
				@submit.prevent
			>
				<div
					v-if="mode === 'label'"
					class="flex w-full flex-col gap-1.5 sm:w-2/5"
				>
					<label
						for="tld-label-key"
						class="text-[13px] font-medium text-app-text-2"
					>{{ t('Label key') }}</label>
					<input
						id="tld-label-key"
						v-model="currentLabelKey"
						list="tld-label-suggestions"
						class="h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface px-3 font-mono text-[13px] text-app-text focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/30"
						type="text"
						autocomplete="off"
					>
					<datalist id="tld-label-suggestions">
						<option
							v-for="k in labelKeySuggestions"
							:key="k"
							:value="k"
						/>
					</datalist>
				</div>
				<div
					v-if="mode === 'tag'"
					class="flex w-full flex-col gap-1.5"
				>
					<label
						for="tld-tag-name"
						class="text-[13px] font-medium text-app-text-2"
					>{{ t('Tag name') }}</label>
					<input
						id="tld-tag-name"
						v-model="currentTag"
						list="tld-tag-suggestions"
						class="h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface px-3 font-mono text-[13px] text-app-text focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/30"
						type="text"
						autocomplete="off"
						:aria-describedby="action === 'create' ? 'tld-tag-help' : undefined"
					>
					<datalist id="tld-tag-suggestions">
						<option
							v-for="s in suggestions"
							:key="s"
							:value="s"
						/>
					</datalist>
					<span
						v-if="action === 'create'"
						id="tld-tag-help"
						class="text-xs text-app-text-3"
					>{{ t('Several at once: separate them with commas.') }}</span>
				</div>
				<div
					v-if="mode === 'label'"
					class="flex w-full flex-col gap-1.5 sm:w-3/5"
				>
					<label
						for="tld-label-value"
						class="text-[13px] font-medium text-app-text-2"
					>{{ t('Label value') }}</label>
					<input
						id="tld-label-value"
						v-model="currentLabelValue"
						class="h-11 w-full rounded-[10px] border border-app-border-strong bg-app-surface px-3 font-mono text-[13px] text-app-text focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/30"
						type="text"
						autocomplete="off"
					>
				</div>
				<AppButton
					type="submit"
					:disabled="isLoading"
					@click="handleSubmit"
				>
					<LoadingSpinner v-if="isLoading" />
					{{ modeActionText }}
				</AppButton>
			</form>
		</div>
	</Modal>
</template>

<script setup lang="ts">
import type { PropType } from 'vue';
import { Loader2, Pencil, Plus, Tag, Tags, Trash2 } from 'lucide-vue-next';
import type { Client } from '~/types';
import LoadingSpinner from '~/components/custom/loading-spinner/LoadingSpinner.vue';
import { isClientOnline } from '~/components/device/deviceHelpers';
import { t } from '~/utils/i18n';
import { labelsUsedBy, splitTags, tagEditState, tagEditErrorMessage, tagSuggestions, tagsGroupsAskFor, tagsUsedBy } from '~/utils/deviceAccess';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const clientStore = useClientStore();
const { serverAttributes } = useCapabilities();
const accessRequests = useAccessRequests();
const props = defineProps({
	modelValue: Boolean,
	modelValueClient: Object as PropType<Client>,
	/** Tags to offer in the "add" form when the dialog opens (from "Add tag" on a device group). */
	prefillTags: { type: Array as PropType<string[]>, default: () => [] },
});
const emit = defineEmits(['update:modelValue', 'update:modelValueClient', 'save']);
const internalIsOpen = ref(props.modelValue);
const internalClient = ref(props.modelValueClient);
const isLoading = ref(false);
const deviceAccess = useDeviceAccess(() => props.modelValueClient?.id);

const editState = computed(() => tagEditState({
	serverAttributes: serverAttributes.value,
	online: isClientOnline(props.modelValueClient),
	needsRequest: accessRequests.blocked(props.modelValueClient?.id),
}));
const tagUse = computed(() => tagsUsedBy(deviceAccess.access.value?.groups ?? []));
const labelUse = computed(() => labelsUsedBy(deviceAccess.access.value?.groups ?? []));
const suggestions = computed(() => tagSuggestions(
	clientStore.clients.filter(c => c.id !== props.modelValueClient?.id).map(c => c.tags ?? []),
	tagsGroupsAskFor(deviceAccess.access.value?.groups ?? []),
	props.modelValueClient?.tags ?? [],
));
const labelKeySuggestions = computed(() => [...new Set(clientStore.clients.flatMap(c => Object.keys(c.labels ?? {})))].sort());

const mode = ref<'tag' | 'label' | null>(null);
const action = ref<'create' | 'edit' | null>(null);

const currentTag = ref('');
const originalTag = ref('');
const currentLabelKey = ref('');
const currentLabelValue = ref('');
const originalLabelKey = ref('');

const modeActionText = computed(() => (action.value === 'create' ? t('Add') : t('Save')));

/** Put the cursor in the form's first field once it shows. */
const focusField = (id: string) => nextTick(() => document.getElementById(id)?.focus());

const editTag = (tag: string) => {
	originalTag.value = tag;
	currentTag.value = tag;
	mode.value = 'tag';
	action.value = 'edit';
	focusField('tld-tag-name');
};

const addTag = () => {
	currentTag.value = '';
	mode.value = 'tag';
	action.value = 'create';
	focusField('tld-tag-name');
};

const currentTags = () => [...(internalClient.value?.tags ?? [])];
const currentLabels = () => ({ ...(internalClient.value?.labels ?? {}) });

const deleteTag = async (tag: string) => {
	await saveAttributes(currentTags().filter(x => x !== tag), currentLabels());
};

const addLabel = () => {
	currentLabelKey.value = '';
	currentLabelValue.value = '';
	mode.value = 'label';
	action.value = 'create';
	focusField('tld-label-key');
};

const editLabel = (key: string, value: string) => {
	originalLabelKey.value = key;
	currentLabelKey.value = key;
	currentLabelValue.value = value;
	mode.value = 'label';
	action.value = 'edit';
	focusField('tld-label-value');
};

const deleteLabel = async (key: string) => {
	const labels = currentLabels();
	if (!(key in labels)) return;
	await saveAttributes(currentTags(), Object.fromEntries(Object.entries(labels).filter(([k]) => k !== key)));
};

const handleSubmit = async () => {
	if (mode.value === 'tag') {
		await handleTagAction();
	}
	else if (mode.value === 'label') {
		await handleLabelAction();
	}
};

const handleTagAction = async () => {
	const tags = currentTags();
	if (action.value === 'create') {
		const added = splitTags(currentTag.value).filter(x => !tags.includes(x));
		if (!added.length) return;
		tags.push(...added);
	}
	else {
		const tag = currentTag.value.trim();
		const index = tags.indexOf(originalTag.value);
		if (!tag || index === -1) return;
		tags[index] = tag;
	}
	if (await saveAttributes([...new Set(tags)], currentLabels())) resetTagForm();
};

const handleLabelAction = async () => {
	const key = currentLabelKey.value.trim();
	if (!key || !currentLabelValue.value) return;
	const original = originalLabelKey.value;
	if (key !== original && key in currentLabels()) {
		snackbar.add({ type: 'error', text: t('This device has a label {key} already: edit that one instead.', { key }) });
		return;
	}
	const labels = Object.fromEntries(Object.entries(currentLabels()).filter(([k]) => k !== original || k === key));
	labels[key] = currentLabelValue.value;
	if (await saveAttributes(currentTags(), labels)) resetLabelForm();
};

const resetTagForm = () => {
	currentTag.value = '';
	originalTag.value = '';
	mode.value = null;
	action.value = null;
};

const resetLabelForm = () => {
	currentLabelKey.value = '';
	currentLabelValue.value = '';
	originalLabelKey.value = '';
	mode.value = null;
	action.value = null;
};

/** Saves the device's tags and labels; the page shows them only once the server took them. */
const saveAttributes = async (tags: string[], labels: Record<string, string>): Promise<boolean> => {
	const client = internalClient.value;
	if (!client?.id || !editState.value.can) return false;
	isLoading.value = true;
	try {
		await $api.clients.updateTagsLabel({ ...client, tags, labels });
		client.tags = tags;
		client.labels = labels;
		if (clientStore.currentClient?.id === client.id && clientStore.currentClient !== client) {
			clientStore.currentClient = { ...clientStore.currentClient, tags, labels };
		}
		// Device groups that take devices by tags or labels may have changed.
		void deviceAccess.reload();
		return true;
	}
	catch (e) {
		snackbar.add({ type: 'error', text: tagEditErrorMessage(e, serverAttributes.value) });
		return false;
	}
	finally {
		isLoading.value = false;
	}
};

watch(() => props.modelValue, (newValue) => {
	internalIsOpen.value = newValue;
	if (newValue) {
		resetTagForm();
		if (props.prefillTags.length && editState.value.can) {
			addTag();
			currentTag.value = props.prefillTags.join(', ');
		}
	}
});

watch(() => props.modelValueClient, (newValue) => {
	internalClient.value = newValue;
});

watch(internalIsOpen, (newValue) => {
	emit('update:modelValue', newValue);
});
watch(internalClient, (newClient) => {
	emit('update:modelValueClient', newClient);
});
/** "Done" adds what is still typed in the form (a prefilled tag too) before closing. */
const save = async () => {
	const pending = mode.value === 'tag' ? currentTag.value.trim() : mode.value === 'label' && currentLabelValue.value ? currentLabelKey.value.trim() : '';
	if (pending && editState.value.can) {
		await handleSubmit();
		if (mode.value) return;
	}
	internalIsOpen.value = false;
};
const close = () => {
	internalIsOpen.value = false;
};
</script>

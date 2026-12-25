<!--
	Who may use shared storage (GET/PUT /shared-storage/rules): each rule gives a user group read only or read and write
	access to a folder ('' = everything). Administrators always have read and write; nobody else has access without a
	rule. Saved all at once; the server refuses rules that give anybody more than 10 folders, naming them.
-->
<template>
	<AppCard
		:title="t('Who can use shared storage')"
		:description="t('Administrators can always read and write everything. Everyone else needs a rule for one of their user groups.')"
	>
		<p
			v-if="loadError"
			role="alert"
			class="text-[13px] text-app-danger"
		>
			{{ loadError }}
		</p>
		<form
			v-else
			class="flex flex-col gap-3"
			@submit.prevent="save"
		>
			<p
				v-if="!rows.length"
				class="text-[13px] text-app-text-3"
			>
				{{ loading ? t('Loading…') : t('No rules yet: only administrators can use {name}.', { name }) }}
			</p>
			<div
				v-for="(row, i) in rows"
				:key="row.key"
				class="flex flex-col gap-1"
			>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:items-center">
					<label
						class="sr-only"
						:for="`${uid}-group-${i}`"
					>{{ t('User group') }}</label>
					<select
						:id="`${uid}-group-${i}`"
						v-model="row.group"
						:class="['st-ctl', { 'st-invalid': shown[i] }]"
					>
						<option
							value=""
							disabled
						>
							{{ t('User group…') }}
						</option>
						<option
							v-for="g in groupNames"
							:key="g"
							:value="g"
						>
							{{ g }}
						</option>
						<option
							v-if="row.group && !groupNames.includes(row.group)"
							:value="row.group"
						>
							{{ row.group }}
						</option>
					</select>
					<label
						class="sr-only"
						:for="`${uid}-folder-${i}`"
					>{{ t('Folder') }}</label>
					<input
						:id="`${uid}-folder-${i}`"
						v-model="row.folder"
						type="text"
						:class="['st-ctl font-mono', { 'st-invalid': shown[i] }]"
						:placeholder="t('Everything')"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
					>
					<label
						class="sr-only"
						:for="`${uid}-access-${i}`"
					>{{ t('Access') }}</label>
					<select
						:id="`${uid}-access-${i}`"
						v-model="row.access"
						class="st-ctl sm:w-44"
					>
						<option value="read">
							{{ accessText('read') }}
						</option>
						<option value="write">
							{{ accessText('write') }}
						</option>
					</select>
					<AppButton
						size="sm"
						variant="ghost"
						:aria-label="t('Remove rule {n}', { n: i + 1 })"
						@click="rows.splice(i, 1)"
					>
						<Trash2
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</AppButton>
				</div>
				<span
					v-if="shown[i]"
					class="st-error"
				>{{ shown[i] }}</span>
				<span
					v-else-if="warnings[i]"
					class="st-help"
				>{{ warnings[i] }}</span>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<AppButton
					size="sm"
					variant="secondary"
					@click="add"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Add rule') }}
				</AppButton>
				<div
					v-if="changed"
					class="flex gap-2"
				>
					<AppButton
						variant="secondary"
						:disabled="saving"
						@click="reset"
					>
						{{ t('Cancel') }}
					</AppButton>
					<AppButton
						type="submit"
						variant="sky"
						:disabled="saving"
					>
						{{ saving ? t('Saving…') : t('Save rules') }}
					</AppButton>
				</div>
			</div>
			<p class="text-[13px] text-app-text-3">
				{{ t('A folder rule covers the folders inside it. Removing a rule ends that access within 15 minutes, also on drives that are open.') }}
			</p>
			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger [overflow-wrap:anywhere]"
			>
				{{ error }}
			</p>
		</form>
	</AppCard>
</template>

<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next';
import type { SharedStorageRule } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { t } from '~/utils/i18n';
import { accessText, ruleProblems, ruleWarnings, rulesInput, tooManyRulesText } from '~/utils/sharedStorage';

defineProps<{ name: string }>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const uid = useId();

type Row = SharedStorageRule & { key: number };
let next = 0;
const rowOf = (r: SharedStorageRule): Row => ({ ...r, key: next++ });

const saved = ref<SharedStorageRule[]>([]);
const rows = ref<Row[]>([]);
const groupNames = ref<string[]>([]);
const loading = ref(true);
const loadError = ref('');
const submitted = ref(false);
const saving = ref(false);
const error = ref('');

const reset = () => {
	rows.value = saved.value.map(rowOf);
	submitted.value = false;
	error.value = '';
};

onMounted(async () => {
	try {
		const [rules, groups] = await Promise.all([$api.sharedStorage.rules(), $api.userGroups.all()]);
		saved.value = rules;
		groupNames.value = (groups ?? []).map(g => g.name).sort((a, b) => a.localeCompare(b));
		reset();
	}
	catch (e) {
		loadError.value = t('Couldn’t load the rules: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
});

const add = () => rows.value.push(rowOf({ group: '', folder: '', access: 'read' }));

const problems = computed(() => ruleProblems(rows.value));
const warnings = computed(() => ruleWarnings(rows.value, groupNames.value));
const shown = computed(() => (submitted.value ? problems.value : {}));
const plain = (list: SharedStorageRule[]) => JSON.stringify(rulesInput(list).map(r => [r.group, r.folder, r.access]));
const changed = computed(() => plain(rows.value) !== plain(saved.value));

const save = async () => {
	submitted.value = true;
	error.value = '';
	if (Object.keys(problems.value).length) return;
	saving.value = true;
	try {
		saved.value = await $api.sharedStorage.saveRules(rulesInput(rows.value));
		if (!saved.value.length && rows.value.length) saved.value = await $api.sharedStorage.rules();
		reset();
		snackbar.add({ type: 'success', text: t('Rules saved') });
	}
	catch (e) {
		error.value = tooManyRulesText(e) ?? t('Couldn’t save the rules: {reason}', { reason: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};
</script>

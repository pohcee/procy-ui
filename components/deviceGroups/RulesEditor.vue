<!--
	Which devices a device group takes: chosen devices, devices with tags, or custom rules (every rule must match).
	Rules the form can't show open as JSON. The form is replaced as a whole on each change (v-model).
-->
<template>
	<div class="flex flex-col gap-4">
		<div
			v-if="form.mode !== 'json' || !form.jsonReason"
			role="radiogroup"
			:aria-label="t('How the group chooses its devices')"
			class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2"
		>
			<label
				v-for="m in MODES"
				:key="m.value"
				:class="[
					'flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[10px] border px-3 py-2.5 transition-colors hover:bg-app-hover',
					form.mode === m.value ? 'border-app-accent bg-app-accent/5 shadow-[inset_0_0_0_1px_rgb(var(--app-accent))]' : 'border-app-border-strong',
					disabled ? 'pointer-events-none opacity-60' : '',
				]"
			>
				<input
					type="radio"
					:name="`${uid}-mode`"
					:value="m.value"
					:checked="form.mode === m.value"
					:disabled="disabled"
					class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
					@change="setMode(m.value)"
				>
				<span class="min-w-0">
					<span class="block text-sm font-medium text-app-text">{{ m.label() }}</span>
					<span class="block text-[13px] text-app-text-3">{{ m.line() }}</span>
				</span>
			</label>
		</div>

		<!-- Chosen devices -->
		<DevicePicker
			v-if="form.mode === 'devices'"
			:model-value="form.clientIds"
			:devices="devices"
			:loading="devicesLoading"
			:error="devicesError"
			@update:model-value="update({ clientIds: $event })"
		/>

		<!-- Devices with tags -->
		<div
			v-else-if="form.mode === 'tags'"
			class="flex flex-col gap-3"
		>
			<div class="st-field">
				<label
					class="st-label"
					:for="`${uid}-tags`"
				>{{ t('Tags') }}</label>
				<ChipInput
					:id="`${uid}-tags`"
					:model-value="form.tags"
					:suggestions="tagSuggestions"
					:disabled="disabled"
					:placeholder="t('Type a tag and press Enter, e.g. {example}', { example: 'ci' })"
					:describedby="`${uid}-tags-help`"
					@update:model-value="update({ tags: $event })"
				/>
				<span
					:id="`${uid}-tags-help`"
					class="st-help"
				>{{ t('Tags are set on each device’s page.') }} <AppRich :text="t('{wildcard} matches any text; case doesn’t matter.')"><template #wildcard><code class="font-mono">*</code></template></AppRich></span>
			</div>
			<OperatorChoice
				v-if="form.tags.length > 1"
				:model-value="form.tagOperator"
				:name="`${uid}-tagop`"
				:disabled="disabled"
				@update:model-value="update({ tagOperator: $event })"
			/>
			<p
				v-if="!form.tags.length"
				class="text-[13px] text-app-warn"
			>
				{{ t('Add at least one tag: without one, the group matches no device.') }}
			</p>
		</div>

		<!-- Custom rules -->
		<div
			v-else-if="form.mode === 'custom'"
			class="flex flex-col gap-3"
		>
			<p class="text-[13px] font-medium text-app-text-2">
				<AppRich :text="t('Devices that match {all} of these rules')">
					<template #all>
						<strong class="text-app-text">{{ tc('all of the rules', 'all') }}</strong>
					</template>
				</AppRich>
				{{ ' ' }}<span class="font-normal text-app-text-3">— {{ t('within a rule, any one value is enough.') }} <AppRich :text="t('{wildcard} matches any text; case doesn’t matter.')"><template #wildcard><code class="font-mono">*</code></template></AppRich></span>
			</p>
			<ul class="flex flex-col gap-2">
				<li
					v-for="(row, i) in form.rows"
					:key="row.uid"
					class="flex flex-col gap-2 rounded-[10px] border border-app-border bg-app-surface p-3"
				>
					<div class="flex flex-wrap items-start gap-2">
						<div class="w-full sm:w-44">
							<label
								:for="`${uid}-field-${row.uid}`"
								class="sr-only"
							>{{ t('Rule {n}: what to match', { n: i + 1 }) }}</label>
							<select
								:id="`${uid}-field-${row.uid}`"
								class="st-ctl"
								:value="row.field"
								:disabled="disabled"
								@change="setRow(i, { field: ($event.target as HTMLSelectElement).value as RuleField, values: [], key: '' })"
							>
								<option
									v-for="f in fieldsFor(row)"
									:key="f"
									:value="f"
								>
									{{ RULE_LABELS[f] }}
								</option>
							</select>
						</div>
						<div
							v-if="row.field === 'label'"
							class="w-full sm:w-40"
						>
							<label
								:for="`${uid}-key-${row.uid}`"
								class="sr-only"
							>{{ t('Label key') }}</label>
							<input
								:id="`${uid}-key-${row.uid}`"
								:value="row.key"
								class="st-ctl font-mono"
								:list="`${uid}-labelkeys`"
								:placeholder="t('Label key, e.g. {example}', { example: 'site' })"
								autocomplete="off"
								:disabled="disabled"
								@input="setRow(i, { key: ($event.target as HTMLInputElement).value })"
							>
						</div>
						<div
							v-if="row.field === 'tag' && row.values.length > 1"
							class="w-full sm:w-32"
						>
							<label
								:for="`${uid}-op-${row.uid}`"
								class="sr-only"
							>{{ t('Which tags') }}</label>
							<select
								:id="`${uid}-op-${row.uid}`"
								class="st-ctl"
								:value="row.operator"
								:disabled="disabled"
								@change="setRow(i, { operator: ($event.target as HTMLSelectElement).value as TagOperator })"
							>
								<option value="or">
									{{ t('Any of') }}
								</option>
								<option value="and">
									{{ t('All of') }}
								</option>
							</select>
						</div>
						<div class="min-w-0 flex-1 basis-60">
							<ChipInput
								:model-value="row.values"
								:suggestions="suggestionsFor(row.field, devices, row.key.trim())"
								:aria-label="t('Values of rule {n} ({rule})', { n: i + 1, rule: RULE_LABELS[row.field] })"
								:placeholder="placeholderFor(row.field)"
								:disabled="disabled"
								:invalid="!row.values.length"
								@update:model-value="setRow(i, { values: $event })"
							/>
						</div>
						<button
							type="button"
							:aria-label="t('Remove rule {n} ({rule})', { n: i + 1, rule: RULE_LABELS[row.field] })"
							:disabled="disabled"
							class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-app-text-3 hover:bg-app-hover hover:text-app-danger"
							@click="removeRow(i)"
						>
							<Trash2
								class="h-4 w-4"
								aria-hidden="true"
							/>
						</button>
					</div>
					<p
						v-if="!row.values.length"
						class="text-[13px] text-app-warn"
					>
						{{ t('No values: this rule matches no device. Add a value, or remove the rule.') }}
					</p>
					<p
						v-else-if="row.field === 'connection_state'"
						class="text-[13px] text-app-text-3"
					>
						{{ t('Devices join and leave the group as they go online and offline, and so does who can reach them.') }}
					</p>
				</li>
			</ul>
			<datalist :id="`${uid}-labelkeys`">
				<option
					v-for="k in labelKeys"
					:key="k"
					:value="k"
				/>
			</datalist>
			<div class="flex flex-wrap items-center gap-2">
				<AppButton
					variant="secondary"
					size="sm"
					:disabled="disabled"
					@click="addRow"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Add rule') }}
				</AppButton>
				<p
					v-if="!form.rows.length"
					class="text-[13px] text-app-warn"
				>
					{{ t('A group without rules matches no device.') }}
				</p>
			</div>
		</div>

		<!-- JSON -->
		<div
			v-else
			class="flex flex-col gap-2"
		>
			<p
				v-if="form.jsonReason"
				class="rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-[13px] text-app-text-2"
			>
				{{ form.jsonReason }} {{ jsonEditing ? t('The rules are shown as they are stored.') : t('The rules are shown as they are stored, and saving other changes keeps them.') }}
			</p>
			<label
				:for="`${uid}-json`"
				class="st-label"
			>{{ t('Rules (JSON)') }}</label>
			<textarea
				:id="`${uid}-json`"
				:value="form.json"
				rows="8"
				spellcheck="false"
				:readonly="!jsonEditing || disabled"
				:class="['st-ctl', jsonError ? 'st-invalid' : '']"
				:aria-describedby="jsonError ? `${uid}-json-error` : undefined"
				@input="update({ json: ($event.target as HTMLTextAreaElement).value })"
			/>
			<p
				v-if="jsonError"
				:id="`${uid}-json-error`"
				class="text-[13px] text-app-danger"
			>
				{{ jsonError }}
			</p>
			<div class="flex flex-wrap gap-2">
				<AppButton
					v-if="!jsonEditing"
					variant="secondary"
					size="sm"
					:disabled="disabled"
					@click="jsonEditing = true"
				>
					{{ t('Edit as JSON') }}
				</AppButton>
				<AppButton
					v-if="backToForm"
					variant="ghost"
					size="sm"
					:disabled="disabled"
					@click="useForm"
				>
					{{ t('Use the form') }}
				</AppButton>
			</div>
		</div>

		<div
			v-if="form.mode !== 'json'"
			class="flex justify-end"
		>
			<button
				type="button"
				class="text-[13px] text-app-link hover:underline disabled:opacity-60"
				:disabled="disabled"
				@click="setMode('json')"
			>
				{{ t('Edit as JSON') }}
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next';
import ChipInput from './ChipInput.vue';
import AppRich from '~/components/app/AppRich.vue';
import DevicePicker from './DevicePicker.vue';
import OperatorChoice from './OperatorChoice.vue';
import {
	RULE_FIELDS, RULE_LABELS, formFromParams, formProblem, labelKeysOf, newRow, paramsFromForm, suggestionsFor, switchMode, unsupportedReason,
	type DeviceValues, type RawParams, type RuleField, type RuleRow, type RulesForm, type RulesMode, type TagOperator,
} from '~/utils/clientGroup';
import { t, tc } from '~/utils/i18n';

const props = withDefaults(defineProps<{
	devices: (DeviceValues & { connection_state?: string })[];
	devicesLoading?: boolean;
	devicesError?: string;
	/** The group's stored rules, when editing (shapes are kept from them). */
	original?: RawParams | null;
	/** The server matches label rules (an older one would drop them silently). */
	labelsAvailable?: boolean;
	disabled?: boolean;
}>(), { devicesLoading: false, devicesError: '', original: null, labelsAvailable: false, disabled: false });

const form = defineModel<RulesForm>({ required: true });

const uid = useId();
const MODES: { value: RulesMode; label: () => string; line: () => string }[] = [
	{ value: 'devices', label: () => t('Chosen devices'), line: () => t('Pick them one by one.') },
	{ value: 'tags', label: () => t('Devices with tags'), line: () => t('Now and later.') },
	{ value: 'custom', label: () => t('Custom rules'), line: () => t('OS, labels, hostname…') },
];

const update = (patch: Partial<RulesForm>) => {
	form.value = { ...form.value, ...patch };
};
const setMode = (mode: RulesMode) => {
	form.value = switchMode(form.value, mode, props.original);
	jsonEditing.value = mode === 'json';
};

// JSON: read-only until "Edit as JSON" when the form can't show the rules.
const jsonEditing = ref(form.value.mode === 'json' && !form.value.jsonReason);
watch(() => form.value.mode, (mode, was) => {
	if (mode === 'json' && was !== 'json' && !form.value.jsonReason) jsonEditing.value = true;
});
const jsonError = computed(() => (form.value.mode === 'json' ? formProblem(form.value) : ''));
const parsedJson = computed<RawParams | null>(() => {
	if (form.value.mode !== 'json' || jsonError.value) return null;
	return paramsFromForm(form.value);
});
const backToForm = computed(() => !!parsedJson.value && !unsupportedReason(parsedJson.value));
const useForm = () => {
	form.value = formFromParams(parsedJson.value);
	jsonEditing.value = false;
};

const tagSuggestions = computed(() => suggestionsFor('tag', props.devices));
const labelKeys = computed(() => labelKeysOf(props.devices));

/** The rule kinds a row may switch to: each once (labels once per key); labels only where the server matches them. */
const fieldsFor = (row: RuleRow): RuleField[] => {
	const used = new Set(form.value.rows.filter(r => r !== row && r.field !== 'label').map(r => r.field));
	return RULE_FIELDS.filter(f => f === row.field || (!used.has(f) && (f !== 'label' || props.labelsAvailable)));
};

const setRow = (i: number, patch: Partial<RuleRow>) => {
	const rows = form.value.rows.map((r, j) => (j === i ? { ...r, ...patch } : r));
	update({ rows });
};
const removeRow = (i: number) => update({ rows: form.value.rows.filter((_, j) => j !== i) });
const addRow = () => {
	const used = new Set(form.value.rows.map(r => r.field));
	const field = RULE_FIELDS.find(f => !used.has(f) && (f !== 'label' || props.labelsAvailable)) ?? (props.labelsAvailable ? 'label' : 'tag');
	update({ rows: [...form.value.rows, newRow(field)] });
};

/** Examples of values (data, the same in every language). */
const EXAMPLES: Partial<Record<RuleField, string>> = {
	tag: 'ci', label: 'lab-*', client_id: 'web-01', name: 'web-*', hostname: 'web-*.example.com',
	os_family: 'linux*', os: '*ubuntu*', os_kernel: 'linux', os_arch: 'amd64', ipv4: '10.0.*',
	ipv6: 'fd00:*', address: '203.0.113.*', version: '1.*', client_auth_id: 'ci-*',
};
const placeholderFor = (field: RuleField) => {
	const example = EXAMPLES[field];
	if (example) return t('e.g. {example}, then Enter', { example });
	return t('{example}, then Enter', { example: field === 'connection_state' ? 'connected' : '' });
};
</script>

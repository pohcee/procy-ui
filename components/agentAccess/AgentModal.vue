<!-- Create or edit an agent: an AI agent's identity, with its own limits. The name can't change after creation. -->
<template>
	<SettingsDialog
		v-model="open"
		:title="editing ? t('Edit {name}', { name: form.name }) : t('New agent')"
		:submit-text="editing ? t('Save') : t('Create')"
		:submit-disabled="saving || !!Object.keys(problems).length"
		@submit="save"
	>
		<div class="st-field">
			<label
				class="st-label"
				for="agent-name"
			>{{ t('Name') }}</label>
			<input
				id="agent-name"
				v-model="form.name"
				class="st-ctl font-mono"
				:class="{ 'st-invalid': touched && problems.name }"
				type="text"
				autocomplete="off"
				:readonly="editing"
				aria-describedby="agent-name-help"
				@blur="touched = true"
			>
			<p
				id="agent-name-help"
				class="st-help"
			>
				{{ editing ? t('The name can’t be changed.') : t('Lowercase letters, digits and -. It can’t be changed later.') }}
			</p>
			<p
				v-if="touched && problems.name"
				class="st-error"
			>
				{{ problems.name }}
			</p>
		</div>
		<div class="st-field">
			<label
				class="st-label"
				for="agent-description"
			>{{ t('Description') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
			<input
				id="agent-description"
				v-model="form.description"
				class="st-ctl"
				type="text"
				autocomplete="off"
			>
		</div>
		<div class="st-grid2">
			<div class="st-field">
				<label
					class="st-label"
					for="agent-rate"
				>{{ t('Calls per minute') }}</label>
				<input
					id="agent-rate"
					v-model.number="form.rate_per_minute"
					class="st-ctl"
					:class="{ 'st-invalid': problems.rate_per_minute }"
					type="number"
					min="1"
					:max="MAX_RATE_PER_MINUTE"
				>
				<p
					v-if="problems.rate_per_minute"
					class="st-error"
				>
					{{ problems.rate_per_minute }}
				</p>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					for="agent-concurrent"
				>{{ t('Calls at once') }}</label>
				<input
					id="agent-concurrent"
					v-model.number="form.max_concurrent"
					class="st-ctl"
					:class="{ 'st-invalid': problems.max_concurrent }"
					type="number"
					min="1"
					:max="MAX_MAX_CONCURRENT"
				>
				<p
					v-if="problems.max_concurrent"
					class="st-error"
				>
					{{ problems.max_concurrent }}
				</p>
			</div>
		</div>
		<label class="flex items-start gap-3 text-sm text-app-text">
			<input
				v-model="form.enabled"
				type="checkbox"
				class="st-check mt-0.5"
			>
			<span>
				{{ t('Enabled') }}
				<span class="block text-xs text-app-text-3">{{ t('A disabled agent can’t call any tool.') }}</span>
			</span>
		</label>
		<p
			v-if="error"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
		</p>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { agentProblems, MAX_MAX_CONCURRENT, MAX_RATE_PER_MINUTE, newAgentForm, type Agent, type AgentForm } from '~/utils/agentAccess';
import { t } from '~/utils/i18n';

const emit = defineEmits<{ (e: 'saved', agent: Agent): void }>();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const open = ref(false);
const saving = ref(false);
const touched = ref(false);
const error = ref('');
const editingId = ref('');
const editing = computed(() => !!editingId.value);
const form = ref<AgentForm>(newAgentForm());
const problems = computed(() => agentProblems(form.value));

const openForCreate = () => {
	editingId.value = '';
	form.value = newAgentForm();
	touched.value = false;
	error.value = '';
	open.value = true;
};

const openForEdit = (a: Agent) => {
	editingId.value = a.id;
	form.value = { name: a.name, description: a.description, enabled: a.enabled, rate_per_minute: a.rate_per_minute, max_concurrent: a.max_concurrent };
	touched.value = false;
	error.value = '';
	open.value = true;
};

const save = async () => {
	touched.value = true;
	if (Object.keys(problems.value).length) return;
	saving.value = true;
	error.value = '';
	try {
		const agent = editing.value
			? await $api.agentAccess.saveAgent(editingId.value, form.value)
			: await $api.agentAccess.createAgent(form.value);
		snackbar.add({ type: 'success', text: editing.value ? t('Agent saved') : t('Agent created') });
		open.value = false;
		emit('saved', agent);
	}
	catch (e) {
		error.value = t('Couldn’t save the agent: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		saving.value = false;
	}
};

defineExpose({ openForCreate, openForEdit });
</script>

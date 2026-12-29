<!-- The agents: AI agents' identities, each with its own tokens and limits. -->
<template>
	<div class="flex flex-col gap-3">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="text-[13px] text-app-text-3">
				{{ t('An agent sees only the tools published to it, with its own tokens and limits.') }}
			</p>
			<AppButton
				size="sm"
				@click="agentModal?.openForCreate()"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add agent') }}
			</AppButton>
		</div>
		<p
			v-if="error"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg px-3 py-2 text-sm text-app-danger"
		>
			{{ error }}
		</p>
		<AppCard flush>
			<p
				v-if="loading && !agents.length"
				class="px-4 py-10 text-center text-sm text-app-text-3"
				role="status"
			>
				{{ t('Loading agents…') }}
			</p>
			<div
				v-else-if="!agents.length"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
			>
				<Bot
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					{{ t('No agents yet') }}
				</p>
				<p class="text-[13px] text-app-text-3">
					{{ t('Add one for each AI agent or client you connect, so each has its own token and limits.') }}
				</p>
			</div>
			<ul
				v-else
				v-list-scroll
				class="divide-y divide-app-border-subtle"
			>
				<li
					v-for="a in agents"
					:key="a.id"
					class="flex items-start gap-3 px-4 py-3"
				>
					<div class="min-w-0 flex-1">
						<p class="flex flex-wrap items-center gap-2">
							<span class="truncate font-mono text-sm font-medium text-app-text">{{ a.name }}</span>
							<span
								v-if="!a.enabled"
								class="st-chip"
							>{{ t('Disabled') }}</span>
						</p>
						<p
							v-if="a.description"
							class="mt-0.5 line-clamp-2 text-[13px] text-app-text-3"
						>
							{{ a.description }}
						</p>
						<p class="mt-0.5 text-xs text-app-text-3">
							{{ tn('{n} calls per minute', '{n} calls per minute', a.rate_per_minute) }} · {{ t('{n} at once', { n: a.max_concurrent }) }} · {{ toolCount(a.id) }}
						</p>
					</div>
					<AppButton
						variant="secondary"
						size="sm"
						@click="tokensModal?.openFor(a)"
					>
						<KeyRound
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Tokens') }}
					</AppButton>
					<SettingsRowActions
						:items="rowActions(a)"
						:label="t('Actions for {name}', { name: a.name })"
					/>
				</li>
			</ul>
		</AppCard>

		<AgentModal
			ref="agentModal"
			@saved="emit('changed')"
		/>
		<AgentTokensModal ref="tokensModal" />
		<Modal
			v-model="deleteOpen"
			:title="t('Delete agent?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('Delete {name}? Its tokens stop working.')">
					<template #name>
						<span class="font-mono font-semibold text-app-text">{{ deleting?.name }}</span>
					</template>
				</AppRich>
			</p>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import { Bot, KeyRound, Pencil, Plus, Trash2 } from 'lucide-vue-next';
import AgentModal from '~/components/agentAccess/AgentModal.vue';
import AgentTokensModal from '~/components/agentAccess/AgentTokensModal.vue';
import type { Agent, Tool } from '~/utils/agentAccess';
import { t, tn } from '~/utils/i18n';

const props = defineProps<{ agents: Agent[]; tools: Tool[]; loading: boolean; error: string }>();
const emit = defineEmits<{ (e: 'changed'): void }>();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const agentModal = ref<InstanceType<typeof AgentModal> | null>(null);
const tokensModal = ref<InstanceType<typeof AgentTokensModal> | null>(null);
const deleteOpen = ref(false);
const deleting = ref<Agent | null>(null);

const toolCount = (id: string) => {
	const n = props.tools.filter(tool => tool.agent_ids.includes(id)).length;
	return tn('{n} tool', '{n} tools', n);
};

const confirmDelete = async () => {
	if (!deleting.value) return;
	try {
		await $api.agentAccess.deleteAgent(deleting.value.id);
		snackbar.add({ type: 'success', text: t('Agent deleted') });
		deleteOpen.value = false;
		emit('changed');
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t delete the agent: {error}', { error: apiErrorMessage(e) }) });
	}
};

const rowActions = (a: Agent) => [
	{ label: t('Edit'), icon: Pencil, action: () => agentModal.value?.openForEdit(a) },
	{ label: t('Delete'), icon: Trash2, danger: true, action: () => {
		deleting.value = a;
		deleteOpen.value = true;
	} },
];
</script>

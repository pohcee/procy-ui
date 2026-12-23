<!--
	AI agent access (administrators): the switch that stops all agents, agents with their tokens and limits, the tools
	published to them, their recent calls, and how to connect a client.
-->
<template>
	<SettingsLayout
		heading="AI agents"
		description="Let AI agents call the tools you publish, on the devices you pick, and nothing else."
	>
		<p
			v-if="!profileReady || (isAdmin && !access.loaded.value)"
			class="py-10 text-center text-sm text-app-text-3"
			role="status"
		>
			Loading…
		</p>
		<div
			v-else-if="!isAdmin"
			class="rounded-xl border border-app-border bg-app-surface px-6 py-12 text-center text-sm text-app-text-3"
		>
			Only administrators manage AI agents.
		</div>
		<div
			v-else-if="!access.available.value"
			class="rounded-xl border border-app-border bg-app-surface px-6 py-12 text-center text-sm text-app-text-3"
		>
			This server doesn’t have AI agent access.
		</div>
		<template v-else>
			<!-- The switch -->
			<section
				:class="[
					'flex flex-wrap items-center gap-4 rounded-xl border p-5',
					enabled ? 'border-app-border bg-app-surface' : 'border-app-border bg-app-surface-2',
				]"
				aria-labelledby="agents-switch-label"
			>
				<div class="min-w-0 flex-1">
					<p
						id="agents-switch-label"
						class="text-[15px] font-semibold text-app-text"
					>
						{{ enabled ? 'Agents can call tools' : 'Agents are stopped' }}
					</p>
					<p
						id="agents-switch-help"
						class="mt-0.5 text-[13px] text-app-text-3"
					>
						<template v-if="enabled">
							Stopping all agents cuts their running calls on every server within seconds.
						</template>
						<template v-else>
							No agent can call a tool. Turn it on when the tools and agents below are ready.
						</template>
						{{ lastChange }}
					</p>
					<p
						v-if="switchError"
						role="alert"
						class="st-error mt-1"
					>
						{{ switchError }}
					</p>
				</div>
				<AppButton
					v-if="enabled"
					variant="danger"
					:disabled="switching"
					@click="confirmStop = true"
				>
					<OctagonX
						class="h-4 w-4"
						aria-hidden="true"
					/>
					Stop all agents
				</AppButton>
				<button
					type="button"
					role="switch"
					:aria-checked="enabled"
					aria-labelledby="agents-switch-label"
					aria-describedby="agents-switch-help"
					:disabled="switching"
					:class="[
						'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50',
						enabled ? 'bg-app-accent' : 'bg-app-border-strong',
					]"
					@click="enabled ? (confirmStop = true) : setEnabled(true)"
				>
					<span
						:class="['inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform', enabled ? 'translate-x-[22px]' : 'translate-x-0.5']"
						aria-hidden="true"
					/>
				</button>
			</section>
			<Modal
				v-model="confirmStop"
				title="Stop all agents?"
				ok-text="Stop all agents"
				cancel-text="Cancel"
				:show-cancel="true"
				:ok-disabled="switching"
				@ok="stop"
			>
				<p class="text-sm text-app-text-2">
					Every agent’s running calls are cut on every server within seconds, and no agent can call a tool until you
					turn this back on. A script already running on a device isn’t stopped there; it runs to its time limit.
				</p>
			</Modal>

			<!-- Tabs -->
			<div
				role="tablist"
				aria-label="AI agents"
				class="flex gap-1 overflow-x-auto border-b border-app-border"
			>
				<button
					v-for="t in TABS"
					:id="`agents-tab-${t.id}`"
					:key="t.id"
					type="button"
					role="tab"
					:aria-selected="tab === t.id"
					:aria-controls="`agents-panel-${t.id}`"
					:class="[
						'-mb-px h-11 shrink-0 border-b-2 px-3.5 text-sm transition-colors',
						tab === t.id ? 'border-app-accent font-semibold text-app-text' : 'border-transparent font-medium text-app-text-3 hover:text-app-text',
					]"
					@click="tab = t.id"
				>
					{{ t.label }}
				</button>
			</div>
			<div
				:id="`agents-panel-${tab}`"
				role="tabpanel"
				:aria-labelledby="`agents-tab-${tab}`"
			>
				<AgentsPanel
					v-if="tab === 'agents'"
					:agents="agents"
					:tools="tools"
					:loading="loading"
					:error="error"
					@changed="loadLists"
				/>
				<ToolsPanel
					v-else-if="tab === 'tools'"
					:agents="agents"
					:tools="tools"
					:loading="loading"
					:error="error"
					@changed="loadLists"
				/>
				<ActivityPanel
					v-else-if="tab === 'activity'"
					:agents="agents"
					:tools="tools"
				/>
				<ConnectPanel v-else />
			</div>
		</template>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { OctagonX } from 'lucide-vue-next';
import ActivityPanel from '~/components/agentAccess/ActivityPanel.vue';
import AgentsPanel from '~/components/agentAccess/AgentsPanel.vue';
import ConnectPanel from '~/components/agentAccess/ConnectPanel.vue';
import ToolsPanel from '~/components/agentAccess/ToolsPanel.vue';
import type { Agent, Tool } from '~/utils/agentAccess';

useHead({ title: 'AI agents' });

type TabId = 'agents' | 'tools' | 'activity' | 'connect';
const TABS: { id: TabId; label: string }[] = [
	{ id: 'agents', label: 'Agents' },
	{ id: 'tools', label: 'Tools' },
	{ id: 'activity', label: 'Activity' },
	{ id: 'connect', label: 'Connect' },
];

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { isAdmin, profileReady } = useIsAdmin();
const access = useAgentAccess();

/** The tab is in the address (?tab=tools), so it can be linked and survives a reload. */
const tab = computed<TabId>({
	get: () => (TABS.some(t => t.id === route.query.tab) ? route.query.tab as TabId : 'agents'),
	set: (id) => {
		void router.replace({ query: { ...route.query, tab: id === 'agents' ? undefined : id } });
	},
});

const enabled = computed(() => access.settings.value?.enabled === true);
const lastChange = computed(() => {
	const s = access.settings.value;
	if (!s?.updated_by) return '';
	return `Last changed by ${s.updated_by}${s.updated_at ? `, ${new Date(s.updated_at).toLocaleString()}` : ''}.`;
});
const switching = ref(false);
const switchError = ref('');
const confirmStop = ref(false);

const setEnabled = async (on: boolean) => {
	switching.value = true;
	switchError.value = '';
	try {
		access.setSettings(await $api.agentAccess.saveSettings(on));
		snackbar.add({ type: 'success', text: on ? 'Agents can call tools' : 'All agents stopped' });
	}
	catch (e) {
		switchError.value = `Couldn’t change it: ${apiErrorMessage(e)}`;
	}
	finally {
		switching.value = false;
	}
};

const stop = async () => {
	await setEnabled(false);
	confirmStop.value = false;
};

const agents = ref<Agent[]>([]);
const tools = ref<Tool[]>([]);
const loading = ref(false);
const error = ref('');

const loadLists = async () => {
	if (!access.available.value) return;
	loading.value = true;
	error.value = '';
	try {
		[agents.value, tools.value] = await Promise.all([$api.agentAccess.agents(), $api.agentAccess.tools()]);
	}
	catch (e) {
		error.value = `Couldn’t load agents and tools: ${apiErrorMessage(e)}`;
	}
	finally {
		loading.value = false;
	}
};

// Fresh settings on every visit: another administrator may have stopped the agents.
onMounted(async () => {
	await access.refresh();
	await loadLists();
});
watch(() => access.available.value, (a) => {
	if (a) void loadLists();
});
</script>

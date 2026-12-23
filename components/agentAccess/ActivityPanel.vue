<!-- Recent calls of agents, with filters. A call that waits for approval links to its access request. -->
<template>
	<div class="flex flex-col gap-3">
		<div class="flex flex-wrap items-end gap-3">
			<div class="st-field min-w-[150px] flex-1">
				<label
					class="st-label"
					for="calls-agent"
				>Agent</label>
				<select
					id="calls-agent"
					v-model="filter.agent_id"
					class="st-ctl"
				>
					<option value="">
						All agents
					</option>
					<option
						v-for="a in agents"
						:key="a.id"
						:value="a.id"
					>
						{{ a.name }}
					</option>
				</select>
			</div>
			<div class="st-field min-w-[150px] flex-1">
				<label
					class="st-label"
					for="calls-tool"
				>Tool</label>
				<select
					id="calls-tool"
					v-model="filter.tool_id"
					class="st-ctl"
				>
					<option value="">
						All tools
					</option>
					<option
						v-for="t in tools"
						:key="t.id"
						:value="t.id"
					>
						{{ t.name }}
					</option>
				</select>
			</div>
			<div class="st-field min-w-[150px] flex-1">
				<label
					class="st-label"
					for="calls-state"
				>State</label>
				<select
					id="calls-state"
					v-model="filter.state"
					class="st-ctl"
				>
					<option value="">
						Any state
					</option>
					<option
						v-for="s in CALL_STATES"
						:key="s"
						:value="s"
					>
						{{ callStateLabel(s).label }}
					</option>
				</select>
			</div>
			<AppButton
				variant="secondary"
				:disabled="loading"
				@click="load"
			>
				Refresh
			</AppButton>
		</div>

		<p
			v-if="error"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg px-3 py-2 text-sm text-app-danger"
		>
			Couldn’t load the activity: {{ error }}
		</p>
		<AppCard flush>
			<p
				v-if="loading && !calls"
				class="px-4 py-10 text-center text-sm text-app-text-3"
				role="status"
			>
				Loading calls…
			</p>
			<p
				v-else-if="!calls?.length"
				class="px-4 py-10 text-center text-sm text-app-text-3"
			>
				No calls{{ filtered ? ' match' : ' yet' }}.
			</p>
			<div
				v-else
				class="overflow-x-auto"
			>
				<table class="st-table">
					<thead>
						<tr>
							<th scope="col">
								When
							</th>
							<th scope="col">
								Agent
							</th>
							<th scope="col">
								Tool
							</th>
							<th scope="col">
								Device
							</th>
							<th scope="col">
								State
							</th>
							<th scope="col">
								Details
							</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="c in calls"
							:key="c.id"
						>
							<td class="whitespace-nowrap text-[13px] text-app-text-2">
								{{ when(c.created_at) }}
							</td>
							<td class="font-mono text-[13px]">
								{{ c.agent_name || c.agent_id }}
							</td>
							<td class="font-mono text-[13px]">
								{{ c.tool_name || c.tool_id }}
							</td>
							<td class="text-[13px]">
								{{ c.client_name || c.client_id }}
							</td>
							<td>
								<NuxtLink
									v-if="c.state === 'waiting' && c.request_id"
									:to="`/access-requests/${encodeURIComponent(c.request_id)}`"
									:class="['inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold underline-offset-2 hover:underline', toneClass(c.state)]"
								>{{ callStateLabel(c.state).label }}</NuxtLink>
								<span
									v-else
									:class="['inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold', toneClass(c.state)]"
								>{{ callStateLabel(c.state).label }}</span>
							</td>
							<td class="max-w-[360px] text-[13px] text-app-text-2">
								<span
									v-if="callOutcomeText(c.outcome)"
									class="block"
								>{{ callOutcomeText(c.outcome) }}</span>
								<code
									v-if="Object.keys(c.params).length"
									class="block truncate font-mono text-xs text-app-text-3"
									:title="JSON.stringify(c.params)"
								>{{ JSON.stringify(c.params) }}</code>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</AppCard>
	</div>
</template>

<script setup lang="ts">
import { CALL_STATES, callOutcomeText, callStateLabel, type Agent, type AgentCall, type CallState, type Tool } from '~/utils/agentAccess';

defineProps<{ agents: Agent[]; tools: Tool[] }>();
const { $api } = useNuxtApp();

const LIMIT = 200;
const filter = reactive({ agent_id: '', tool_id: '', state: '' });
const filtered = computed(() => !!(filter.agent_id || filter.tool_id || filter.state));
const calls = ref<AgentCall[] | null>(null);
const loading = ref(false);
const error = ref('');

const when = (iso: string) => (iso ? new Date(iso).toLocaleString() : '');

const toneClass = (s: CallState) => ({
	pending: 'bg-app-warn-bg text-app-warn',
	active: 'bg-app-ok-bg text-app-ok',
	ok: 'bg-app-ok-bg text-app-ok',
	muted: 'bg-app-chip text-app-text-3',
	danger: 'bg-app-danger-bg text-app-danger',
}[callStateLabel(s).tone]);

const load = async () => {
	loading.value = true;
	error.value = '';
	try {
		calls.value = await $api.agentAccess.calls({ ...filter, limit: LIMIT });
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		loading.value = false;
	}
};

watch(filter, load);
onMounted(load);
</script>

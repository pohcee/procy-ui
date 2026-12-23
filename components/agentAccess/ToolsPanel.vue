<!-- The published tools. -->
<template>
	<div class="flex flex-col gap-3">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="text-[13px] text-app-text-3">
				Publish only what you would let an agent do unattended. Agents see nothing else.
			</p>
			<AppButton
				size="sm"
				@click="editor?.openForCreate()"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				Add tool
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
				v-if="loading && !tools.length"
				class="px-4 py-10 text-center text-sm text-app-text-3"
				role="status"
			>
				Loading tools…
			</p>
			<div
				v-else-if="!tools.length"
				class="flex flex-col items-center gap-2 px-4 py-12 text-center"
			>
				<Wrench
					class="h-8 w-8 text-app-text-4"
					aria-hidden="true"
				/>
				<p class="text-sm font-medium text-app-text">
					No tools yet
				</p>
				<p class="text-[13px] text-app-text-3">
					A tool is a script or HTTP requests to one service, on devices you pick, for agents you pick.
				</p>
			</div>
			<ul
				v-else
				class="divide-y divide-app-border-subtle"
			>
				<li
					v-for="t in tools"
					:key="t.id"
					class="flex items-start gap-3 px-4 py-3"
				>
					<div class="min-w-0 flex-1">
						<p class="flex flex-wrap items-center gap-2">
							<span class="truncate font-mono text-sm font-medium text-app-text">{{ t.name }}</span>
							<span class="st-chip">{{ t.kind === 'http' ? 'HTTP' : 'Script' }}</span>
							<span
								v-if="!t.enabled"
								class="st-chip"
							>Disabled</span>
							<span
								v-if="t.approval === 'never'"
								class="inline-block rounded-md bg-app-danger-bg px-2 py-0.5 text-xs font-medium text-app-danger"
							>No approval</span>
						</p>
						<p
							v-if="t.title || t.description"
							class="mt-0.5 line-clamp-2 text-[13px] text-app-text-3"
						>
							{{ t.title || t.description }}
						</p>
						<p class="mt-0.5 text-xs text-app-text-3">
							{{ summary(t) }}
						</p>
					</div>
					<SettingsRowActions
						:items="rowActions(t)"
						:label="`Actions for ${t.name}`"
					/>
				</li>
			</ul>
		</AppCard>

		<ToolEditor
			ref="editor"
			:agents="agents"
			@saved="emit('changed')"
		/>
		<Modal
			v-model="deleteOpen"
			title="Delete tool?"
			ok-text="Delete"
			cancel-text="Cancel"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				Delete <span class="font-mono font-semibold text-app-text">{{ deleting?.name }}</span>? Agents can’t call it any
				more.
			</p>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import { Pencil, Plus, Trash2, Wrench } from 'lucide-vue-next';
import ToolEditor from '~/components/agentAccess/ToolEditor.vue';
import type { Agent, Tool } from '~/utils/agentAccess';

const props = defineProps<{ agents: Agent[]; tools: Tool[]; loading: boolean; error: string }>();
const emit = defineEmits<{ (e: 'changed'): void }>();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const editor = ref<InstanceType<typeof ToolEditor> | null>(null);
const deleteOpen = ref(false);
const deleting = ref<Tool | null>(null);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const APPROVAL: Record<Tool['approval'], string> = { always: 'approval for every call', writes: 'approval for writes', never: 'no approval' };

const summary = (t: Tool) => {
	const agentNames = t.agent_ids.map(id => props.agents.find(a => a.id === id)?.name).filter(Boolean);
	const target = t.kind === 'http' && t.http ? `${t.http.tls ? 'https' : 'http'}://${t.http.host}:${t.http.port} · ${t.http.methods.join(', ')}` : `version ${t.script?.version ?? '?'}`;
	return [
		target,
		plural(t.client_ids.length, 'device', 'devices'),
		agentNames.length ? `for ${agentNames.join(', ')}` : 'no agent',
		APPROVAL[t.approval],
	].join(' · ');
};

const confirmDelete = async () => {
	if (!deleting.value) return;
	try {
		await $api.agentAccess.deleteTool(deleting.value.id);
		snackbar.add({ type: 'success', text: 'Tool deleted' });
		deleteOpen.value = false;
		emit('changed');
	}
	catch (e) {
		snackbar.add({ type: 'error', text: `Couldn’t delete the tool: ${apiErrorMessage(e)}` });
	}
};

const rowActions = (t: Tool) => [
	{ label: 'Edit', icon: Pencil, action: () => editor.value?.openForEdit(t) },
	{ label: 'Delete', icon: Trash2, danger: true, action: () => {
		deleting.value = t;
		deleteOpen.value = true;
	} },
];
</script>

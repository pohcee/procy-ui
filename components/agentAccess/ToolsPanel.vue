<!-- The published tools. -->
<template>
	<div class="flex flex-col gap-3">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="text-[13px] text-app-text-3">
				{{ t('Publish only what you would let an agent do unattended. Agents see nothing else.') }}
			</p>
			<AppButton
				size="sm"
				@click="editor?.openForCreate()"
			>
				<Plus
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Add tool') }}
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
				{{ t('Loading tools…') }}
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
					{{ t('No tools yet') }}
				</p>
				<p class="text-[13px] text-app-text-3">
					{{ t('A tool is a script or HTTP requests to one service, on devices you pick, for agents you pick.') }}
				</p>
			</div>
			<ul
				v-else
				v-list-scroll
				class="divide-y divide-app-border-subtle"
			>
				<li
					v-for="tl in tools"
					:key="tl.id"
					class="flex items-start gap-3 px-4 py-3"
				>
					<div class="min-w-0 flex-1">
						<p class="flex flex-wrap items-center gap-2">
							<span class="truncate font-mono text-sm font-medium text-app-text">{{ tl.name }}</span>
							<span class="st-chip">{{ tl.kind === 'http' ? 'HTTP' : t('Script') }}</span>
							<span
								v-if="!tl.enabled"
								class="st-chip"
							>{{ tc('tool', 'Disabled') }}</span>
							<span
								v-if="tl.approval === 'never'"
								class="inline-block rounded-md bg-app-danger-bg px-2 py-0.5 text-xs font-medium text-app-danger"
							>{{ t('No approval') }}</span>
						</p>
						<p
							v-if="tl.title || tl.description"
							class="mt-0.5 line-clamp-2 text-[13px] text-app-text-3"
						>
							{{ tl.title || tl.description }}
						</p>
						<p class="mt-0.5 text-xs text-app-text-3">
							{{ summary(tl) }}
						</p>
					</div>
					<SettingsRowActions
						:items="rowActions(tl)"
						:label="t('Actions for {name}', { name: tl.name })"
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
			:title="t('Delete tool?')"
			:ok-text="t('Delete')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirmDelete"
		>
			<p class="text-sm text-app-text-2">
				<AppRich :text="t('Delete {name}? Agents can’t call it any more.')">
					<template #name>
						<span class="font-mono font-semibold text-app-text">{{ deleting?.name }}</span>
					</template>
				</AppRich>
			</p>
		</Modal>
	</div>
</template>

<script setup lang="ts">
import { Pencil, Plus, Trash2, Wrench } from 'lucide-vue-next';
import ToolEditor from '~/components/agentAccess/ToolEditor.vue';
import type { Agent, Tool } from '~/utils/agentAccess';
import { t, tc, tn } from '~/utils/i18n';

const props = defineProps<{ agents: Agent[]; tools: Tool[]; loading: boolean; error: string }>();
const emit = defineEmits<{ (e: 'changed'): void }>();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const editor = ref<InstanceType<typeof ToolEditor> | null>(null);
const deleteOpen = ref(false);
const deleting = ref<Tool | null>(null);

const approvalText = (a: Tool['approval']): string => ({
	always: () => t('approval for every call'),
	writes: () => t('approval for writes'),
	never: () => t('no approval'),
}[a])();

const summary = (tool: Tool) => {
	const agentNames = tool.agent_ids.map(id => props.agents.find(a => a.id === id)?.name).filter(Boolean);
	const target = tool.kind === 'http' && tool.http
		? `${tool.http.tls ? 'https' : 'http'}://${tool.http.host}:${tool.http.port} · ${tool.http.methods.join(', ')}`
		: t('version {version}', { version: String(tool.script?.version ?? '?') });
	return [
		target,
		tn('{n} device', '{n} devices', tool.client_ids.length),
		agentNames.length ? t('for {agents}', { agents: agentNames.join(', ') }) : t('no agent'),
		approvalText(tool.approval),
	].join(' · ');
};

const confirmDelete = async () => {
	if (!deleting.value) return;
	try {
		await $api.agentAccess.deleteTool(deleting.value.id);
		snackbar.add({ type: 'success', text: t('Tool deleted') });
		deleteOpen.value = false;
		emit('changed');
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t delete the tool: {error}', { error: apiErrorMessage(e) }) });
	}
};

const rowActions = (tool: Tool) => [
	{ label: t('Edit'), icon: Pencil, action: () => editor.value?.openForEdit(tool) },
	{ label: t('Delete'), icon: Trash2, danger: true, action: () => {
		deleting.value = tool;
		deleteOpen.value = true;
	} },
];
</script>

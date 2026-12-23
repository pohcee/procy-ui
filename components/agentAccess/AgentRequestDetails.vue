<!--
	What the approver of an AI agent's access request is shown beyond its reason: the call, its arguments, and the exact
	body of an HTTP request, as plain text with control and invisible formatting characters written out (<U+202E>).
-->
<template>
	<AppCard
		v-if="details || error"
		title="What the agent asks to run"
	>
		<p
			v-if="error"
			role="alert"
			class="text-sm text-app-danger"
		>
			{{ error }}
		</p>
		<div
			v-else-if="details"
			class="flex flex-col gap-3 text-sm text-app-text-2"
		>
			<p v-if="details.purpose === 'window'">
				Agent <strong class="text-app-text">{{ details.agent || 'unknown' }}</strong> asks for time to use its tools that
				need no approval of their own on this device. Now: {{ details.summary }}.
			</p>
			<p v-else>
				Agent <strong class="text-app-text">{{ details.agent || 'unknown' }}</strong> asks to run
				<strong class="text-app-text">{{ details.tool || 'a tool' }}</strong> once: {{ details.summary }}.
			</p>
			<dl
				v-if="paramRows.length"
				class="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1"
			>
				<template
					v-for="row in paramRows"
					:key="row.name"
				>
					<dt class="font-mono text-[13px] text-app-text-3">
						{{ row.name }}
					</dt>
					<dd class="break-all font-mono text-[13px] text-app-text">
						{{ row.value }}
					</dd>
				</template>
			</dl>
			<p
				v-if="details.hidden.length"
				class="text-[13px]"
			>
				Hidden: {{ details.hidden.join(', ') }}. The agent chose these values; they are sensitive, so Procy doesn’t show
				them.
			</p>
			<div v-if="details.body_bytes > 0">
				<p class="mb-1 text-[13px]">
					The body ({{ details.body_bytes }} bytes{{ details.content_type ? `, ${details.content_type}` : '' }}), exactly as
					it would be sent. Characters that don’t show are written as <code class="font-mono">&lt;U+XXXX&gt;</code>.
				</p>
				<pre
					v-if="details.body"
					class="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-[10px] border border-app-border bg-app-surface-2 p-3 font-mono text-[13px] text-app-text"
				>{{ details.body }}</pre>
				<p
					v-else
					class="text-[13px] text-app-text-3"
				>
					Procy no longer keeps the body: the call ran, was refused, or waited more than a day.
				</p>
			</div>
		</div>
	</AppCard>
</template>

<script setup lang="ts">
import type { AgentRequestDetails } from '~/utils/agentAccess';

const props = defineProps<{ requestId: string }>();
const { $api } = useNuxtApp();
const details = ref<AgentRequestDetails | null>(null);
const error = ref('');

const paramRows = computed(() => Object.entries(details.value?.params ?? {})
	.filter(([name]) => !details.value?.hidden.includes(name))
	.map(([name, value]) => ({ name, value: typeof value === 'string' ? value : JSON.stringify(value) })));

watch(() => props.requestId, async (id) => {
	details.value = null;
	error.value = '';
	try {
		details.value = await $api.agentAccess.requestDetails(id);
	}
	catch (e) {
		error.value = `Couldn’t load what the agent asks to run: ${apiErrorMessage(e)}. Don’t approve without it.`;
	}
}, { immediate: true });
</script>

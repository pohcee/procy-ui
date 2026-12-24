<!--
	What the approver of an AI agent's access request is shown beyond its reason: the call, every argument whole, and the
	exact body of an HTTP request, as plain text with control and invisible formatting characters written out (<U+202E>)
	and characters outside ASCII marked. A sensitive value is shown only by its length. It tells the page (loaded) what
	approving needs: the details' hash, or why there is none.
-->
<template>
	<section
		:aria-labelledby="`${uid}-title`"
		class="rounded-[10px] border border-app-border bg-app-surface-2 p-3 sm:p-4"
	>
		<h4
			:id="`${uid}-title`"
			class="mb-2 text-sm font-semibold text-app-text"
		>
			{{ t('What the agent asks to run') }}
		</h4>
		<p
			v-if="loading"
			class="text-sm text-app-text-3"
			role="status"
		>
			{{ t('Loading the details…') }}
		</p>
		<p
			v-else-if="error || !details"
			role="alert"
			class="text-sm text-app-danger"
		>
			{{ error || t('Procy has no details of this request.') }} {{ t('Don’t approve without them.') }}
		</p>
		<div
			v-else
			class="flex flex-col gap-3 text-sm text-app-text-2"
		>
			<p v-if="details.purpose === 'window'">
				<AppRich :text="t('Agent {agent} asks for time to use its tools that need no approval of their own on this device. Now: {summary}.')">
					<template #agent>
						<strong class="text-app-text">{{ details.agent || t('unknown') }}</strong>
					</template>
					<template #summary>
						<span>{{ details.summary }}</span>
					</template>
				</AppRich>
			</p>
			<p v-else>
				<AppRich :text="details.tool ? t('Agent {agent} asks to run {tool} once, with exactly these arguments.') : t('Agent {agent} asks to run a tool once, with exactly these arguments.')">
					<template #agent>
						<strong class="text-app-text">{{ details.agent || t('unknown') }}</strong>
					</template>
					<template #tool>
						<strong class="text-app-text">{{ details.tool }}</strong>
					</template>
				</AppRich>
			</p>
			<p
				v-if="details.cleared"
				class="text-[13px] text-app-text-3"
			>
				{{ t('Procy no longer keeps the arguments and the body: the request was decided, ended or expired.') }}
			</p>
			<dl
				v-else-if="details.args.length"
				class="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1"
			>
				<template
					v-for="arg in details.args"
					:key="arg.name"
				>
					<dt class="font-mono text-[13px] text-app-text-3">
						{{ arg.name }}
					</dt>
					<dd
						v-if="arg.hidden"
						class="text-[13px] italic text-app-text-2"
					>
						{{ tn('hidden: a sensitive value the agent chose, {n} characters', 'hidden: a sensitive value the agent chose, {n} characters', arg.characters) }}
					</dd>
					<dd
						v-else
						class="whitespace-pre-wrap break-all font-mono text-[13px] text-app-text"
					>
						<AgentMarkedText :text="arg.value" />
					</dd>
				</template>
			</dl>
			<div v-if="details.body_bytes > 0 && !details.cleared">
				<p class="mb-1 text-[13px]">
					{{ details.content_type
						? tn('The body ({n} bytes, {type}), exactly as it would be sent.', 'The body ({n} bytes, {type}), exactly as it would be sent.', details.body_bytes, { type: details.content_type })
						: tn('The body ({n} bytes), exactly as it would be sent.', 'The body ({n} bytes), exactly as it would be sent.', details.body_bytes) }}
				</p>
				<pre class="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-[10px] border border-app-border bg-app-surface p-3 font-mono text-[13px] text-app-text"><AgentMarkedText :text="details.body" /></pre>
			</div>
			<p
				v-if="!details.cleared && (details.args.length || details.body_bytes > 0)"
				class="text-[13px] text-app-text-3"
			>
				<AppRich :text="t('Characters that don’t show are written as {written}; a {start} the agent wrote shows as {escaped}. Characters outside ASCII are {marked}: a look-alike letter can hide in them.')">
					<template #written>
						<code class="font-mono">&lt;U+XXXX&gt;</code>
					</template>
					<template #start>
						<code class="font-mono">&lt;U+</code>
					</template>
					<template #escaped>
						<code class="font-mono">&lt;U+003C&gt;U+</code>
					</template>
					<template #marked>
						<mark class="rounded-sm bg-app-warn-bg px-0.5 text-app-warn">{{ tc('characters outside ASCII are …', 'marked') }}</mark>
					</template>
				</AppRich>
			</p>
		</div>
	</section>
</template>

<script setup lang="ts">
import AgentMarkedText from '~/components/agentAccess/AgentMarkedText.vue';
import type { AgentRequestDetails } from '~/utils/agentAccess';
import { t, tc, tn } from '~/utils/i18n';

const props = defineProps<{ requestId: string }>();
const emit = defineEmits<{ (e: 'loaded', details: AgentRequestDetails | null, error: string): void }>();
const uid = useId();
const { $api } = useNuxtApp();
const details = ref<AgentRequestDetails | null>(null);
const error = ref('');
const loading = ref(false);

const load = async (id: string) => {
	details.value = null;
	error.value = '';
	loading.value = true;
	emit('loaded', null, '');
	try {
		details.value = await $api.agentAccess.requestDetails(id);
	}
	catch (e) {
		error.value = t('Couldn’t load what the agent asks to run: {error}.', { error: apiErrorMessage(e) });
	}
	finally {
		loading.value = false;
	}
	emit('loaded', details.value, error.value || (details.value ? '' : 'no details'));
};

watch(() => props.requestId, load, { immediate: true });

defineExpose({ reload: () => load(props.requestId) });
</script>

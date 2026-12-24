<!-- How to connect an AI client: the MCP endpoint, setup for common clients, and what risk remains. -->
<template>
	<div class="flex flex-col gap-4">
		<AppCard
			:title="t('Endpoint')"
			:description="t('Give AI clients this address and an agent’s token (Tokens, on the Agents tab).')"
		>
			<p
				v-if="error"
				role="alert"
				class="st-error"
			>
				{{ t('Couldn’t load the endpoint: {error}', { error }) }}
			</p>
			<p
				v-else-if="!url"
				class="text-sm text-app-text-3"
				role="status"
			>
				{{ t('Loading…') }}
			</p>
			<CopyBlock
				v-else
				:text="url"
				:label="t('MCP endpoint')"
			/>
		</AppCard>

		<AppCard
			v-if="url"
			:title="t('Set up a client')"
			:description="t('Replace <token> with the agent’s token.')"
		>
			<div class="flex flex-col gap-5">
				<section class="flex flex-col gap-2">
					<h4 class="text-sm font-semibold text-app-text">
						Claude Code
					</h4>
					<CopyBlock
						:text="claudeCodeSnippet(url)"
						:label="t('Command')"
					/>
				</section>
				<section class="flex flex-col gap-2">
					<h4 class="text-sm font-semibold text-app-text">
						Claude (claude.ai, Desktop, Cowork)
					</h4>
					<ol class="list-decimal space-y-1 pl-5 text-sm text-app-text-2">
						<li>{{ t('Open Settings → Connectors → Add custom connector.') }}</li>
						<li>{{ t('Enter the endpoint above as the URL.') }}</li>
						<li>
							<AppRich :text="t('Under request headers, add {header} with the value {value}.')">
								<template #header>
									<code class="font-mono">Authorization</code>
								</template>
								<template #value>
									<code class="font-mono">Bearer &lt;token&gt;</code>
								</template>
							</AppRich>
						</li>
					</ol>
				</section>
				<section class="flex flex-col gap-2">
					<h4 class="text-sm font-semibold text-app-text">
						VS Code
					</h4>
					<p class="text-[13px] text-app-text-3">
						<AppRich :text="t('In {file}. VS Code asks for the token and stores it.')">
							<template #file>
								<code class="font-mono">.vscode/mcp.json</code>
							</template>
						</AppRich>
					</p>
					<CopyBlock
						:text="vscodeSnippet(url)"
						label="mcp.json"
					/>
				</section>
				<section class="flex flex-col gap-2">
					<h4 class="text-sm font-semibold text-app-text">
						Cursor
					</h4>
					<p class="text-[13px] text-app-text-3">
						<AppRich :text="t('In {file}.')">
							<template #file>
								<code class="font-mono">~/.cursor/mcp.json</code>
							</template>
						</AppRich>
					</p>
					<CopyBlock
						:text="cursorSnippet(url)"
						label="Cursor mcp.json"
					/>
				</section>
			</div>
		</AppCard>

		<AppCard :title="t('What risk remains')">
			<ul class="list-disc space-y-1.5 pl-5 text-sm text-app-text-2">
				<li>{{ t('An agent can be tricked by what it reads: a web page, a file, a tool’s output.') }}</li>
				<li>{{ t('Publish only what you would let it do unattended.') }}</li>
				<li>
					{{ t('Approvals are the guard for risky tools: before a call runs, a person sees the tool, the device, the arguments and an HTTP request’s exact body. Sensitive values stay hidden from them, and what a script does with its arguments is up to the script.') }}
				</li>
				<li>{{ t('Sensitive values still reach the device: they are in its job history and its process list while it runs.') }}</li>
				<li>{{ t('Outputs are marked as untrusted data, but each client decides what to do with that.') }}</li>
				<li>{{ t('Stopping an agent doesn’t stop a script already running on a device; it runs to its time limit.') }}</li>
			</ul>
		</AppCard>
	</div>
</template>

<script setup lang="ts">
import CopyBlock from '~/components/agentAccess/CopyBlock.vue';
import { claudeCodeSnippet, cursorSnippet, vscodeSnippet } from '~/utils/agentAccess';
import { t } from '~/utils/i18n';

const { $api } = useNuxtApp();
const url = ref('');
const error = ref('');

onMounted(async () => {
	try {
		url.value = await $api.agentAccess.endpoint();
		if (!url.value) error.value = t('the server sent no address');
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
});
</script>

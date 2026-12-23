<!-- How to connect an AI client: the MCP endpoint, setup for common clients, and what risk remains. -->
<template>
	<div class="flex flex-col gap-4">
		<AppCard
			title="Endpoint"
			description="Give AI clients this address and an agent’s token (Tokens, on the Agents tab)."
		>
			<p
				v-if="error"
				role="alert"
				class="st-error"
			>
				Couldn’t load the endpoint: {{ error }}
			</p>
			<p
				v-else-if="!url"
				class="text-sm text-app-text-3"
				role="status"
			>
				Loading…
			</p>
			<CopyBlock
				v-else
				:text="url"
				label="MCP endpoint"
			/>
		</AppCard>

		<AppCard
			v-if="url"
			title="Set up a client"
			description="Replace <token> with the agent’s token."
		>
			<div class="flex flex-col gap-5">
				<section class="flex flex-col gap-2">
					<h4 class="text-sm font-semibold text-app-text">
						Claude Code
					</h4>
					<CopyBlock
						:text="claudeCodeSnippet(url)"
						label="Command"
					/>
				</section>
				<section class="flex flex-col gap-2">
					<h4 class="text-sm font-semibold text-app-text">
						Claude (claude.ai, Desktop, Cowork)
					</h4>
					<ol class="list-decimal space-y-1 pl-5 text-sm text-app-text-2">
						<li>Open Settings → Connectors → Add custom connector.</li>
						<li>Enter the endpoint above as the URL.</li>
						<li>
							Under request headers, add <code class="font-mono">Authorization</code> with the value
							<code class="font-mono">Bearer &lt;token&gt;</code>.
						</li>
					</ol>
				</section>
				<section class="flex flex-col gap-2">
					<h4 class="text-sm font-semibold text-app-text">
						VS Code
					</h4>
					<p class="text-[13px] text-app-text-3">
						In <code class="font-mono">.vscode/mcp.json</code>. VS Code asks for the token and stores it.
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
						In <code class="font-mono">~/.cursor/mcp.json</code>.
					</p>
					<CopyBlock
						:text="cursorSnippet(url)"
						label="Cursor mcp.json"
					/>
				</section>
			</div>
		</AppCard>

		<AppCard title="What risk remains">
			<ul class="list-disc space-y-1.5 pl-5 text-sm text-app-text-2">
				<li>An agent can be tricked by what it reads: a web page, a file, a tool’s output.</li>
				<li>Publish only what you would let it do unattended.</li>
				<li>
					Approvals are the guard for risky tools: before a call runs, a person sees the tool, the device, the arguments
					and an HTTP request’s exact body. Sensitive values stay hidden from them, and what a script does with its
					arguments is up to the script.
				</li>
				<li>Sensitive values still reach the device: they are in its job history and its process list while it runs.</li>
				<li>Outputs are marked as untrusted data, but each client decides what to do with that.</li>
				<li>Stopping an agent doesn’t stop a script already running on a device; it runs to its time limit.</li>
			</ul>
		</AppCard>
	</div>
</template>

<script setup lang="ts">
import CopyBlock from '~/components/agentAccess/CopyBlock.vue';
import { claudeCodeSnippet, cursorSnippet, vscodeSnippet } from '~/utils/agentAccess';

const { $api } = useNuxtApp();
const url = ref('');
const error = ref('');

onMounted(async () => {
	try {
		url.value = await $api.agentAccess.endpoint();
		if (!url.value) error.value = 'the server sent no address';
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
});
</script>

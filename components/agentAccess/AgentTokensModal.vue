<!-- An agent's tokens: list, create (the token is shown once), delete. -->
<template>
	<Modal
		v-model="open"
		:title="agent ? `Tokens of ${agent.name}` : 'Tokens'"
		ok-text="Done"
		@ok="open = false"
	>
		<div class="flex flex-col gap-4">
			<template v-if="created">
				<div class="flex items-start gap-3 rounded-[10px] border border-app-border bg-app-warn-row p-3.5 text-[13px] text-app-text-2">
					<TriangleAlert
						class="mt-px h-[18px] w-[18px] shrink-0 text-app-warn"
						aria-hidden="true"
					/>
					<div>
						<strong class="font-semibold text-app-text">Copy this token now.</strong>
						You won’t be able to see it again. It works only for this agent’s tools, as
						<code class="font-mono">Authorization: Bearer &lt;token&gt;</code>.
					</div>
				</div>
				<CopyBlock
					:text="created"
					label="Token"
				/>
				<div>
					<AppButton
						variant="secondary"
						size="sm"
						@click="created = ''"
					>
						I’ve copied it
					</AppButton>
				</div>
			</template>

			<form
				v-else
				class="flex flex-wrap items-end gap-3"
				@submit.prevent="create"
			>
				<div class="st-field min-w-[160px] flex-1">
					<label
						class="st-label"
						for="agent-token-name"
					>New token</label>
					<input
						id="agent-token-name"
						v-model="name"
						class="st-ctl"
						type="text"
						autocomplete="off"
						placeholder="Where it’s used, e.g. laptop"
					>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						for="agent-token-expires"
					>Expires <span class="font-normal text-app-text-3">(optional)</span></label>
					<input
						id="agent-token-expires"
						v-model="expiresOn"
						class="st-ctl"
						type="date"
					>
				</div>
				<AppButton
					type="submit"
					:disabled="!name.trim() || creating"
				>
					Create token
				</AppButton>
			</form>

			<p
				v-if="error"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				{{ error }}
			</p>

			<p
				v-if="loading && !tokens.length"
				class="py-4 text-center text-sm text-app-text-3"
				role="status"
			>
				Loading tokens…
			</p>
			<p
				v-else-if="!tokens.length"
				class="py-4 text-center text-sm text-app-text-3"
			>
				No tokens yet. The agent needs one to connect.
			</p>
			<ul
				v-else
				class="divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
			>
				<li
					v-for="t in tokens"
					:key="t.id"
					class="flex items-center gap-3 px-3 py-2.5"
				>
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm font-medium text-app-text">
							{{ t.name || t.id }}
						</p>
						<p class="text-xs text-app-text-3">
							Created {{ when(t.created_at) }}<template v-if="t.created_by">
								by {{ t.created_by }}
							</template>
							· {{ t.expires_at ? `expires ${when(t.expires_at)}` : 'never expires' }}
							· {{ t.last_used_at ? `last used ${when(t.last_used_at)}` : 'never used' }}
						</p>
					</div>
					<template v-if="confirming === t.id">
						<span class="text-xs text-app-text-2">Agents using it can’t connect any more.</span>
						<AppButton
							variant="secondary"
							size="sm"
							@click="confirming = ''"
						>
							Keep
						</AppButton>
						<AppButton
							variant="danger"
							size="sm"
							@click="remove(t)"
						>
							Delete
						</AppButton>
					</template>
					<AppButton
						v-else
						variant="danger"
						size="sm"
						:aria-label="`Delete token ${t.name || t.id}`"
						@click="confirming = t.id"
					>
						Delete
					</AppButton>
				</li>
			</ul>
		</div>
	</Modal>
</template>

<script setup lang="ts">
import { TriangleAlert } from 'lucide-vue-next';
import CopyBlock from '~/components/agentAccess/CopyBlock.vue';
import { tokenBody, type Agent, type AgentToken } from '~/utils/agentAccess';

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const open = ref(false);
const agent = ref<Agent | null>(null);
const tokens = ref<AgentToken[]>([]);
const loading = ref(false);
const creating = ref(false);
const error = ref('');
const name = ref('');
const expiresOn = ref('');
const created = ref('');
/** The token whose Delete was clicked once. */
const confirming = ref('');

const when = (iso: string) => (iso ? new Date(iso).toLocaleString() : '');

const load = async () => {
	if (!agent.value) return;
	loading.value = true;
	try {
		tokens.value = await $api.agentAccess.tokens(agent.value.id);
	}
	catch (e) {
		error.value = `Couldn’t load the tokens: ${apiErrorMessage(e)}`;
	}
	finally {
		loading.value = false;
	}
};

const openFor = (a: Agent) => {
	agent.value = a;
	tokens.value = [];
	name.value = '';
	expiresOn.value = '';
	created.value = '';
	error.value = '';
	open.value = true;
	void load();
};

const create = async () => {
	if (!agent.value || !name.value.trim()) return;
	creating.value = true;
	error.value = '';
	try {
		const t = await $api.agentAccess.createToken(agent.value.id, tokenBody(name.value, expiresOn.value));
		created.value = t.token ?? '';
		name.value = '';
		expiresOn.value = '';
		await load();
	}
	catch (e) {
		error.value = `Couldn’t create the token: ${apiErrorMessage(e)}`;
	}
	finally {
		creating.value = false;
	}
};

const remove = async (t: AgentToken) => {
	if (!agent.value) return;
	confirming.value = '';
	error.value = '';
	try {
		await $api.agentAccess.deleteToken(agent.value.id, t.id);
		snackbar.add({ type: 'success', text: 'Token deleted' });
		await load();
	}
	catch (e) {
		error.value = `Couldn’t delete the token: ${apiErrorMessage(e)}`;
	}
};

// The token is shown only while the dialog is open.
watch(open, (o) => {
	if (!o) created.value = '';
});

defineExpose({ openFor });
</script>

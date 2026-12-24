<!-- An agent's tokens: list, create (the token is shown once), delete. -->
<template>
	<Modal
		v-model="open"
		:title="agent ? t('Tokens of {agent}', { agent: agent.name }) : t('Tokens')"
		:ok-text="t('Done')"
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
						<strong class="font-semibold text-app-text">{{ t('Copy this token now.') }}</strong>{{ ' ' }}<AppRich :text="t('You won’t be able to see it again. It works only for this agent’s tools, as {header}.')">
							<template #header>
								<code class="font-mono">Authorization: Bearer &lt;token&gt;</code>
							</template>
						</AppRich>
					</div>
				</div>
				<CopyBlock
					:text="created"
					:label="t('Token')"
				/>
				<div>
					<AppButton
						variant="secondary"
						size="sm"
						@click="created = ''"
					>
						{{ t('I’ve copied it') }}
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
					>{{ t('New token') }}</label>
					<input
						id="agent-token-name"
						v-model="name"
						class="st-ctl"
						type="text"
						autocomplete="off"
						:placeholder="t('Where it’s used, e.g. laptop')"
					>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						for="agent-token-expires"
					>{{ t('Expires') }} <span class="font-normal text-app-text-3">{{ t('(optional)') }}</span></label>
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
					{{ t('Create token') }}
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
				{{ t('Loading tokens…') }}
			</p>
			<p
				v-else-if="!tokens.length"
				class="py-4 text-center text-sm text-app-text-3"
			>
				{{ t('No tokens yet. The agent needs one to connect.') }}
			</p>
			<ul
				v-else
				class="divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
			>
				<li
					v-for="tk in tokens"
					:key="tk.id"
					class="flex items-center gap-3 px-3 py-2.5"
				>
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm font-medium text-app-text">
							{{ tk.name || tk.id }}
						</p>
						<p class="text-xs text-app-text-3">
							{{ tokenLine(tk) }}
						</p>
					</div>
					<template v-if="confirming === tk.id">
						<span class="text-xs text-app-text-2">{{ t('Agents using it can’t connect any more.') }}</span>
						<AppButton
							variant="secondary"
							size="sm"
							@click="confirming = ''"
						>
							{{ t('Keep') }}
						</AppButton>
						<AppButton
							variant="danger"
							size="sm"
							@click="remove(tk)"
						>
							{{ t('Delete') }}
						</AppButton>
					</template>
					<AppButton
						v-else
						variant="danger"
						size="sm"
						:aria-label="t('Delete token {name}', { name: tk.name || tk.id })"
						@click="confirming = tk.id"
					>
						{{ t('Delete') }}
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
import { intlLocale, t } from '~/utils/i18n';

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

const when = (iso: string) => (iso ? new Date(iso).toLocaleString(intlLocale()) : '');

/** "Created … by … · expires … · last used …" */
const tokenLine = (tk: AgentToken): string => [
	tk.created_by ? t('Created {when} by {who}', { when: when(tk.created_at), who: tk.created_by }) : t('Created {when}', { when: when(tk.created_at) }),
	tk.expires_at ? t('expires {when}', { when: when(tk.expires_at) }) : t('never expires'),
	tk.last_used_at ? t('last used {when}', { when: when(tk.last_used_at) }) : t('never used'),
].join(' · ');

const load = async () => {
	if (!agent.value) return;
	loading.value = true;
	try {
		tokens.value = await $api.agentAccess.tokens(agent.value.id);
	}
	catch (e) {
		error.value = t('Couldn’t load the tokens: {error}', { error: apiErrorMessage(e) });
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
		const token = await $api.agentAccess.createToken(agent.value.id, tokenBody(name.value, expiresOn.value));
		created.value = token.token ?? '';
		name.value = '';
		expiresOn.value = '';
		await load();
	}
	catch (e) {
		error.value = t('Couldn’t create the token: {error}', { error: apiErrorMessage(e) });
	}
	finally {
		creating.value = false;
	}
};

const remove = async (tk: AgentToken) => {
	if (!agent.value) return;
	confirming.value = '';
	error.value = '';
	try {
		await $api.agentAccess.deleteToken(agent.value.id, tk.id);
		snackbar.add({ type: 'success', text: t('Token deleted') });
		await load();
	}
	catch (e) {
		error.value = t('Couldn’t delete the token: {error}', { error: apiErrorMessage(e) });
	}
};

// The token is shown only while the dialog is open.
watch(open, (o) => {
	if (!o) created.value = '';
});

defineExpose({ openFor });
</script>

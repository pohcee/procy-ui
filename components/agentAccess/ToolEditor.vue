<!--
	Publish a tool: a script at a pinned version, or HTTP requests to one service, on devices picked one by one, for the
	agents picked. What an agent may do is decided by this tool alone.
-->
<template>
	<SettingsDialog
		v-model="open"
		wide
		:title="editingId ? `Edit ${original?.name ?? 'tool'}` : 'New tool'"
		:submit-text="editingId ? 'Save' : 'Publish'"
		:submit-disabled="saving"
		@submit="save"
	>
		<fieldset
			v-if="!editingId"
			class="st-field"
		>
			<legend class="st-label mb-1.5">
				Kind
			</legend>
			<div class="flex flex-wrap gap-2">
				<label
					v-for="k in KINDS"
					:key="k.value"
					:class="[
						'flex min-w-[200px] flex-1 cursor-pointer items-start gap-3 rounded-[10px] border p-3 text-sm',
						tool.kind === k.value ? 'border-app-accent bg-app-raised' : 'border-app-border hover:bg-app-hover',
					]"
				>
					<input
						type="radio"
						name="tool-kind"
						class="st-check mt-0.5"
						:checked="tool.kind === k.value"
						@change="tool = setToolKind(tool, k.value)"
					>
					<span>
						<span class="font-medium text-app-text">{{ k.label }}</span>
						<span class="block text-xs text-app-text-3">{{ k.help }}</span>
					</span>
				</label>
			</div>
		</fieldset>

		<div class="st-grid2">
			<div class="st-field">
				<label
					class="st-label"
					for="tool-name"
				>Name</label>
				<input
					id="tool-name"
					v-model="tool.name"
					class="st-ctl font-mono"
					:class="{ 'st-invalid': shown.name }"
					type="text"
					autocomplete="off"
					placeholder="restart_web"
				>
				<p
					v-if="shown.name"
					class="st-error"
				>
					{{ shown.name }}
				</p>
			</div>
			<div class="st-field">
				<label
					class="st-label"
					for="tool-title"
				>Title <span class="font-normal text-app-text-3">(optional)</span></label>
				<input
					id="tool-title"
					v-model="tool.title"
					class="st-ctl"
					type="text"
					autocomplete="off"
				>
			</div>
		</div>
		<div class="st-field">
			<label
				class="st-label"
				for="tool-description"
			>Description</label>
			<textarea
				id="tool-description"
				v-model="tool.description"
				class="st-ctl !font-sans"
				rows="3"
				aria-describedby="tool-description-help"
			/>
			<p
				id="tool-description-help"
				class="st-help"
			>
				The agent reads this to decide when to use the tool. Say what it does and when to use it.
			</p>
		</div>
		<label class="flex items-center gap-3 text-sm text-app-text">
			<input
				v-model="tool.enabled"
				type="checkbox"
				class="st-check"
			>
			Enabled
		</label>

		<!-- Script -->
		<section
			v-if="tool.kind === 'script' && tool.script"
			class="flex flex-col gap-4"
			aria-labelledby="tool-script-title"
		>
			<h4
				id="tool-script-title"
				class="st-group-title"
			>
				Script
			</h4>
			<div class="st-grid2">
				<div class="st-field">
					<label
						class="st-label"
						for="tool-entry"
					>Library entry</label>
					<select
						id="tool-entry"
						:value="tool.script.entry_id"
						class="st-ctl"
						:class="{ 'st-invalid': shown.script && !tool.script.entry_id }"
						@change="pickEntry(($event.target as HTMLSelectElement).value)"
					>
						<option
							value=""
							disabled
						>
							{{ entriesLoading ? 'Loading…' : 'Pick a script' }}
						</option>
						<option
							v-if="tool.script.entry_id && !entry"
							:value="tool.script.entry_id"
						>
							{{ entriesLoading ? tool.script.entry_id : `${tool.script.entry_id} (gone)` }}
						</option>
						<option
							v-for="e in entries"
							:key="e.id"
							:value="e.id"
						>
							{{ e.name }}
						</option>
					</select>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						for="tool-version"
					>Version</label>
					<select
						id="tool-version"
						v-model.number="tool.script.version"
						class="st-ctl"
						:disabled="!tool.script.entry_id"
					>
						<option
							v-if="!versions.some(v => v.version === tool.script?.version)"
							:value="tool.script.version"
						>
							{{ tool.script.version ? `Version ${tool.script.version}` : '—' }}
						</option>
						<option
							v-for="v in versions"
							:key="v.version"
							:value="v.version"
						>
							Version {{ v.version }}{{ v.version === entry?.activeVersion ? ' (current)' : '' }}{{ v.message ? ` · ${v.message}` : '' }}
						</option>
					</select>
					<p class="st-help">
						Agents run this version. Later edits of the script change nothing until you pick the newer version here.
					</p>
				</div>
			</div>
			<p
				v-if="shown.script"
				class="st-error"
			>
				{{ shown.script }}
			</p>
			<p
				v-if="entriesError"
				class="st-error"
				role="alert"
			>
				{{ entriesError }}
			</p>
			<p
				v-if="tool.script.entry_id && !entriesLoading && !entriesError && !entry"
				role="alert"
				class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
			>
				The published script is gone. Calls of this tool fail until you pick another one.
			</p>
			<div
				v-if="entry && newerVersion(entry.activeVersion, tool.script.version)"
				class="flex flex-wrap items-center gap-3 rounded-[10px] border border-app-border bg-app-warn-row p-3 text-[13px] text-app-text-2"
				role="status"
			>
				<span class="min-w-0 flex-1">
					A newer version of this script exists. Agents keep running version {{ tool.script.version }} until you
					publish the newer one.
				</span>
				<AppButton
					variant="secondary"
					size="sm"
					@click="tool.script.version = entry.activeVersion"
				>
					Use version {{ entry.activeVersion }}
				</AppButton>
			</div>
			<p
				v-if="rootOn.length"
				role="status"
				class="rounded-[10px] border border-app-border bg-app-warn-row p-3 text-[13px] text-app-text-2"
			>
				Version {{ tool.script.version }} runs as root or administrator on {{ rootOn.join(', ') }}: an agent’s call can
				do anything the script does with those rights.
			</p>
			<ParamsEditor v-model="tool.script.params" />
		</section>

		<!-- HTTP -->
		<section
			v-if="tool.kind === 'http' && tool.http"
			class="flex flex-col gap-4"
			aria-labelledby="tool-http-title"
		>
			<h4
				id="tool-http-title"
				class="st-group-title"
			>
				Service
			</h4>
			<p class="st-help -mt-2">
				The service as the device sees it, e.g. 127.0.0.1 and its port. Requests go through the device; no port is
				opened.
			</p>
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
				<div class="st-field">
					<label
						class="st-label"
						for="tool-host"
					>Address</label>
					<input
						id="tool-host"
						v-model="tool.http.host"
						class="st-ctl font-mono"
						:class="{ 'st-invalid': shown.host }"
						type="text"
						autocomplete="off"
						placeholder="127.0.0.1"
					>
					<p
						v-if="shown.host"
						class="st-error"
					>
						{{ shown.host }}
					</p>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						for="tool-port"
					>Port</label>
					<input
						id="tool-port"
						v-model.number="tool.http.port"
						class="st-ctl"
						:class="{ 'st-invalid': shown.port }"
						type="number"
						min="1"
						max="65535"
					>
					<p
						v-if="shown.port"
						class="st-error"
					>
						{{ shown.port }}
					</p>
				</div>
			</div>
			<label class="flex items-center gap-3 text-sm text-app-text">
				<input
					v-model="tool.http.tls"
					type="checkbox"
					class="st-check"
				>
				HTTPS
			</label>
			<div
				v-if="tool.http.tls"
				class="flex flex-col gap-3 border-l-2 border-app-border pl-4"
			>
				<div class="st-field">
					<label
						class="st-label"
						for="tool-sni"
					>Server name <span class="font-normal text-app-text-3">(optional)</span></label>
					<input
						id="tool-sni"
						v-model="tool.http.tls_server_name"
						class="st-ctl font-mono"
						type="text"
						autocomplete="off"
					>
					<p class="st-help">
						The name in the service’s certificate, when it isn’t the address.
					</p>
				</div>
				<label class="flex items-start gap-3 text-sm text-app-text">
					<input
						v-model="tool.http.tls_skip_verify"
						type="checkbox"
						class="st-check mt-0.5"
					>
					<span>
						Don’t check the certificate
						<span class="block text-xs text-app-text-3">Only for a service with a self-signed certificate.</span>
					</span>
				</label>
			</div>

			<fieldset class="st-field">
				<legend class="st-label mb-1.5">
					Methods
				</legend>
				<div class="flex flex-wrap gap-x-5 gap-y-2">
					<label
						v-for="m in HTTP_METHODS"
						:key="m"
						class="flex items-center gap-2 font-mono text-sm text-app-text"
					>
						<input
							type="checkbox"
							class="st-check"
							:checked="tool.http.methods.includes(m)"
							@change="toggleMethod(m)"
						>
						{{ m }}
					</label>
				</div>
				<p
					v-if="writes.length"
					class="mt-1 rounded-[10px] border border-app-border bg-app-warn-row p-3 text-[13px] text-app-text-2"
					role="status"
				>
					{{ writes.join(', ') }} can change things on the service.
				</p>
				<p
					v-if="shown.methods"
					class="st-error"
				>
					{{ shown.methods }}
				</p>
			</fieldset>

			<fieldset class="st-field">
				<legend class="st-label mb-1.5">
					Path prefixes
				</legend>
				<p class="st-help -mt-0.5 mb-1">
					The agent may request only paths under these. /api allows /api and /api/x, not /apix. Use / for every path.
				</p>
				<div
					v-for="(_, i) in tool.http.path_prefixes"
					:key="i"
					class="flex items-center gap-2"
				>
					<input
						v-model="tool.http.path_prefixes[i]"
						class="st-ctl font-mono"
						:class="{ 'st-invalid': tool.http.path_prefixes[i] && pathPrefixProblem(tool.http.path_prefixes[i]!.trim()) }"
						type="text"
						autocomplete="off"
						placeholder="/api"
						:aria-label="`Path prefix ${i + 1}`"
					>
					<AppButton
						variant="ghost"
						size="sm"
						:aria-label="`Remove path prefix ${i + 1}`"
						@click="tool.http.path_prefixes.splice(i, 1)"
					>
						<X
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</AppButton>
				</div>
				<div>
					<AppButton
						variant="secondary"
						size="sm"
						@click="tool.http.path_prefixes.push('')"
					>
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
						Add prefix
					</AppButton>
				</div>
				<p
					v-if="shown.path_prefixes"
					class="st-error"
				>
					{{ shown.path_prefixes }}
				</p>
			</fieldset>

			<div class="st-grid2">
				<div class="st-field">
					<label
						class="st-label"
						for="tool-max-bytes"
					>Longest answer (bytes)</label>
					<input
						id="tool-max-bytes"
						v-model.number="tool.http.max_response_bytes"
						class="st-ctl"
						:class="{ 'st-invalid': shown.max_response_bytes }"
						type="number"
						min="1"
						:max="MAX_RESPONSE_BYTES"
					>
					<p
						v-if="shown.max_response_bytes"
						class="st-error"
					>
						{{ shown.max_response_bytes }}
					</p>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						for="tool-timeout"
					>Time limit (seconds)</label>
					<input
						id="tool-timeout"
						v-model.number="tool.http.timeout_sec"
						class="st-ctl"
						:class="{ 'st-invalid': shown.timeout_sec }"
						type="number"
						min="1"
						:max="MAX_HTTP_TIMEOUT_SEC"
					>
					<p
						v-if="shown.timeout_sec"
						class="st-error"
					>
						{{ shown.timeout_sec }}
					</p>
				</div>
			</div>

			<fieldset class="st-field">
				<legend class="st-label mb-1.5">
					Headers from the vault <span class="font-normal text-app-text-3">(optional)</span>
				</legend>
				<p class="st-help -mt-0.5 mb-1">
					Sent with every request; the agent never sees the value. Keep such values in a vault group only
					administrators have.
				</p>
				<p
					v-if="vaultError"
					class="st-error"
					role="alert"
				>
					{{ vaultError }}
				</p>
				<div
					v-for="(h, i) in tool.http.secret_headers"
					:key="i"
					class="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_120px_1fr_auto]"
				>
					<div class="st-field">
						<label
							class="st-label"
							:for="`hdr-name-${i}`"
						>Header</label>
						<input
							:id="`hdr-name-${i}`"
							v-model="h.name"
							class="st-ctl font-mono"
							type="text"
							autocomplete="off"
							placeholder="Authorization"
						>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							:for="`hdr-prefix-${i}`"
						>Before the value</label>
						<input
							:id="`hdr-prefix-${i}`"
							v-model="h.prefix"
							class="st-ctl font-mono"
							type="text"
							autocomplete="off"
							placeholder="Bearer "
						>
					</div>
					<div class="st-field">
						<label
							class="st-label"
							:for="`hdr-vault-${i}`"
						>Vault value</label>
						<select
							:id="`hdr-vault-${i}`"
							v-model.number="h.vault_id"
							class="st-ctl"
						>
							<option
								:value="0"
								disabled
							>
								Pick a value
							</option>
							<option
								v-if="h.vault_id && !vaultKeys.some(k => k.id === h.vault_id)"
								:value="h.vault_id"
							>
								Value #{{ h.vault_id }}
							</option>
							<option
								v-for="k in vaultKeys"
								:key="k.id"
								:value="k.id"
							>
								{{ k.key }}{{ k.client_id ? ` (${k.client_id})` : '' }}
							</option>
						</select>
					</div>
					<AppButton
						variant="ghost"
						size="sm"
						class="mb-1"
						:aria-label="`Remove header ${h.name || i + 1}`"
						@click="tool.http.secret_headers.splice(i, 1)"
					>
						<X
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</AppButton>
				</div>
				<div>
					<AppButton
						variant="secondary"
						size="sm"
						@click="tool.http.secret_headers.push({ name: '', vault_id: 0, prefix: '' })"
					>
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
						Add header
					</AppButton>
				</div>
				<p
					v-if="shown.secret_headers"
					class="st-error"
				>
					{{ shown.secret_headers }}
				</p>
			</fieldset>
		</section>

		<!-- Approval -->
		<fieldset class="st-field">
			<legend class="st-group-title mb-2">
				Approval
			</legend>
			<label
				v-for="c in approvalChoices(tool.kind)"
				:key="c.value"
				class="flex cursor-pointer items-start gap-3 py-1 text-sm"
			>
				<input
					v-model="tool.approval"
					type="radio"
					name="tool-approval"
					class="st-check mt-0.5"
					:value="c.value"
				>
				<span>
					<span class="font-medium text-app-text">{{ c.label }}</span>
					<span class="block text-xs text-app-text-3">{{ c.help }}</span>
				</span>
			</label>
			<p
				v-if="approvalWarning"
				class="flex items-start gap-2 rounded-[10px] bg-app-danger-bg p-3 text-[13px] text-app-danger"
				role="alert"
			>
				<TriangleAlert
					class="mt-px h-4 w-4 shrink-0"
					aria-hidden="true"
				/>
				{{ approvalWarning }}
			</p>
			<p class="st-help">
				Approvals are asked on the Access requests page; nobody approves their own.
			</p>
		</fieldset>

		<!-- Devices and agents -->
		<DevicePicker v-model="tool.client_ids" />
		<p
			v-if="shown.client_ids"
			class="st-error -mt-2"
		>
			{{ shown.client_ids }}
		</p>

		<fieldset class="st-field">
			<legend class="st-label mb-1.5">
				Agents
			</legend>
			<p
				v-if="!agents.length"
				class="text-sm text-app-text-3"
			>
				No agents yet. Add one on the Agents tab; until then no agent sees this tool.
			</p>
			<div class="flex flex-wrap gap-x-5 gap-y-2">
				<label
					v-for="a in agents"
					:key="a.id"
					class="flex items-center gap-2 text-sm text-app-text"
				>
					<input
						type="checkbox"
						class="st-check"
						:checked="tool.agent_ids.includes(a.id)"
						@change="toggleAgent(a.id)"
					>
					<span class="font-mono">{{ a.name }}</span>
				</label>
			</div>
			<p
				v-if="agents.length && !tool.agent_ids.length"
				class="st-help"
			>
				No agent picked: no agent sees this tool.
			</p>
		</fieldset>

		<!-- What the agent sees -->
		<details
			v-if="editingId"
			class="rounded-[10px] border border-app-border"
			@toggle="onDefinitionToggle"
		>
			<summary class="cursor-pointer px-3 py-2.5 text-sm font-medium text-app-text">
				What the agent sees
				<span class="font-normal text-app-text-3">(as saved, version {{ original?.version }})</span>
			</summary>
			<div class="border-t border-app-border p-3">
				<p
					v-if="definitionError"
					class="st-error"
					role="alert"
				>
					{{ definitionError }}
				</p>
				<p
					v-else-if="definition === null"
					class="text-sm text-app-text-3"
					role="status"
				>
					Loading…
				</p>
				<pre
					v-else
					class="max-h-80 overflow-auto rounded-lg bg-app-surface-2 p-3 font-mono text-xs leading-relaxed text-app-text"
				>{{ definition }}</pre>
			</div>
		</details>

		<p
			v-if="error"
			role="alert"
			class="rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
		</p>
	</SettingsDialog>
</template>

<script setup lang="ts">
import { Plus, TriangleAlert, X } from 'lucide-vue-next';
import DevicePicker from '~/components/agentAccess/DevicePicker.vue';
import ParamsEditor from '~/components/agentAccess/ParamsEditor.vue';
import type { EntryVersion } from '~/types';
import type { LibraryEntry } from '~/composables/useRunLibrary';
import {
	approvalChoices, HTTP_METHODS, MAX_RESPONSE_BYTES, MAX_HTTP_TIMEOUT_SEC, newerVersion, newTool, pathPrefixProblem,
	setToolKind, sudoSystems, toolProblems, writeMethods, type Agent, type Tool, type ToolKind,
} from '~/utils/agentAccess';

defineProps<{ agents: Agent[] }>();
const emit = defineEmits<{ (e: 'saved', tool: Tool): void }>();
const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const library = useRunLibrary();

const KINDS: { value: ToolKind; label: string; help: string }[] = [
	{ value: 'script', label: 'Script', help: 'Runs a script from the library, at a version you pin.' },
	{ value: 'http', label: 'HTTP', help: 'Requests to one service behind the devices, limited to methods and paths.' },
];

const open = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref('');
const editingId = ref('');
const original = ref<Tool | null>(null);
const tool = ref<Tool>(newTool('script'));

const problems = computed(() => toolProblems(tool.value));
/** Problems show after the first try to save. */
const shown = computed(() => (tried.value ? problems.value : {}));
const writes = computed(() => writeMethods(tool.value.http?.methods ?? []));
const approvalWarning = computed(() => approvalChoices(tool.value.kind).find(c => c.value === tool.value.approval)?.warning ?? '');

// Library entries and their versions.
const entries = ref<LibraryEntry[]>([]);
const entriesLoading = ref(false);
const entriesError = ref('');
const versions = ref<EntryVersion[]>([]);
const entry = computed(() => entries.value.find(e => e.id === tool.value.script?.entry_id) ?? null);

const loadEntries = async () => {
	entriesLoading.value = true;
	entriesError.value = '';
	try {
		entries.value = (await library.listAll()).sort((a, b) => a.name.localeCompare(b.name));
	}
	catch (e) {
		entriesError.value = `Couldn’t load the script library: ${apiErrorMessage(e)}`;
	}
	finally {
		entriesLoading.value = false;
	}
};

const loadVersions = async (id: string) => {
	versions.value = [];
	if (!id) return;
	try {
		const list = (await $api.library.listVersions(id)).data ?? [];
		if (tool.value.script?.entry_id === id) versions.value = [...list].sort((a, b) => b.version - a.version);
	}
	catch {
		// The pinned version stays shown on its own.
	}
};

// Where the pinned version runs as root (is_sudo), from its content.
const pinnedContent = ref<EntryVersion | null>(null);
const rootOn = computed(() => sudoSystems(pinnedContent.value?.content?.implementations));
watch(() => [tool.value.script?.entry_id, tool.value.script?.version] as const, async ([id, version]) => {
	pinnedContent.value = null;
	if (!id || !version) return;
	try {
		const got = (await $api.library.getVersion(id, version)).data ?? null;
		if (tool.value.script?.entry_id === id && tool.value.script?.version === version) pinnedContent.value = got;
	}
	catch {
		// unknown: nothing said
	}
}, { immediate: true });

/** A newly picked entry starts at its current version. */
const pickEntry = (id: string) => {
	if (!tool.value.script) return;
	tool.value.script.entry_id = id;
	tool.value.script.version = entries.value.find(e => e.id === id)?.activeVersion ?? 0;
	void loadVersions(id);
};

// Vault keys, never values.
const vaultKeys = ref<{ id: number; key: string; client_id: string }[]>([]);
const vaultError = ref('');
const loadVault = async () => {
	vaultError.value = '';
	try {
		vaultKeys.value = ((await $api.vault.listItems()).data ?? [])
			.map(v => ({ id: v.id, key: v.key, client_id: v.client_id }))
			.sort((a, b) => a.key.localeCompare(b.key));
	}
	catch (e) {
		vaultError.value = `Couldn’t read the vault’s keys: ${apiErrorMessage(e)}`;
	}
};

watch(() => tool.value.kind, (kind) => {
	if (!open.value) return;
	if (kind === 'script' && !entries.value.length) void loadEntries();
	if (kind === 'http' && !vaultKeys.value.length) void loadVault();
});

// The definition as agents see it, loaded when the panel opens.
const definition = ref<string | null>(null);
const definitionError = ref('');
const onDefinitionToggle = async (e: Event) => {
	if (!(e.target as HTMLDetailsElement).open || definition.value !== null || !editingId.value) return;
	definitionError.value = '';
	try {
		definition.value = JSON.stringify(await $api.agentAccess.definition(editingId.value), null, 2);
	}
	catch (err) {
		definitionError.value = `Couldn’t load it: ${apiErrorMessage(err)}`;
	}
};

const toggleMethod = (m: string) => {
	const h = tool.value.http;
	if (!h) return;
	h.methods = h.methods.includes(m) ? h.methods.filter(x => x !== m) : [...h.methods, m];
};
const toggleAgent = (id: string) => {
	const ids = tool.value.agent_ids;
	tool.value.agent_ids = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
};

const start = (t: Tool, id: string) => {
	tool.value = t;
	editingId.value = id;
	tried.value = false;
	error.value = '';
	definition.value = null;
	definitionError.value = '';
	versions.value = [];
	open.value = true;
	if (t.kind === 'script') {
		void loadEntries();
		if (t.script?.entry_id) void loadVersions(t.script.entry_id);
	}
	else void loadVault();
};

const openForCreate = () => {
	original.value = null;
	const t = newTool('script');
	t.http = newTool('http').http;
	start(t, '');
};

const openForEdit = (t: Tool) => {
	original.value = t;
	start(structuredClone(toRaw(t)), t.id);
};

const save = async () => {
	tried.value = true;
	if (Object.keys(problems.value).length) {
		error.value = 'Some fields need attention.';
		return;
	}
	saving.value = true;
	error.value = '';
	try {
		const saved = editingId.value
			? await $api.agentAccess.saveTool(editingId.value, tool.value)
			: await $api.agentAccess.createTool(tool.value);
		snackbar.add({ type: 'success', text: editingId.value ? 'Tool saved' : 'Tool published' });
		open.value = false;
		emit('saved', saved);
	}
	catch (e) {
		error.value = `Couldn’t save the tool: ${apiErrorMessage(e)}`;
	}
	finally {
		saving.value = false;
	}
};

defineExpose({ openForCreate, openForEdit });
</script>

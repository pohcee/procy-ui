<template>
	<!--
		Recent tunnel connections across organizations (GET /operator/tunnel-activity), newest first, paginated.
		`org` or `node` fix the list to one organization or server; `filters` shows organization, server, status,
		source and person filters; `sync-query` keeps those filters in the page's URL (?org=…&node=…&status=…&source_ip=…&username=…).
	-->
	<AppCard
		flush
		:title="title"
		:description="description"
	>
		<template #actions>
			<NuxtLink
				v-if="fullListLink"
				:to="fullListLink"
				class="inline-flex h-9 items-center gap-1 rounded-[10px] px-2 text-[13px] font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
			>
				All connections
				<ChevronRight
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</NuxtLink>
			<AppButton
				variant="secondary"
				size="sm"
				:disabled="loading"
				aria-label="Reload connections"
				@click="load"
			>
				<RefreshCw
					:class="['h-4 w-4', loading ? 'animate-spin' : '']"
					aria-hidden="true"
				/>
			</AppButton>
		</template>

		<form
			v-if="filters"
			class="grid grid-cols-1 gap-3 border-b border-app-border p-4 sm:grid-cols-2 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]"
			:aria-label="`Filter ${title.toLowerCase()}`"
			@submit.prevent="apply"
			@focusin="loadRecent"
		>
			<OpField
				v-if="!org"
				label="Organization"
				:for-id="`${uid}-org`"
			>
				<OpCombobox
					:id="`${uid}-org`"
					v-model="draft.org"
					label="Organization"
					:options="orgChoices"
					placeholder="Any organization"
					:strict="orgChoices.length > 0"
				/>
			</OpField>
			<CustomThemedSelect
				v-if="!node"
				:id="`${uid}-node`"
				v-model="draft.node"
				label="Server"
				mono
				:options="[{ value: ANY, label: 'Any server' }, ...nodeChoices]"
			/>
			<CustomThemedSelect
				:id="`${uid}-status`"
				v-model="draft.status"
				label="Status"
				:options="STATUS_OPTIONS"
			/>
			<OpField
				label="Source IP"
				:for-id="`${uid}-source`"
			>
				<OpCombobox
					:id="`${uid}-source`"
					v-model="draft.sourceIp"
					label="Source IP"
					:options="sourceChoices"
					:loading="loadingRecent"
					mono
					placeholder="e.g. 203.0.113.7"
				/>
			</OpField>
			<OpField
				label="Person"
				:for-id="`${uid}-person`"
			>
				<OpCombobox
					:id="`${uid}-person`"
					v-model="draft.username"
					label="Person"
					:options="personChoices"
					:loading="loadingRecent"
					placeholder="Anyone"
				/>
			</OpField>
			<div class="flex items-end gap-2 sm:col-span-2 xl:col-span-1">
				<AppButton
					variant="secondary"
					class="flex-1 xl:flex-none"
					@click="clear"
				>
					Clear
				</AppButton>
				<AppButton
					type="submit"
					class="flex-1 xl:flex-none"
				>
					Apply
				</AppButton>
			</div>
		</form>

		<div
			v-if="error"
			role="alert"
			class="m-4 rounded-[10px] bg-app-danger-bg p-3 text-sm text-app-danger"
		>
			{{ error }}
		</div>
		<OpEmpty
			v-if="!page && !error"
			loading
			title="Loading connections…"
		/>
		<OpEmpty
			v-else-if="page && !page.rows.length"
			:icon="Waypoints"
			:title="narrowed ? 'No matching connections' : 'No tunnel connections yet'"
			:description="narrowed ? 'Try different filters, or clear them.' : emptyDescription"
		/>
		<template v-else-if="page">
			<ConnectionsTable
				:rows="page.rows"
				:page="pageNo"
				operator
				:hide-org="!!org"
				:hide-server="!!node"
				:now="now"
				:class="loading ? 'opacity-60' : ''"
				:caption="title"
			/>
			<OpPagination
				:page="pageNo"
				:per-page="perPage"
				:count="page.count"
				:shown="page.rows.length"
				@previous="setPage(pageNo - 1)"
				@next="setPage(pageNo + 1)"
			/>
		</template>
	</AppCard>
</template>

<script setup lang="ts">
import { useIntervalFn, useNow } from '@vueuse/core';
import { ChevronRight, RefreshCw, Waypoints } from 'lucide-vue-next';
import OpCombobox from '~/components/operate/OpCombobox.vue';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpField from '~/components/operate/OpField.vue';
import OpPagination from '~/components/operate/OpPagination.vue';
import ConnectionsTable from '~/components/tunnels/ConnectionsTable.vue';
import {
	parseOperatorActivityQuery, parseStatusList, type ConnectionPage, type OperatorActivityFilters,
} from '~/utils/tunnelActivity';
import { deviceSuggestions, toSuggestions } from '~/utils/suggest';

const props = withDefaults(defineProps<{
	title?: string;
	description?: string;
	/** Only this organization's connections. */
	org?: string;
	/** Only connections this server carried. */
	node?: string;
	perPage?: number;
	/** Show the filter form. */
	filters?: boolean;
	/** Keep the filters in the URL query. */
	syncQuery?: boolean;
	orgOptions?: { value: string; label: string }[];
	nodeOptions?: string[];
	/** A link to the full list (the Tunnel security page). */
	fullListLink?: string;
	emptyDescription?: string;
}>(), {
	title: 'Recent connections',
	description: 'Tunnel connections, newest first.',
	org: undefined,
	node: undefined,
	perPage: 25,
	filters: false,
	syncQuery: false,
	orgOptions: () => [],
	nodeOptions: () => [],
	fullListLink: undefined,
	emptyDescription: 'Connections to tunnels show here, allowed or turned away by the IP allow-list.',
});

const ANY = 'any';
const STATUS_OPTIONS = [
	{ value: ANY, label: 'Any status' },
	{ value: 'allowed', label: 'Allowed' },
	{ value: 'denied', label: 'Denied' },
	{ value: 'failed', label: 'Failed' },
	{ value: 'denied,failed', label: 'Denied or failed' },
];

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const uid = useId();
const now = useNow({ scheduler: cb => useIntervalFn(cb, 30_000) });

const initial = (): OperatorActivityFilters => (props.syncQuery
	? parseOperatorActivityQuery(route.query)
	: { org: '', node: '', clientId: '', status: [], state: '', sourceIp: '', username: '' });
const applied = ref<OperatorActivityFilters>(initial());
const pageNo = ref(0);

const toDraft = (f: OperatorActivityFilters) => ({
	org: f.org,
	node: f.node || ANY,
	status: f.status.length ? f.status.join(',') : ANY,
	sourceIp: f.sourceIp,
	username: f.username,
});
const draft = reactive(toDraft(applied.value));

const orgChoices = computed(() => {
	const list = props.orgOptions.map(o => ({ id: o.value, name: o.label }));
	return deviceSuggestions(applied.value.org ? [...list, { id: applied.value.org }] : list);
});
const nodeChoices = computed(() => {
	const ids = new Set(props.nodeOptions.filter(Boolean));
	if (applied.value.node) ids.add(applied.value.node);
	return [...ids].sort().map(id => ({ value: id, label: id }));
});

const narrowed = computed(() => {
	const f = applied.value;
	return !!((!props.org && f.org) || (!props.node && f.node) || f.status.length || f.sourceIp || f.username || f.clientId || f.state);
});

const page = ref<ConnectionPage | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

let seq = 0;
const load = async () => {
	const mine = ++seq;
	loading.value = true;
	error.value = null;
	try {
		const f = applied.value;
		const res = await $api.operator.tunnelActivity(
			{ ...f, org: props.org || f.org, node: props.node || f.node },
			{ limit: props.perPage, offset: pageNo.value * props.perPage },
		);
		if (mine === seq) page.value = res;
	}
	catch (e) {
		if (mine !== seq) return;
		page.value = null;
		error.value = `Couldn't load the connections: ${apiErrorMessage(e)}`;
	}
	finally {
		if (mine === seq) loading.value = false;
	}
};

// ---- people and addresses to choose from: those of the latest connections, asked for once the form is used ----

const RECENT = 500;
const recent = ref<ConnectionPage['rows']>([]);
const loadingRecent = ref(false);
let recentOf: string | null = null;
const loadRecent = async () => {
	const scope = { org: props.org || draft.org, node: props.node || (draft.node === ANY ? '' : draft.node) };
	const key = `${scope.org} ${scope.node}`;
	if (recentOf === key) return;
	recentOf = key;
	loadingRecent.value = true;
	try {
		const res = await $api.operator.tunnelActivity(scope, { limit: RECENT, offset: 0 });
		if (recentOf === key) recent.value = res.rows;
	}
	catch {
		// Anything can be typed.
		if (recentOf === key) recentOf = null;
	}
	finally {
		if (recentOf === key || recentOf === null) loadingRecent.value = false;
	}
};
const known = computed(() => [...recent.value, ...(page.value?.rows ?? [])]);
const personChoices = computed(() => toSuggestions(known.value.map(c => c.username)));
const sourceChoices = computed(() => toSuggestions(known.value.map(c => c.sourceIp)));

const setPage = (p: number) => {
	pageNo.value = Math.max(0, p);
	load();
};

const commit = (f: OperatorActivityFilters) => {
	applied.value = f;
	pageNo.value = 0;
	if (props.syncQuery) {
		const q: Record<string, string | undefined> = { ...route.query as Record<string, string> };
		q.org = f.org || undefined;
		q.node = f.node || undefined;
		q.status = f.status.length ? f.status.join(',') : undefined;
		q.source_ip = f.sourceIp || undefined;
		q.username = f.username || undefined;
		q.client_id = f.clientId || undefined;
		q.state = f.state || undefined;
		router.replace({ query: q, hash: route.hash });
	}
	load();
};

const apply = () => commit({
	...applied.value,
	org: draft.org,
	node: draft.node === ANY ? '' : draft.node,
	status: draft.status === ANY ? [] : parseStatusList(draft.status),
	sourceIp: draft.sourceIp.trim(),
	username: draft.username.trim(),
});
const clear = () => {
	const f: OperatorActivityFilters = { org: '', node: '', clientId: '', status: [], state: '', sourceIp: '', username: '' };
	Object.assign(draft, toDraft(f));
	commit(f);
};

// A link on the same page (e.g. a cross-organization source's "Connections") changes the query: follow it.
if (props.syncQuery) {
	watch(() => route.query, () => {
		const f = parseOperatorActivityQuery(route.query);
		const a = applied.value;
		if (f.org === a.org && f.node === a.node && f.sourceIp === a.sourceIp && f.username === a.username && f.clientId === a.clientId && f.state === a.state && f.status.join() === a.status.join()) return;
		applied.value = f;
		Object.assign(draft, toDraft(f));
		pageNo.value = 0;
		load();
	});
}

watch(() => [props.org, props.node], () => {
	pageNo.value = 0;
	load();
}, { immediate: true });

defineExpose({ reload: load });
</script>

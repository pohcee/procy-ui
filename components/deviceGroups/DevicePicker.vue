<!--
	Choosing devices one by one, for a device group of chosen devices (writes `client_id`). Lists the organization's
	devices with a search; IDs that are no device (yet) can be added too, and stay listed as chosen.
-->
<template>
	<div class="flex flex-col gap-2">
		<div
			v-if="modelValue.length"
			class="flex flex-wrap items-center gap-1.5"
			aria-live="polite"
		>
			<span class="mr-1 text-[13px] text-app-text-3">{{ tn('{n} chosen:', '{n} chosen:', modelValue.length) }}</span>
			<span
				v-for="cid in modelValue"
				:key="cid"
				class="inline-flex max-w-full items-center gap-1 rounded-md bg-app-chip py-0.5 pl-2 pr-0.5 text-xs font-medium text-app-text"
			>
				<span class="truncate">{{ nameOf(cid) }}</span>
				<span
					v-if="!byId.has(cid) && loaded"
					class="text-app-text-4"
				>{{ t('(no such device)') }}</span>
				<button
					type="button"
					:aria-label="t('Remove {value}', { value: nameOf(cid) })"
					class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-app-text-3 hover:bg-app-hover hover:text-app-text"
					@click="toggle(cid)"
				>
					<X
						class="h-3.5 w-3.5"
						aria-hidden="true"
					/>
				</button>
			</span>
		</div>
		<div class="relative">
			<label
				:for="searchId"
				class="sr-only"
			>{{ t('Search devices') }}</label>
			<Search
				class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-text-3"
				aria-hidden="true"
			/>
			<input
				:id="searchId"
				v-model="search"
				type="search"
				class="st-ctl !pl-9"
				:placeholder="t('Search by name, ID, hostname or tag')"
				autocomplete="off"
				@keydown.enter.prevent="addTyped"
			>
		</div>
		<div class="max-h-72 overflow-y-auto rounded-[10px] border border-app-border">
			<p
				v-if="loading && !devices.length"
				class="px-3 py-6 text-center text-[13px] text-app-text-3"
			>
				{{ t('Loading devices…') }}
			</p>
			<p
				v-else-if="error"
				class="px-3 py-4 text-[13px] text-app-danger"
			>
				{{ error }}
			</p>
			<ul
				v-else
				class="divide-y divide-app-border-subtle"
			>
				<li
					v-for="d in shown"
					:key="d.id"
				>
					<label class="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-app-hover">
						<input
							type="checkbox"
							class="st-check"
							:checked="chosen.has(d.id)"
							@change="toggle(d.id)"
						>
						<span
							:class="['h-2 w-2 shrink-0 rounded-full', d.connection_state === 'connected' ? 'bg-app-ok' : 'bg-app-text-4']"
							:title="d.connection_state === 'connected' ? t('Online') : t('Offline')"
							aria-hidden="true"
						/>
						<span class="min-w-0 flex-1">
							<span class="block truncate text-sm text-app-text">{{ d.name || d.id }}</span>
							<span class="block truncate font-mono text-xs text-app-text-3">{{ d.id }}<template v-if="d.hostname && d.hostname !== d.name"> · {{ d.hostname }}</template></span>
						</span>
						<span class="sr-only">{{ d.connection_state === 'connected' ? t('online') : t('offline') }}</span>
					</label>
				</li>
				<li
					v-if="typedId"
					class="px-3 py-2"
				>
					<AppButton
						variant="ghost"
						size="sm"
						@click="addTypedId"
					>
						<Plus
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ t('Add the device ID “{id}”', { id: typedId }) }}
					</AppButton>
				</li>
				<li
					v-if="!shown.length && !typedId"
					class="px-3 py-6 text-center text-[13px] text-app-text-3"
				>
					{{ devices.length ? t('No device matches the search.') : t('No devices yet.') }}
				</li>
				<li
					v-if="matching.length > shown.length"
					class="px-3 py-2 text-center text-[13px] text-app-text-3"
				>
					{{ tn('{n} more — refine the search.', '{n} more — refine the search.', matching.length - shown.length) }}
				</li>
			</ul>
		</div>
	</div>
</template>

<script setup lang="ts">
import { Plus, Search, X } from 'lucide-vue-next';
import { t, tn } from '~/utils/i18n';

interface PickerDevice { id: string; name?: string; hostname?: string; connection_state?: string; tags?: string[] | null }

const props = withDefaults(defineProps<{
	modelValue: string[];
	devices: PickerDevice[];
	loading?: boolean;
	loaded?: boolean;
	error?: string;
}>(), { loading: false, loaded: true, error: '' });

const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void }>();

const SHOW = 100;
const searchId = useId();
const search = ref('');
const chosen = computed(() => new Set(props.modelValue));
const byId = computed(() => new Map(props.devices.map(d => [d.id, d])));
const nameOf = (cid: string) => byId.value.get(cid)?.name || cid;

const matching = computed(() => {
	const q = search.value.trim().toLowerCase();
	if (!q) return props.devices;
	return props.devices.filter(d => [d.id, d.name, d.hostname, ...(d.tags ?? [])].some(v => v?.toLowerCase().includes(q)));
});
const shown = computed(() => matching.value.slice(0, SHOW));
const typedId = computed(() => {
	const q = search.value.trim();
	return q && !/\s/.test(q) && !byId.value.has(q) && !chosen.value.has(q) ? q : '';
});

const toggle = (cid: string) => {
	emit('update:modelValue', chosen.value.has(cid) ? props.modelValue.filter(v => v !== cid) : [...props.modelValue, cid]);
};
const addTypedId = () => {
	if (!typedId.value) return;
	toggle(typedId.value);
	search.value = '';
};
/** Enter: the one device the search finds, else the typed ID. */
const addTyped = () => {
	if (matching.value.length === 1 && !chosen.value.has(matching.value[0]!.id)) {
		toggle(matching.value[0]!.id);
		search.value = '';
		return;
	}
	if (!matching.value.length) addTypedId();
};
</script>

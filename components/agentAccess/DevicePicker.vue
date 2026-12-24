<!--
	Devices picked one by one, by ID. Never by tag or group: tagging a device or changing a group must never add a device
	to a tool.
-->
<template>
	<fieldset class="st-field">
		<legend class="st-label mb-1.5">
			{{ t('Devices') }} <span class="font-normal text-app-text-3">{{ tn('({n} picked)', '({n} picked)', model.length) }}</span>
		</legend>
		<p class="st-help -mt-0.5 mb-1">
			{{ t('Only the devices you pick; tags and groups don’t add devices.') }}
		</p>
		<input
			v-model="search"
			class="st-ctl"
			type="search"
			:placeholder="t('Find a device')"
			:aria-label="t('Find a device')"
			autocomplete="off"
		>
		<p
			v-if="error"
			class="st-error"
			role="alert"
		>
			{{ error }}
		</p>
		<div class="max-h-56 overflow-y-auto rounded-[10px] border border-app-border">
			<p
				v-if="loading && !devices.length"
				class="px-3 py-4 text-center text-sm text-app-text-3"
				role="status"
			>
				{{ t('Loading devices…') }}
			</p>
			<p
				v-else-if="!shown.length"
				class="px-3 py-4 text-center text-sm text-app-text-3"
			>
				{{ t('No devices match.') }}
			</p>
			<label
				v-for="d in shown"
				:key="d.id"
				class="flex cursor-pointer items-center gap-3 border-b border-app-border-subtle px-3 py-2 text-sm last:border-b-0 hover:bg-app-hover"
			>
				<input
					type="checkbox"
					class="st-check"
					:checked="model.includes(d.id)"
					@change="toggle(d.id)"
				>
				<span class="min-w-0 flex-1 truncate">{{ d.name || d.id }}</span>
				<span
					v-if="d.missing"
					class="st-chip"
				>{{ t('Not found') }}</span>
				<span
					v-else-if="d.os"
					class="shrink-0 text-xs text-app-text-3"
				>{{ d.os }}</span>
			</label>
		</div>
	</fieldset>
</template>

<script setup lang="ts">
import { t, tn } from '~/utils/i18n';

const model = defineModel<string[]>({ required: true });

const { devices, loading, error, load } = useAllDevices();
const search = ref('');

const loaded = computed(() => !loading.value && devices.value.length > 0);

/** Picked devices the list doesn't have (deleted, or not visible), then every device. */
const shown = computed(() => {
	const q = search.value.trim().toLowerCase();
	const known = devices.value.map(d => ({ id: d.id, name: d.name, os: d.os_kernel || d.os_family || '', missing: false }));
	const ids = new Set(known.map(d => d.id));
	const missing = model.value.filter(id => !ids.has(id)).map(id => ({ id, name: '', os: '', missing: loaded.value }));
	return [...missing, ...known]
		.filter(d => !q || d.name.toLowerCase().includes(q) || d.id.toLowerCase().includes(q));
});

const toggle = (id: string) => {
	model.value = model.value.includes(id) ? model.value.filter(x => x !== id) : [...model.value, id];
};

onMounted(load);
</script>

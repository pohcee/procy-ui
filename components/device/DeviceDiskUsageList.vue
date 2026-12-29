<template>
	<div>
		<p
			v-if="disks.length === 0"
			class="text-[13px] text-app-text-3"
		>
			{{ t('No disk data available.') }}
		</p>
		<ul
			v-else
			class="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]"
		>
			<li
				v-for="disk in visible"
				:key="disk.mount"
			>
				<div class="flex items-baseline justify-between gap-3 text-[13px]">
					<span class="min-w-0 truncate font-mono text-app-text">{{ disk.mount }}</span>
					<span class="flex-none font-semibold text-app-text">{{ disk.usedPercent.toFixed(1) }}%</span>
				</div>
				<UsageMeter
					:label="t('{mount} used', { mount: disk.mount })"
					:value="disk.usedPercent"
					class="mt-1.5"
				/>
				<div class="mt-1 text-xs text-app-text-3">
					{{ t('{used} of {total} used', { used: bytesToSize(disk.total - disk.free), total: bytesToSize(disk.total) }) }}
				</div>
			</li>
		</ul>
		<button
			v-if="disks.length > MAX"
			type="button"
			class="mt-3 text-[13px] font-medium text-app-link hover:underline"
			:aria-expanded="showAll"
			@click="showAll = !showAll"
		>
			{{ showAll ? t('Show fewer') : tn('Show {n} more disk', 'Show {n} more disks', disks.length - MAX) }}
		</button>
	</div>
</template>

<script setup lang="ts">
import { t, tn } from '~/utils/i18n';
import UsageMeter from '~/components/device/UsageMeter.vue';
import { bytesToSize } from '~/lib/utils';
import type { DiskUsage } from '~/types';

const props = defineProps<{
	disks: DiskUsage[];
}>();

/** A server with containers can have dozens of mount points. The fullest ones show, in the device's own order. */
const MAX = 4;
const showAll = ref(false);
const visible = computed(() => {
	if (showAll.value || props.disks.length <= MAX) return props.disks;
	const fullest = [...props.disks].sort((a, b) => b.usedPercent - a.usedPercent).slice(0, MAX);
	return props.disks.filter(disk => fullest.includes(disk));
});
</script>

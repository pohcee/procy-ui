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
			class="flex flex-col gap-3"
		>
			<li
				v-for="disk in disks"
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
	</div>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import UsageMeter from '~/components/device/UsageMeter.vue';
import { bytesToSize } from '~/lib/utils';
import type { DiskUsage } from '~/types';

defineProps<{
	disks: DiskUsage[];
}>();
</script>

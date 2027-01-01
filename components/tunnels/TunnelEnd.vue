<template>
	<!-- One end of a tunnel: the device (or the Procy server), and the address there. -->
	<div class="min-w-0">
		<NuxtLink
			v-if="deviceId"
			:to="`/dashboard/${encodeURIComponent(deviceId)}`"
			class="rounded font-mono font-medium text-app-text [overflow-wrap:anywhere] hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
		>{{ place }}</NuxtLink>
		<span
			v-else
			class="font-medium text-app-text"
		>{{ place }}</span>
		<DirectStateIcon
			v-if="direct"
			:outlook="direct"
			class="ml-1.5 align-[-2px]"
		/>
		<span :class="['mt-0.5 block text-xs text-app-text-2 [overflow-wrap:anywhere]', words ? '' : 'font-mono']">{{ address }}</span>
	</div>
</template>

<script setup lang="ts">
import DirectStateIcon from '~/components/direct/DirectStateIcon.vue';
import type { DirectOutlook } from '~/utils/direct';

/** `words`: `address` is no address. `direct`: what to expect of the device's direct connections. */
defineProps<{ place: string; address: string; deviceId?: string; words?: boolean; direct?: DirectOutlook }>();
</script>

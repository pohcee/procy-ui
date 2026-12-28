<template>
	<span
		:class="[
			'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium',
			tone === 'ok' ? 'bg-app-ok-bg text-app-ok' : tone === 'warn' ? 'bg-app-warn-bg text-app-warn' : 'bg-app-chip text-app-text-2',
		]"
	>{{ stateWord(state) }}</span>
</template>

<script setup lang="ts">
import { stateTone, stateWord, type SettingsState } from '~/utils/deviceProfiles';

const props = defineProps<{ state: SettingsState | '' }>();
const tone = computed(() => stateTone(props.state));
</script>

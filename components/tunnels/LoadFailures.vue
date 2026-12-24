<template>
	<!-- Says which kind of tunnels couldn't be loaded. The other kind is still shown. -->
	<div
		v-for="part in failed"
		:key="part.error"
		role="alert"
		class="rounded-xl bg-app-danger-bg p-4 text-sm text-app-danger [overflow-wrap:anywhere]"
	>
		{{ part.error }}
		<button
			type="button"
			class="rounded font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
			@click="$emit('retry')"
		>
			{{ t('Try again') }}
		</button>
	</div>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import type { TunnelPart } from '~/utils/tunnelList';

const props = defineProps<{ parts: TunnelPart<unknown>[] }>();
defineEmits<{ (e: 'retry'): void }>();
const failed = computed(() => props.parts.filter(p => p.state === 'failed'));
</script>

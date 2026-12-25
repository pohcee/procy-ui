<template>
	<!-- The state of a copy or cloud drive: a coloured word, with a pulse while it works. -->
	<span :class="['inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-semibold', TONE_CLASSES[state.tone]]">
		<span
			aria-hidden="true"
			:class="['relative h-1.5 w-1.5 shrink-0 rounded-full bg-current', state.active ? 'storage-pulse' : '']"
		/>
		<span class="sr-only">{{ t('Status:') }}</span>
		<span class="truncate">{{ state.label }}</span>
	</span>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { TONE_CLASSES, type StateView } from '~/utils/storage';

defineProps<{ state: StateView }>();
</script>

<style scoped>
.storage-pulse::after {
	content: '';
	position: absolute;
	inset: 0;
	border-radius: 9999px;
	background: currentColor;
	animation: storage-pulse 1.6s ease-out infinite;
}
@keyframes storage-pulse {
	from { transform: scale(1); opacity: 0.6; }
	to { transform: scale(3); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
	.storage-pulse::after { animation: none; }
}
</style>

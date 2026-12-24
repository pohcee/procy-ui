<template>
	<!-- The status of a tunnel between devices, or of one of its `device`s. Icon and words, never colour alone. -->
	<span
		:class="[
			'inline-flex max-w-full items-start gap-1.5 rounded-md px-2 py-[3px] text-xs font-semibold',
			{ ok: 'bg-app-ok-bg text-app-ok', neutral: 'bg-app-chip text-app-text-2', warn: 'bg-app-warn-bg text-app-warn', danger: 'bg-app-danger-bg text-app-danger' }[status.tone],
		]"
	>
		<component
			:is="icon"
			class="mt-px h-3.5 w-3.5 shrink-0"
			:stroke-width="2.4"
			aria-hidden="true"
		/>
		<span class="sr-only">{{ t('Status:') }}</span>
		<span class="min-w-0 [overflow-wrap:anywhere]">{{ status.label }}</span>
	</span>
</template>

<script setup lang="ts">
import { CircleAlert, CircleCheck, CircleDashed, PowerOff, TriangleAlert } from 'lucide-vue-next';
import { deviceStatus, doorStatus, type Door, type DoorDevice } from '~/utils/doors';
import { t } from '~/utils/i18n';

const props = defineProps<{ door: Door; device?: DoorDevice }>();
const status = computed(() => (props.device ? deviceStatus(props.door, props.device) : doorStatus(props.door)));
const icon = computed(() => {
	if (!props.device && props.door.status === 'disabled') return PowerOff;
	return { ok: CircleCheck, neutral: CircleDashed, warn: TriangleAlert, danger: CircleAlert }[status.value.tone];
});
</script>

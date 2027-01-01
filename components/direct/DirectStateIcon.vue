<template>
	<!-- Whether direct connections with a device work: a shape of its own for each state, with the words for screen readers; why and since when on hover. -->
	<span
		:title="text"
		class="inline-flex shrink-0 items-center"
	>
		<component
			:is="LOOKS[outlook.state].icon"
			:class="['h-3.5 w-3.5', LOOKS[outlook.state].class]"
			:stroke-width="2.2"
			aria-hidden="true"
		/>
		<span class="sr-only">{{ text }}</span>
	</span>
</template>

<script setup lang="ts">
import { relativeTime } from '~/components/device/deviceHelpers';
import { LOOKS } from '~/components/direct/stateLooks';
import { outlookDetails, stateLabel, type DirectOutlook } from '~/utils/direct';
import { t } from '~/utils/i18n';

const props = defineProps<{ outlook: DirectOutlook }>();
const text = computed(() => [t('Direct connections: {state}.', { state: stateLabel(props.outlook.state) }), ...outlookDetails(props.outlook, relativeTime)].join(' '));
</script>

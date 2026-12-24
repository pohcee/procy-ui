<template>
	<!-- A tunnel without an IP allow-list: anyone on the internet can use its port. -->
	<span
		class="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-app-warn"
		:title="openToAnyHint()"
	>
		<TriangleAlert
			class="h-3.5 w-3.5 shrink-0"
			aria-hidden="true"
		/>
		{{ t('Open to any address') }}
		<span class="sr-only">({{ openToAnyHint() }})</span>
	</span>
</template>

<script setup lang="ts">
import { TriangleAlert } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import { openToAnyHint } from '~/utils/tunnelActivity';
</script>

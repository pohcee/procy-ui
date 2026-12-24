<template>
	<!-- An allowed connection from an address that never used the organization's API in the last 30 days. -->
	<span
		class="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-app-warn-bg px-1.5 py-px text-[11px] font-semibold text-app-warn"
		:title="unfamiliarHint()"
	>
		<UserX
			class="h-3 w-3 shrink-0"
			aria-hidden="true"
		/>
		{{ t('Unfamiliar') }}
		<span class="sr-only">: {{ unfamiliarHint() }}</span>
	</span>
</template>

<script setup lang="ts">
import { UserX } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import { unfamiliarHint } from '~/utils/tunnelActivity';
</script>

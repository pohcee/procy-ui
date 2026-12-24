<!-- A block of text to copy (a command, a JSON file), with a Copy button. -->
<template>
	<div class="st-field">
		<span
			v-if="label"
			class="st-label"
		>{{ label }}</span>
		<div class="flex items-stretch gap-2">
			<pre class="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-[10px] border border-app-border-strong bg-app-surface-2 px-3 py-2.5 font-mono text-[13px] leading-relaxed text-app-text">{{ text }}</pre>
			<AppButton
				variant="secondary"
				size="sm"
				class="shrink-0 self-start"
				:aria-label="label ? t('Copy {label}', { label }) : t('Copy')"
				@click="copy(text)"
			>
				<Check
					v-if="copied"
					class="h-4 w-4 text-app-ok"
					aria-hidden="true"
				/>
				<Copy
					v-else
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ copied ? t('Copied') : t('Copy') }}
			</AppButton>
		</div>
	</div>
</template>

<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { Check, Copy } from 'lucide-vue-next';
import { t } from '~/utils/i18n';

defineProps<{ text: string; label?: string }>();
const { copy, copied } = useClipboard({ legacy: true });
</script>

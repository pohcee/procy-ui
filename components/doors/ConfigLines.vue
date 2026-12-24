<template>
	<!-- Several lines for a config file, with a button that copies them unless they are `incomplete`. -->
	<div class="overflow-hidden rounded-[10px] bg-[#0F151D]">
		<div class="flex items-center justify-between gap-3 min-h-[56px] border-b border-white/10 py-1.5 pl-3.5 pr-1.5">
			<span class="min-w-0 break-all font-mono text-xs text-[#AEB9C7]">{{ file }}<template v-if="incomplete"> {{ t('(not complete)') }}</template></span>
			<button
				v-if="!incomplete"
				type="button"
				class="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#222B37] px-3.5 text-[13px] font-medium text-[#E6EBF2] hover:bg-[#2A3442] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				@click="copy"
			>
				<component
					:is="copied ? Check : Copy"
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
				{{ copied ? t('Copied') : t('Copy') }}<span class="sr-only"> {{ label }}</span>
			</button>
		</div>
		<pre
			tabindex="0"
			:aria-label="label"
			class="overflow-x-auto px-3.5 py-3 font-mono text-[13px] leading-relaxed text-[#E6EBF2] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent"
		>{{ lines }}</pre>
	</div>
</template>

<script setup lang="ts">
import { Check, Copy } from 'lucide-vue-next';
import { copyText } from '~/utils/clipboard';
import { t } from '~/utils/i18n';

const props = defineProps<{ lines: string; file: string; label: string; incomplete?: boolean }>();

const snackbar = useSnackbar();
const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(timer));
watch(() => props.lines, () => {
	copied.value = false;
});
const copy = async () => {
	if (!await copyText(props.lines)) {
		snackbar.add({ type: 'error', text: t('Could not copy. Select the lines and copy them yourself.') });
		return;
	}
	copied.value = true;
	clearTimeout(timer);
	timer = setTimeout(() => {
		copied.value = false;
	}, 1500);
};
</script>

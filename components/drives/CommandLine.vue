<template>
	<!-- A command with a button that copies it. -->
	<div class="flex items-center gap-2.5 rounded-[10px] bg-[#0F151D] py-1.5 pl-3.5 pr-1.5">
		<code
			tabindex="0"
			class="min-w-0 flex-1 overflow-x-auto whitespace-pre rounded py-1 font-mono text-[13px] text-[#E6EBF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
		>{{ command }}</code>
		<button
			type="button"
			class="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#222B37] px-3.5 text-[13px] font-medium text-[#E6EBF2] hover:bg-[#2A3442] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
			@click="copy"
		>
			<component
				:is="copied ? Check : Copy"
				class="h-3.5 w-3.5"
				aria-hidden="true"
			/>
			{{ copied ? t('Copied') : t('Copy') }}<span
				v-if="label"
				class="sr-only"
			><!-- "Copy the procy command"; a colon keeps it right where grammar differs -->{{ language() === 'en' ? ' ' : ': ' }}{{ label }}</span>
		</button>
	</div>
</template>

<script setup lang="ts">
import { language, t } from '~/utils/i18n';
import { Check, Copy } from 'lucide-vue-next';
import { copyText } from '~/utils/clipboard';

/** `label`: what the command is for, if there are several. */
const props = defineProps<{ command: string; label?: string }>();

const snackbar = useSnackbar();
const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(timer));
watch(() => props.command, () => {
	copied.value = false;
});
const copy = async () => {
	if (!await copyText(props.command)) {
		snackbar.add({ type: 'error', text: t('Could not copy to the clipboard') });
		return;
	}
	copied.value = true;
	clearTimeout(timer);
	timer = setTimeout(() => {
		copied.value = false;
	}, 1500);
};
</script>

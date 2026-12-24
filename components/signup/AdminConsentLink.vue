<template>
	<!--
		Microsoft: the person's organization must approve Procy first. A link to forward to their IT administrator,
		who opens it and approves Procy for the whole organization in Microsoft Entra.
	-->
	<div class="flex flex-col gap-2 rounded-[10px] border border-app-border bg-app-surface-2 p-3 text-sm text-app-text-2">
		<p>
			{{ t('Send this link to your IT administrator. When they open it, Microsoft asks them to approve Procy for your organization. After that, everyone in your organization can sign in with Microsoft.') }}
		</p>
		<div class="flex items-center gap-2">
			<input
				:value="href"
				readonly
				:aria-label="t('Approval link for your IT administrator')"
				class="h-10 min-w-0 flex-1 rounded-lg border border-app-border-strong bg-app-surface px-3 font-mono text-xs text-app-text"
				@focus="($event.target as HTMLInputElement).select()"
			>
			<button
				type="button"
				:aria-label="copied ? t('Link copied') : t('Copy link')"
				:title="copied ? t('It’s in your clipboard') : t('Copy to clipboard')"
				class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-app-border-strong text-app-text-2 hover:bg-app-hover hover:text-app-text"
				@click="copyLink"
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
			</button>
		</div>
		<p class="text-xs text-app-text-3">
			{{ t('If you are the administrator, open the link yourself.') }}
		</p>
	</div>
</template>

<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { Check, Copy } from 'lucide-vue-next';
import { t } from '~/utils/i18n';

const props = defineProps<{ href: string }>();

const snackbar = useSnackbar();
const { copy, isSupported } = useClipboard({ legacy: true });
const copied = ref(false);

const copyLink = async () => {
	if (!isSupported.value) {
		snackbar.add({ type: 'error', text: t('Clipboard is not available; select the link and copy it.') });
		return;
	}
	await copy(props.href);
	copied.value = true;
};
</script>

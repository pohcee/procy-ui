<!-- Before several lines are pasted (each line break can run a command), and where the clipboard can't be read. -->
<template>
	<SessionDialog
		:title="text === null ? t('Paste') : tn('Paste {n} line?', 'Paste {n} lines?', lines)"
		@cancel="emit('cancel')"
		@opened="focusFirst"
	>
		<template v-if="text === null">
			<p>{{ t('This browser doesn’t let Procy read the clipboard. Paste the text here to send it.') }}</p>
			<textarea
				ref="area"
				v-model="typed"
				rows="5"
				:aria-label="t('Text to send')"
				autocomplete="off"
				autocapitalize="none"
				spellcheck="false"
				class="w-full rounded-[10px] border border-app-border-strong bg-app-surface-2 p-3 font-mono text-base text-app-text focus:border-app-accent focus:outline-hidden"
			/>
		</template>
		<template v-else>
			<p>{{ lines === 1 ? t('It ends with a line break, so it may run as a command at once.') : t('Each line may run as a command as soon as it is pasted.') }}</p>
			<pre class="max-h-52 min-h-0 overflow-auto whitespace-pre rounded-[10px] border border-app-border bg-app-surface-2 p-3 font-mono text-[13px] leading-normal text-app-text">{{ preview }}</pre>
			<label class="flex min-h-11 cursor-pointer items-center gap-2.5 text-app-text">
				<input
					v-model="always"
					type="checkbox"
					class="h-[18px] w-[18px] rounded accent-app-accent"
				>
				{{ t('Don’t ask again in this window') }}
			</label>
		</template>
		<template #ok>
			<AppButton
				ref="ok"
				:disabled="text === null && !typed"
				@click="emit('paste', text ?? typed, always)"
			>
				{{ t('Paste') }}
			</AppButton>
		</template>
	</SessionDialog>
</template>

<script setup lang="ts">
import SessionDialog from '~/components/session/SessionDialog.vue';
import { t, tn } from '~/utils/i18n';
import { pasteLines } from '~/utils/terminalKeys';

const PREVIEW_CHARS = 4000;

/** `text` null: ask for it. */
const props = defineProps<{ text: string | null }>();
const emit = defineEmits<{
	(e: 'paste', text: string, always: boolean): void;
	(e: 'cancel'): void;
}>();

const always = ref(false);
const typed = ref('');
const area = ref<HTMLTextAreaElement | null>(null);
const lines = computed(() => pasteLines(props.text ?? ''));
const preview = computed(() => {
	const text = props.text ?? '';
	return text.length > PREVIEW_CHARS ? `${text.slice(0, PREVIEW_CHARS)}\n…` : text;
});
const ok = ref<{ $el?: HTMLElement } | null>(null);
/** Enter pastes. */
const focusFirst = () => (area.value ?? ok.value?.$el)?.focus();
</script>

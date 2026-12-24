<!-- A short question over a running session. Escape or a click outside means no. -->
<template>
	<DialogRoot
		:open="true"
		@update:open="emit('cancel')"
	>
		<DialogPortal>
			<DialogOverlay class="fixed inset-0 z-50 bg-black/50" />
			<DialogContent
				:aria-describedby="undefined"
				class="fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[85dvh] max-w-[460px] -translate-y-1/2 flex-col rounded-2xl border border-app-border bg-app-surface p-5 text-app-text shadow-2xl focus:outline-hidden"
				@open-auto-focus.prevent="opened"
				@close-auto-focus.prevent
			>
				<DialogTitle class="text-[17px] font-semibold leading-snug">
					{{ title }}
				</DialogTitle>
				<div class="mt-2 flex min-h-0 flex-col gap-3 text-sm leading-relaxed text-app-text-2">
					<slot />
				</div>
				<div class="mt-5 flex justify-end gap-2.5">
					<AppButton
						ref="no"
						variant="secondary"
						@click="emit('cancel')"
					>
						{{ cancelText ?? t('Cancel') }}
					</AppButton>
					<slot name="ok" />
				</div>
			</DialogContent>
		</DialogPortal>
	</DialogRoot>
</template>

<script setup lang="ts">
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import { t } from '~/utils/i18n';

/** `cancelText`: Cancel when left out. */
defineProps<{ title: string; cancelText?: string }>();
/** `opened`: it is on the screen; the focus is on "no", unless the caller moves it. */
const emit = defineEmits<{ (e: 'cancel' | 'opened'): void }>();

const no = ref<{ $el?: HTMLElement } | null>(null);
function opened() {
	no.value?.$el?.focus();
	emit('opened');
}
</script>

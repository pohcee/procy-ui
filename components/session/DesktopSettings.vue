<!-- Settings of this remote desktop's window. They become the user's own with "Save as my default". -->
<template>
	<section
		:aria-label="t('Remote desktop settings')"
		class="absolute right-2 top-2 z-30 max-h-[calc(100%-1rem)] w-[calc(100%-1rem)] max-w-[320px] overflow-y-auto rounded-2xl border border-app-border bg-app-surface p-4 text-app-text shadow-lg"
		@keydown.esc="emit('close')"
	>
		<div class="-mr-2 -mt-2 flex items-center justify-between">
			<h2 class="text-sm font-semibold">
				{{ t('This window') }}
			</h2>
			<button
				ref="closeButton"
				type="button"
				:aria-label="t('Close settings')"
				class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-app-text-3 hover:text-app-text"
				@click="emit('close')"
			>
				<X
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</div>
		<div class="flex flex-col gap-3.5">
			<ThemedSelect
				id="desktop-size"
				:model-value="settings.size"
				:label="t('Screen size')"
				:options="sizeOptions(settings.size)"
				@update:model-value="change({ size: $event })"
			/>
			<ThemedSelect
				v-if="touch"
				id="desktop-touch"
				:model-value="settings.touch"
				:label="t('Touch')"
				:options="TOUCH_OPTIONS"
				@update:model-value="change({ touch: $event })"
			/>
			<ThemedSelect
				id="desktop-keyboard"
				:model-value="settings.keyboard || AUTO"
				:label="t('Keyboard')"
				:options="keyboards"
				@update:model-value="change({ keyboard: $event === AUTO ? '' : $event })"
			/>
			<ThemedSelect
				id="desktop-quality"
				:model-value="settings.quality"
				:label="t('Quality')"
				:options="QUALITY_OPTIONS"
				@update:model-value="change({ quality: $event })"
			/>
			<label class="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
				<input
					type="checkbox"
					class="h-[18px] w-[18px] rounded accent-app-accent"
					:checked="settings.sound"
					@change="change({ sound: !settings.sound })"
				>
				{{ t('Play sound') }}
			</label>
			<p class="text-[13px] leading-normal text-app-text-3">
				{{ t('A new keyboard, quality or sound setting connects again, which takes a moment. A keyboard set in the device’s credential wins.') }}
			</p>
			<AppButton
				v-if="changed"
				variant="secondary"
				@click="emit('saveDefault')"
			>
				{{ t('Save as my default') }}
			</AppButton>
		</div>
	</section>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next';
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import { t } from '~/utils/i18n';
import { keyboardOptions, QUALITY_OPTIONS, sizeOptions, TOUCH_OPTIONS } from '~/utils/desktopOptions';
import type { DesktopPreferences } from '~/utils/preferences';

defineProps<{ settings: DesktopPreferences; changed: boolean; touch: boolean }>();
const emit = defineEmits<{
	(e: 'change', patch: Partial<DesktopPreferences>): void;
	(e: 'saveDefault' | 'close'): void;
}>();
const change = (patch: Partial<DesktopPreferences>) => emit('change', patch);

/** A select can't have an empty value. */
const AUTO = 'auto';
const keyboards = computed(() => keyboardOptions(navigator.languages).map(k => ({ ...k, value: k.value || AUTO })));

const closeButton = ref<HTMLElement | null>(null);
onMounted(() => closeButton.value?.focus());
</script>

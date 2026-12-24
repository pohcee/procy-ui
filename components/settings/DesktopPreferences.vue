<template>
	<!-- Remote desktop group of Settings → Profile → Preferences. Every change is saved at once. -->
	<div class="flex flex-col gap-4">
		<div class="st-grid2">
			<div class="st-field">
				<label
					class="st-label"
					for="pref-rdp-size"
				>{{ t('Screen size') }}</label>
				<select
					id="pref-rdp-size"
					:value="desktop.size"
					class="st-ctl"
					:aria-describedby="browser ? undefined : 'pref-rdp-size-help'"
					@change="save({ size: valueOf($event) })"
				>
					<option
						v-for="option in sizeOptions(desktop.size)"
						:key="option.value"
						:value="option.value"
					>
						{{ option.value === 'window' && !browser ? t('Default') : option.label }}
					</option>
				</select>
				<span
					v-if="!browser"
					id="pref-rdp-size-help"
					class="st-help"
				>{{ t('For your own remote desktop app.') }}</span>
			</div>
			<template v-if="browser">
				<div class="st-field">
					<label
						class="st-label"
						for="pref-rdp-kb"
					>{{ t('Keyboard') }}</label>
					<select
						id="pref-rdp-kb"
						:value="desktop.keyboard"
						class="st-ctl"
						@change="save({ keyboard: valueOf($event) })"
					>
						<option
							v-for="option in keyboards"
							:key="option.value"
							:value="option.value"
						>
							{{ option.label }}
						</option>
					</select>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						for="pref-rdp-quality"
					>{{ t('Quality') }}</label>
					<select
						id="pref-rdp-quality"
						:value="desktop.quality"
						class="st-ctl"
						@change="save({ quality: valueOf($event) as DesktopPreferences['quality'] })"
					>
						<option
							v-for="option in QUALITY_OPTIONS"
							:key="option.value"
							:value="option.value"
						>
							{{ option.label }}
						</option>
					</select>
				</div>
				<div class="st-field">
					<label
						class="st-label"
						for="pref-rdp-touch"
					>{{ t('On a touch screen') }}</label>
					<select
						id="pref-rdp-touch"
						:value="desktop.touch"
						class="st-ctl"
						@change="save({ touch: valueOf($event) as DesktopPreferences['touch'] })"
					>
						<option
							v-for="option in TOUCH_OPTIONS"
							:key="option.value"
							:value="option.value"
						>
							{{ option.label }}
						</option>
					</select>
				</div>
			</template>
		</div>
		<label
			v-if="browser"
			class="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-sm text-app-text"
		>
			<input
				:checked="desktop.sound"
				type="checkbox"
				class="st-check"
				@change="save({ sound: ($event.target as HTMLInputElement).checked })"
			>
			{{ t('Play sound') }}
		</label>
	</div>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { keyboardOptions, QUALITY_OPTIONS, sizeOptions, TOUCH_OPTIONS } from '~/utils/desktopOptions';
import type { DesktopPreferences } from '~/utils/preferences';

/** `browser`: the server has remote desktops in the browser. Else the size is for the user's own app only. */
defineProps<{ browser: boolean }>();

const preferences = usePreferencesStore();
const { desktop } = preferences;
const save = (patch: Partial<DesktopPreferences>) => preferences.saveDesktop(patch);
const valueOf = (event: Event) => (event.target as HTMLSelectElement).value;
const keyboards = keyboardOptions(navigator.languages);
</script>

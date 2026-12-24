<template>
	<!-- Something that can be mapped: a disk, a folder or a shared drive. The default slot is what is known about it. -->
	<li
		:class="[
			'flex min-w-0 flex-col gap-3.5 rounded-[14px] border bg-app-surface p-[18px]',
			active ? 'border-app-teal' : 'border-app-border',
		]"
	>
		<div class="flex items-start gap-3">
			<span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-app-teal-bg text-app-teal">
				<HardDrive
					class="h-[22px] w-[22px]"
					aria-hidden="true"
				/>
			</span>
			<div class="min-w-0 flex-1 self-center">
				<h3
					:class="['line-clamp-3 text-[15px] font-semibold leading-snug text-app-text [overflow-wrap:anywhere]', mono ? 'font-mono' : '']"
					:title="title"
				>
					<!-- Long paths break after a slash. -->
					<template
						v-for="(part, i) in title.split(/(?<=[\\/])(?![\\/])/)"
						:key="i"
					>
						<wbr v-if="i">{{ part }}
					</template>
				</h3>
				<p class="mt-0.5 text-xs text-app-text-3 [overflow-wrap:anywhere]">
					{{ description }}
				</p>
			</div>
			<slot name="menu" />
		</div>
		<slot />
		<div class="mt-auto">
			<slot name="action">
				<AppButton
					variant="secondary"
					:aria-pressed="active"
					@click="$emit('map')"
				>
					<Laptop
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Map as drive') }}<span class="sr-only"> {{ title }}</span>
				</AppButton>
			</slot>
		</div>
	</li>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { HardDrive, Laptop } from 'lucide-vue-next';

withDefaults(defineProps<{
	title: string;
	description: string;
	/** Its command is shown. */
	active?: boolean;
	mono?: boolean;
}>(), { active: false, mono: true });
defineEmits<{ (e: 'map'): void }>();
</script>

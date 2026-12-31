<template>
	<!-- Surface card. Pass `flush` to drop the padding (e.g. for tables). With a title it can be closed on a page with several sections. -->
	<section
		:class="[
			'rounded-xl border border-app-border bg-app-surface',
			flush ? 'overflow-hidden' : 'p-5',
		]"
	>
		<div
			v-if="title || $slots.actions"
			:class="['flex flex-wrap items-center justify-between gap-3', flush ? 'border-b border-app-border px-4 py-3.5' : 'mb-4']"
		>
			<div class="min-w-0">
				<h2 class="text-[15px] font-semibold text-app-text">
					<SectionToggle
						v-if="title"
						:id="sectionId || title"
						counted
					>
						{{ title }}
					</SectionToggle>
				</h2>
				<p
					v-if="description"
					class="mt-1 text-[13px] text-app-text-3"
				>
					{{ description }}
				</p>
			</div>
			<div
				v-if="$slots.actions"
				class="flex flex-wrap items-center gap-2"
			>
				<slot name="actions" />
			</div>
		</div>
		<slot />
	</section>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';

defineProps<{
	title?: string;
	description?: string;
	flush?: boolean;
	/** Names the section when its title changes (SectionToggle). */
	sectionId?: string;
}>();

useCountedSection();
</script>

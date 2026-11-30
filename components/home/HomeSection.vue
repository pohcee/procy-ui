<!--
	One section of the home page below the hero: the same width, spacing and heading scale for every section.
	tone: base (the page background) or raised (the surface color), alternating down the page.
-->
<template>
	<section
		:id="id"
		:aria-labelledby="`${id}-title`"
		:class="['scroll-mt-4 border-t border-app-border py-20 sm:py-24', tone === 'raised' ? 'bg-app-surface' : 'bg-app-bg']"
	>
		<div class="mx-auto w-full max-w-6xl px-4 sm:px-6">
			<div :class="center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'">
				<h2
					:id="`${id}-title`"
					class="text-balance text-[30px] font-bold leading-[1.12] tracking-[-0.022em] text-app-text sm:text-[38px]"
				>
					{{ title }}
				</h2>
				<p
					v-if="$slots.lead"
					class="mt-4 text-pretty text-[17px] leading-relaxed text-app-text-3"
				>
					<slot name="lead" />
				</p>
			</div>
			<div class="mt-12 sm:mt-14">
				<slot />
			</div>
		</div>
	</section>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ id: string; title: string; tone?: 'base' | 'raised'; center?: boolean }>(), { tone: 'base', center: false });
</script>

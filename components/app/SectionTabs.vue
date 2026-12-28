<template>
	<!--
		The pages that share a menu item (Execute, Schedules, Script library), above the page. Links, as each is a page of
		its own; in the shell, so that it stays put while the page below changes.
	-->
	<nav
		v-if="item"
		ref="navEl"
		:aria-label="item.label"
		class="shrink-0 border-b border-app-border bg-app-surface"
	>
		<div class="scrollbar-hide mx-auto flex w-full max-w-[1280px] gap-1 overflow-x-auto overflow-y-hidden px-1.5 sm:px-3 lg:px-5">
			<NuxtLink
				v-for="tab in item.tabs"
				:key="tab.to"
				:to="tab.to"
				:aria-current="isCurrentTab(tab, route.path) ? 'page' : undefined"
				active-class=""
				exact-active-class=""
				:class="[
					'inline-flex h-12 flex-none items-center whitespace-nowrap border-b-2 px-3 text-sm transition-colors',
					'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent',
					isCurrentTab(tab, route.path)
						? 'border-app-accent font-semibold text-app-text'
						: 'border-transparent font-medium text-app-text-3 hover:text-app-text',
				]"
			>
				{{ tab.label }}
			</NuxtLink>
		</div>
	</nav>
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import { isCurrentTab, tabbedItem, type ShownSection } from '~/utils/navigation';

const props = defineProps<{ sections: ShownSection<Component>[] }>();
const route = useRoute();
const item = computed(() => tabbedItem(props.sections, route.path));

// On phones the row scrolls sideways: bring the current tab into view.
const navEl = ref<HTMLElement | null>(null);
const showCurrent = () => navEl.value?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
onMounted(showCurrent);
watch([() => route.path, () => item.value?.tabs.length], showCurrent, { flush: 'post' });
</script>

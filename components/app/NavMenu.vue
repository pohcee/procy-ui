<template>
	<!-- The items of a sidebar: the app's (AppNav) and the operator console's (OperatorNav). -->
	<nav
		:aria-label="label"
		class="flex flex-col gap-6"
	>
		<div
			v-for="section in sections"
			:key="section.key"
			:class="['flex flex-col gap-0.5', section.pinned && 'mt-auto']"
		>
			<div
				v-if="section.label"
				class="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8C96A5]"
			>
				{{ section.label }}
			</div>
			<NuxtLink
				v-for="item in section.items"
				:key="item.to"
				:to="item.to"
				:external="item.external"
				:target="item.external ? '_blank' : undefined"
				:rel="item.external ? 'noopener' : undefined"
				:aria-current="isActiveItem(item, route.path) ? 'page' : undefined"
				active-class=""
				exact-active-class=""
				:class="[
					'flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors',
					isActiveItem(item, route.path) ? 'bg-app-nav-active text-white' : 'text-[#C9D1DC] hover:bg-app-nav-hover hover:text-white',
				]"
				@click="emit('navigate')"
			>
				<component
					:is="item.icon"
					class="h-[18px] w-[18px] shrink-0"
					aria-hidden="true"
				/>
				{{ item.label }}
				<span
					v-if="item.badge"
					class="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-app-accent px-1.5 text-xs font-semibold text-white"
					:aria-label="t('{count} waiting for you', { count: String(item.badge) })"
				>{{ item.badge }}</span>
				<ExternalLink
					v-if="item.external"
					class="ml-auto h-3.5 w-3.5 shrink-0 opacity-60"
					aria-hidden="true"
				/>
			</NuxtLink>
		</div>
	</nav>
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import { ExternalLink } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import { isActiveItem, type ShownSection } from '~/utils/navigation';

defineProps<{ label: string; sections: ShownSection<Component>[] }>();
const emit = defineEmits<{ (e: 'navigate'): void }>();
const route = useRoute();
</script>

<template>
	<!--
		The items of a sidebar: the app's (AppNav) and the operator console's (OperatorNav). Pages that belong together sit
		under one item; the item of the page that is open shows them, and the arrow opens any other.
	-->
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
			<template
				v-for="item in section.items"
				:key="item.external ? item.label : item.to"
			>
				<div
					v-if="item.tabs.length > 1"
					class="flex flex-col gap-0.5"
				>
					<div :class="['flex items-center rounded-lg transition-colors', rowClass(isActiveItem(item, route.path), !isOpen(item))]">
						<!-- In the drawer the whole row opens the item: following it would close the drawer before the pages show. -->
						<button
							v-if="drawer"
							type="button"
							:aria-expanded="isOpen(item)"
							:aria-controls="listId(item)"
							class="flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm font-medium"
							@click="toggle(item)"
						>
							<component
								:is="item.icon"
								class="h-[18px] w-[18px] shrink-0"
								aria-hidden="true"
							/>
							{{ item.label }}
							<ChevronDown
								:class="['ml-auto h-4 w-4 shrink-0 opacity-60 transition-transform', isOpen(item) ? '' : '-rotate-90']"
								aria-hidden="true"
							/>
						</button>
						<template v-else>
							<NuxtLink
								:to="item.to"
								:aria-current="isActiveItem(item, route.path) && !isOpen(item) ? 'true' : undefined"
								active-class=""
								exact-active-class=""
								class="flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm font-medium"
								@click="opened[item.to] = true"
							>
								<component
									:is="item.icon"
									class="h-[18px] w-[18px] shrink-0"
									aria-hidden="true"
								/>
								{{ item.label }}
							</NuxtLink>
							<button
								type="button"
								:aria-label="t('Pages under {name}', { name: item.label })"
								:aria-expanded="isOpen(item)"
								:aria-controls="listId(item)"
								class="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg opacity-60 hover:opacity-100 focus-visible:opacity-100"
								@click="toggle(item)"
							>
								<ChevronDown
									:class="['h-4 w-4 transition-transform', isOpen(item) ? '' : '-rotate-90']"
									aria-hidden="true"
								/>
							</button>
						</template>
					</div>
					<ul
						v-show="isOpen(item)"
						:id="listId(item)"
						class="ml-[18px] flex flex-col gap-0.5 border-l border-white/10 pl-[13px]"
					>
						<li
							v-for="tab in item.tabs"
							:key="tab.to"
						>
							<NuxtLink
								:to="tab.to"
								:aria-current="currentTab(item, route.path) === tab ? 'page' : undefined"
								active-class=""
								exact-active-class=""
								:class="['flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors', rowClass(currentTab(item, route.path) === tab, true)]"
								@click="emit('navigate')"
							>
								{{ tab.label }}
							</NuxtLink>
						</li>
					</ul>
				</div>
				<NuxtLink
					v-else
					:to="item.to"
					:external="item.external"
					:target="item.external ? '_blank' : undefined"
					:rel="item.external ? 'noopener' : undefined"
					:aria-current="isActiveItem(item, route.path) ? 'page' : undefined"
					active-class=""
					exact-active-class=""
					:class="['flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors', rowClass(isActiveItem(item, route.path), true)]"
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
			</template>
		</div>
	</nav>
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import { ChevronDown, ExternalLink } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import { currentTab, isActiveItem, type ShownItem, type ShownSection } from '~/utils/navigation';

const props = defineProps<{ label: string; sections: ShownSection<Component>[]; drawer?: boolean }>();
const emit = defineEmits<{ (e: 'navigate'): void }>();
const route = useRoute();
const uid = useId();

/** Marked with the bar's color; an open item leaves that to the page under it, and only its text is white. */
const rowClass = (active: boolean, filled: boolean) => {
	if (!active) return 'text-[#C9D1DC] hover:bg-app-nav-hover hover:text-white';
	return filled ? 'bg-app-nav-active text-white' : 'text-white hover:bg-app-nav-hover';
};

/** Items opened or closed by hand, by address. The others are open when they hold the page shown. */
const opened = ref<Record<string, boolean>>({});
const isOpen = (item: ShownItem) => opened.value[item.to] ?? isActiveItem(item, route.path);
const toggle = (item: ShownItem) => {
	opened.value[item.to] = !isOpen(item);
};
const listId = (item: ShownItem) => `${uid}-${item.to.replace(/\W+/g, '-')}`;

// Another item's page: what was opened by hand closes again, so that the menu stays short.
const activeItem = computed(() => props.sections.flatMap(section => section.items).find(item => isActiveItem(item, route.path))?.to);
watch(activeItem, () => {
	opened.value = {};
});
</script>

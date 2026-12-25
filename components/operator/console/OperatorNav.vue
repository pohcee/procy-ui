<template>
	<!-- The operator console's sidebar: platform-wide pages, then the operator's own settings. -->
	<nav
		aria-label="Operator console"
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
				:aria-current="isActive(item) ? 'page' : undefined"
				active-class=""
				exact-active-class=""
				:class="[
					'flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors',
					isActive(item) ? 'bg-app-nav-active text-white' : 'text-[#C9D1DC] hover:bg-app-nav-hover hover:text-white',
				]"
				@click="emit('navigate')"
			>
				<component
					:is="item.icon"
					class="h-[18px] w-[18px] shrink-0"
					aria-hidden="true"
				/>
				{{ item.label }}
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
import {
	BarChart3, Building2, CreditCard, ExternalLink, Inbox, LayoutDashboard, LifeBuoy, ListChecks, Mail, Server, Settings, ShieldCheck, Trash2, UserPlus,
} from 'lucide-vue-next';

const DOCS_URL = 'https://procy.sh/docs/';

interface NavItem {
	label: string;
	to: string;
	icon: Component;
	/** Highlight only on this exact path (the overview would otherwise match every console page). */
	exact?: boolean;
	match?: string[];
	external?: boolean;
	when?: () => boolean;
}

interface NavSection {
	key: string;
	label?: string;
	items: NavItem[];
	/** Kept at the bottom of the sidebar. */
	pinned?: boolean;
}

const emit = defineEmits<{ (e: 'navigate'): void }>();
const route = useRoute();
const { usage, billing, signup, organizations, tunnelActivity } = useCapabilities();

const allSections: NavSection[] = [
	{
		key: 'platform',
		label: 'Platform',
		items: [
			{ label: 'Overview', to: '/operator', icon: LayoutDashboard, exact: true },
			{ label: 'Organizations', to: '/operator/organizations', icon: Building2 },
			{ label: 'Signups', to: '/operator/signups', icon: UserPlus, when: () => signup.value },
			{ label: 'Invitations', to: '/operator/invitations', icon: Mail },
			{ label: 'Deletions', to: '/operator/deletions', icon: Trash2, when: () => signup.value },
			// Requests for operator-enabled features (Procy storage, desktop recordings): servers with organizations.
			{ label: 'Feature requests', to: '/operator/requests', icon: Inbox, when: () => organizations.value },
			{ label: 'Usage', to: '/operator/usage', icon: BarChart3, when: () => usage.value },
			// Cluster nodes are recorded on Postgres servers only (the same ones that offer organizations).
			{ label: 'Servers', to: '/operator/servers', icon: Server, when: () => organizations.value },
			// Tunnel connections across organizations (clusters that record tunnel activity).
			{ label: 'Tunnel security', to: '/operator/tunnels', icon: ShieldCheck, when: () => organizations.value && tunnelActivity.value },
			{ label: 'Billing', to: '/operator/billing', icon: CreditCard, when: () => billing.value },
			{ label: 'Audit log', to: '/operator/audit', icon: ListChecks },
		],
	},
	{
		key: 'manage',
		items: [
			{ label: 'Settings', to: '/profile', icon: Settings, match: ['/users', '/user-groups', '/api-tokens', '/info'] },
		],
	},
	// Links that leave the app, apart from its own pages: at the bottom of the sidebar, above the account menu.
	{
		key: 'help',
		pinned: true,
		items: [
			{ label: 'Docs', to: DOCS_URL, icon: LifeBuoy, external: true },
		],
	},
];

const sections = computed(() => allSections.map(section => ({
	...section,
	items: section.items.filter(item => !item.when || item.when()),
})));

const isActive = (item: NavItem): boolean => {
	if (item.external) return false;
	const path = route.path.toLowerCase().replace(/\/+$/, '') || '/';
	if (item.exact) return path === item.to;
	return [item.to, ...(item.match ?? [])].some(prefix => path === prefix || path.startsWith(`${prefix}/`));
};
</script>

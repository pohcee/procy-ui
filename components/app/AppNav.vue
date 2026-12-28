<template>
	<nav
		:aria-label="tc('navigation', 'Primary')"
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
				<span
					v-if="item.badge && item.badge()"
					class="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-app-accent px-1.5 text-xs font-semibold text-white"
					:aria-label="t('{count} waiting for you', { count: String(item.badge()) })"
				>{{ item.badge() }}</span>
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
import { Archive, ArrowLeftRight, BarChart3, BookOpen, Clock, CreditCard, ExternalLink, LifeBuoy, ListChecks, MessagesSquare, Monitor, CirclePlay, Settings, ShieldCheck, Terminal, Waypoints } from 'lucide-vue-next';
import type { Capability } from '~/composables/useCapabilities';
import { t, tc } from '~/utils/i18n';

/** Public documentation; absolute so it also works on servers that don't host the docs. */
const DOCS_URL = 'https://procy.sh/docs/';

/** The Procy community on Discord: questions, help and announcements. */
const COMMUNITY_URL = 'https://discord.gg/uyTU7WkCrx';

interface NavItem {
	label: string;
	to: string;
	icon: Component;
	/** Extra route prefixes that should highlight this item. */
	match?: string[];
	/** Opens outside the app, in a new tab. */
	external?: boolean;
	/** Shown only when the server offers this feature. */
	capability?: Capability;
	/** Shown only when this is true (opt-in features: operator, usage). */
	when?: () => boolean;
	/** A count beside the label, hidden at 0. */
	badge?: () => number;
}

interface NavSection {
	key: string;
	label?: string;
	items: NavItem[];
	/** Kept at the bottom of the sidebar. */
	pinned?: boolean;
	when?: () => boolean;
}

const emit = defineEmits<{ (e: 'navigate'): void }>();
const route = useRoute();
const { has, operator, usage, billing, tunnelActivity, sessionRecording, backups } = useCapabilities();
const { isAdmin } = useIsAdmin();
const { can } = usePermissions();
const accessRequests = useAccessRequests();

// A function: the labels follow the language.
const allSections = (): NavSection[] => [
	// Platform operators have the operator console's own navigation (components/operator/console/OperatorNav.vue).
	{
		key: 'operate',
		label: t('Operate'),
		when: () => !operator.value,
		items: [
			{ label: t('Devices'), to: '/dashboard', icon: Monitor },
			{ label: t('Execute'), to: '/execute', icon: Terminal },
			{ label: t('Schedules'), to: '/schedules', icon: Clock, capability: 'scheduled_jobs' },
			{ label: t('Tunnels'), to: '/tunnels', icon: ArrowLeftRight },
			{ label: t('Backups'), to: '/backups', icon: Archive, when: () => backups.value },
			// When some client group needs approved requests; the count is what waits for this user's answer.
			{ label: t('Access requests'), to: '/access-requests', icon: ShieldCheck, when: () => accessRequests.enabled.value, badge: () => accessRequests.pendingToDecide.value },
			{ label: t('Script library'), to: '/library', icon: BookOpen, capability: 'library' },
			{ label: t('Audit log'), to: '/audits', icon: ListChecks },
			// Shown like the audit log (the server asks for the same auditlog permission), when the server records it.
			{ label: t('Tunnel activity'), to: '/tunnel-activity', icon: Waypoints, when: () => tunnelActivity.value },
			{ label: t('Recordings'), to: '/recordings', icon: CirclePlay, when: () => sessionRecording.value && can('recordings') },
		],
	},
	{
		key: 'manage',
		items: [
			{ label: t('Usage'), to: '/usage', icon: BarChart3, when: () => usage.value && isAdmin.value && !operator.value },
			{ label: t('Billing'), to: '/billing', icon: CreditCard, when: () => billing.value && isAdmin.value && !operator.value },
			{
				label: t('Settings'),
				to: '/profile',
				icon: Settings,
				match: ['/users', '/user-groups', '/device-credentials', '/device-groups', '/device-profiles', '/client-access', '/client-groups', '/vault', '/api-tokens', '/info', '/organization', '/agent-access', '/cloud-storage'],
			},
		],
	},
	// Links that leave the app, apart from its own pages: at the bottom of the sidebar, above the account menu.
	{
		key: 'help',
		pinned: true,
		items: [
			{ label: t('Docs'), to: DOCS_URL, icon: LifeBuoy, external: true },
			{ label: t('Community'), to: COMMUNITY_URL, icon: MessagesSquare, external: true },
		],
	},
];

const sections = computed(() => allSections()
	.filter(section => !section.when || section.when())
	.map(section => ({
		...section,
		items: section.items.filter(item => (!item.capability || has(item.capability)) && (!item.when || item.when())),
	})));

const isActive = (item: NavItem): boolean => {
	if (item.external) return false;
	const path = route.path.toLowerCase();
	return [item.to, ...(item.match ?? [])].some(prefix => path === prefix || path.startsWith(`${prefix}/`));
};
</script>

<template>
	<!--
		Settings sub-navigation. Vertical list beside the content from md up,
		a horizontally scrollable row of tabs on phones.
	-->
	<nav
		ref="navEl"
		aria-label="Settings sections"
		class="subnav-scroll relative -mx-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-app-border px-4 sm:-mx-6 sm:px-6 md:mx-0 md:w-[200px] md:shrink-0 md:flex-col md:gap-0.5 md:overflow-visible md:border-b-0 md:px-0"
	>
		<NuxtLink
			v-for="item in items"
			:key="item.to"
			:to="item.to"
			:class="[
				'relative inline-flex h-11 shrink-0 items-center whitespace-nowrap px-3 text-sm font-medium transition-colors',
				'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-app-accent',
				'md:h-10 md:rounded-lg',
				isActive(item.to)
					? 'text-app-text after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-app-accent md:bg-app-raised md:shadow-[inset_0_0_0_1px_rgb(var(--app-border))] md:after:hidden'
					: 'text-app-text-3 hover:text-app-text md:text-app-text-2 md:hover:bg-app-hover',
			]"
			:aria-current="isActive(item.to) ? 'page' : undefined"
		>
			{{ item.label }}
		</NuxtLink>
	</nav>
</template>

<script setup lang="ts">
const { signup, operator } = useCapabilities();
const { isAdmin } = useIsAdmin();
const statusStore = useStatusStore();
const oidcEnabled = computed(() => statusStore.status?.oidc_enabled === true);
// Every member sees the organization's public ports setting, on servers that have it.
const publicPorts = usePublicPorts();
void publicPorts.load();
// AI agents: administrators, on servers that have it.
const agentAccess = useAgentAccess();

// Platform operators (the system organization): only what the server allows there (/me, /users, /user-groups,
// API tokens, /status); device access, device groups and the vault aren't theirs.
const operatorItems = [
	{ to: '/profile', label: 'Profile' },
	{ to: '/users', label: 'Operators' },
	{ to: '/user-groups', label: 'User groups' },
	{ to: '/api-tokens', label: 'API tokens' },
	{ to: '/info', label: 'Server info' },
];

const orgItems = computed(() => [
	{ to: '/profile', label: 'Profile' },
	{ to: '/users', label: 'Users' },
	{ to: '/user-groups', label: 'User groups' },
	{ to: '/device-groups', label: 'Device groups' },
	{ to: '/device-credentials', label: 'Device credentials' },
	{ to: '/vault', label: 'Vault' },
	{ to: '/api-tokens', label: 'API tokens' },
	{ to: '/info', label: 'Server info' },
	...(agentAccess.available.value ? [{ to: '/agent-access', label: 'AI agents' }] : []),
	// Export and deletion of the organization (servers with signup), and its single sign-on requirement (servers with
	// [oidc]): administrators. Its public ports setting: every member.
	...(!operator.value && (((signup.value || oidcEnabled.value) && isAdmin.value) || publicPorts.setting.value)
		? [{ to: '/organization', label: 'Organization' }]
		: []),
]);

const items = computed(() => (operator.value ? operatorItems : orgItems.value));

const route = useRoute();
// A section's own pages (/device-groups/edit) keep it marked.
const isActive = (to: string) => {
	const path = route.path.toLowerCase().replace(/\/+$/, '');
	return path === to || path.startsWith(`${to}/`);
};

// On phones the row scrolls sideways: bring the current section into view.
const navEl = ref<HTMLElement | null>(null);
onMounted(() => {
	const nav = navEl.value;
	const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
	if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
	nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
});
</script>

<style scoped>
.subnav-scroll {
	scrollbar-width: none;
}
.subnav-scroll::-webkit-scrollbar {
	display: none;
}
</style>

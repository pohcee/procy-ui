<template>
	<!--
		Settings sub-navigation. Vertical list beside the content from md up,
		a horizontally scrollable row of tabs on phones.
	-->
	<nav
		ref="navEl"
		:aria-label="t('Settings sections')"
		class="subnav-scroll relative -mx-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-app-border px-4 sm:-mx-6 sm:px-6 md:mx-0 md:w-[200px] md:shrink-0 md:flex-col md:gap-0.5 md:overflow-visible md:border-b-0 md:px-0"
	>
		<div
			v-for="group in groups"
			:key="group.key"
			role="group"
			:aria-label="group.label"
			class="contents md:mb-4 md:flex md:flex-col md:gap-0.5"
		>
			<div
				class="hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-app-text-3 md:block"
				aria-hidden="true"
			>
				{{ group.label }}
			</div>
			<NuxtLink
				v-for="item in group.items"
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
		</div>
	</nav>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';

const { signup, operator, storage, deviceProfiles } = useCapabilities();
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
const operatorGroups = computed(() => [
	{ key: 'account', label: t('Your account'), items: [
		{ to: '/profile', label: t('Profile') },
		{ to: '/api-tokens', label: t('API tokens') },
	] },
	{ key: 'people', label: t('People'), items: [
		{ to: '/users', label: t('Operators') },
		{ to: '/user-groups', label: t('User groups') },
	] },
	{ key: 'server', label: t('Server'), items: [
		{ to: '/info', label: t('Server info') },
	] },
]);

const orgGroups = computed(() => [
	{ key: 'account', label: t('Your account'), items: [
		{ to: '/profile', label: t('Profile') },
		{ to: '/api-tokens', label: t('API tokens') },
	] },
	{ key: 'people', label: t('People'), items: [
		{ to: '/users', label: t('Users') },
		{ to: '/user-groups', label: t('User groups') },
	] },
	{ key: 'devices', label: t('Devices'), items: [
		{ to: '/device-groups', label: t('Device groups') },
		...(deviceProfiles.value && isAdmin.value ? [{ to: '/device-profiles', label: t('Device profiles') }] : []),
		{ to: '/device-credentials', label: t('Device credentials') },
	] },
	{ key: 'storage', label: t('Secrets & storage'), items: [
		{ to: '/vault', label: t('Vault') },
		// Storage locations: everyone sees them; administrators with the vault permission change them.
		...(storage.value ? [{ to: '/cloud-storage', label: t('Cloud storage') }] : []),
	] },
	{ key: 'organization', label: t('Organization'), items: [
		// Export and deletion of the organization (servers with signup), and its single sign-on requirement (servers with
		// [oidc]): administrators. Its public ports setting: every member.
		...(!operator.value && (((signup.value || oidcEnabled.value) && isAdmin.value) || publicPorts.setting.value)
			? [{ to: '/organization', label: t('Organization') }]
			: []),
		...(agentAccess.available.value ? [{ to: '/agent-access', label: t('AI agents') }] : []),
		{ to: '/info', label: t('Server info') },
	] },
]);

const groups = computed(() => (operator.value ? operatorGroups.value : orgGroups.value));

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

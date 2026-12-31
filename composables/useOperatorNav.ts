import type { Component } from 'vue';
import { BarChart3, Building2, LayoutDashboard, LifeBuoy, Server, Settings, ShieldCheck } from 'lucide-vue-next';
import { docsFor } from '~/utils/docsPages';
import { shownSections, type NavSection } from '~/utils/navigation';

/** The operator console's menu (English only, like the console). */
export const useOperatorNav = () => {
	const { usage, billing, signup, organizations, tunnelActivity } = useCapabilities();
	const route = useRoute();

	const sections = computed(() => shownSections<Component>([
		{
			key: 'platform',
			label: 'Platform',
			items: [
				{ label: 'Overview', to: '/operator', icon: LayoutDashboard, exact: true },
				// An organization from signup to deletion, and what it asks for.
				{
					label: 'Organizations',
					icon: Building2,
					tabs: [
						{ label: 'Organizations', to: '/operator/organizations' },
						{ label: 'Signups', to: '/operator/signups', shown: signup.value },
						{ label: 'Invitations', to: '/operator/invitations' },
						// Requests for operator-enabled features (Procy storage, desktop recordings): servers with organizations.
						{ label: 'Feature requests', to: '/operator/requests', shown: organizations.value },
						{ label: 'Deletions', to: '/operator/deletions', shown: signup.value },
					],
				},
				{
					label: 'Usage & billing',
					icon: BarChart3,
					tabs: [
						{ label: 'Usage', to: '/operator/usage', shown: usage.value },
						{ label: 'Billing', to: '/operator/billing', shown: billing.value },
					],
				},
				// Cluster nodes are recorded on Postgres servers only (the same ones that offer organizations).
				{ label: 'Servers', to: '/operator/servers', icon: Server, shown: organizations.value },
				{
					label: 'Security',
					icon: ShieldCheck,
					tabs: [
						// Tunnel connections across organizations (clusters that record tunnel activity).
						{ label: 'Tunnel security', to: '/operator/tunnels', shown: organizations.value && tunnelActivity.value },
						{ label: 'Audit log', to: '/operator/audit' },
					],
				},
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
				// The docs of the page that is open.
				{ label: 'Docs', to: docsFor(route), icon: LifeBuoy, external: true },
			],
		},
	] satisfies NavSection<Component>[]));

	return { sections };
};

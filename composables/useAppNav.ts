import type { Component } from 'vue';
import { Archive, ArrowLeftRight, BarChart3, LifeBuoy, ListChecks, MessagesSquare, Monitor, Settings, ShieldCheck, Terminal } from 'lucide-vue-next';
import { docsPath } from '~/utils/docs';
import { docsFor } from '~/utils/docsPages';
import { t, tc } from '~/utils/i18n';
import { shownSections, type NavSection } from '~/utils/navigation';

/** The Procy community on Discord: questions, help and announcements. */
const COMMUNITY_URL = 'https://discord.gg/uyTU7WkCrx';

/** The menu of an organization's members. Platform operators have the console's own (useOperatorNav). */
export const useAppNav = () => {
	const { has, usage, billing, tunnelActivity, sessionRecording, backups } = useCapabilities();
	const { isAdmin } = useIsAdmin();
	const { can } = usePermissions();
	const accessRequests = useAccessRequests();
	const route = useRoute();

	// Computed: the labels follow the language.
	const sections = computed(() => shownSections<Component>([
		{
			key: 'operate',
			label: t('Operate'),
			items: [
				{ label: t('Devices'), to: '/dashboard', icon: Monitor },
				{
					label: tc('menu', 'Run'),
					icon: Terminal,
					tabs: [
						{ label: t('Execute'), to: '/execute' },
						{ label: t('Schedules'), to: '/schedules', shown: has('scheduled_jobs') },
						{ label: t('Script library'), to: '/library', shown: has('library') },
					],
				},
				{
					label: t('Tunnels'),
					icon: ArrowLeftRight,
					tabs: [
						{ label: t('Tunnels'), to: '/tunnels' },
						// Shown like the audit log (the server asks for the same auditlog permission), when the server records it.
						{ label: t('Tunnel activity'), to: '/tunnel-activity', shown: tunnelActivity.value },
					],
				},
				{ label: t('Backups'), to: '/backups', icon: Archive, shown: backups.value },
				// When some client group needs approved requests; the count is what waits for this user's answer.
				{ label: t('Access requests'), to: '/access-requests', icon: ShieldCheck, shown: accessRequests.enabled.value, badge: accessRequests.pendingToDecide.value },
				{
					label: t('Audit'),
					icon: ListChecks,
					tabs: [
						{ label: t('Audit log'), to: '/audits' },
						{ label: t('Recordings'), to: '/recordings', shown: sessionRecording.value && can('recordings') },
					],
				},
			],
		},
		{
			key: 'manage',
			items: [
				{
					label: t('Usage & billing'),
					icon: BarChart3,
					shown: isAdmin.value,
					tabs: [
						{ label: t('Usage'), to: '/usage', shown: usage.value },
						{ label: t('Billing'), to: '/billing', shown: billing.value },
					],
				},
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
				// The docs of the page that is open.
				{ label: t('Docs'), to: docsPath(docsFor(route)), icon: LifeBuoy, external: true },
				{ label: t('Community'), to: COMMUNITY_URL, icon: MessagesSquare, external: true },
			],
		},
	] satisfies NavSection<Component>[]));

	return { sections };
};

/**
 * The docs page that fits the page of the app that is open, for the menu's Docs link. Pages without a fitting one lead
 * to the docs' home page. Plain functions, tested in tests/docsPages.test.ts, which also checks that every page of the
 * app was thought of. The anchors are the same in every language of the docs.
 */
import { deviceTabOf } from './tunnelList.ts';

/** Public documentation; absolute so it also works on servers that don't host the docs. */
export const DOCS_HOME = 'https://procy.sh/docs/';

/** By address, for the page itself and the pages below it; the longest match counts. */
const PAGES: Readonly<Record<string, string>> = {
	'/dashboard': 'devices/',
	'/execute': 'automation/command-execution/',
	'/schedules': 'automation/schedules/',
	'/library': 'automation/scripts/',
	'/tunnels': 'remote-access/managing-tunnels/',
	'/tunnels/web': 'devices/direct-connections/#tunnels-from-web-pages',
	// The old address of the tunnels between devices, which leads to /tunnels.
	'/local-doors': 'remote-access/tunnels-between-devices/',
	'/tunnel-activity': 'remote-access/tunnel-activity/',
	'/backups': 'devices/backups/',
	'/access-requests': 'remote-access/access-requests/',
	'/recordings': 'remote-access/session-recording/',
	'/usage': 'hosted/billing-and-usage/#the-usage-page',
	'/billing': 'hosted/billing-and-usage/',
	'/profile': 'hosted/users/',
	'/users': 'hosted/users/',
	'/user-groups': 'hosted/permissions-model/',
	'/invitations': 'hosted/organizations/#invite-a-member',
	'/organization': 'hosted/organizations/',
	'/device-groups': 'devices/client-groups/',
	'/device-profiles': 'devices/device-profiles/',
	'/device-credentials': 'devices/install-and-run-a-client/',
	'/vault': 'automation/vault/',
	'/api-tokens': 'api-and-cli/api-authentication/',
	'/cloud-storage': 'remote-access/cloud-storage/',
	'/agent-access': 'automation/agent-access/',
	'/cli-login': 'api-and-cli/cli/',
	'/connect-application': 'devices/direct-connections/',
	'/operator': 'self-hosting/multi-tenancy/',
	'/operator/signups': 'self-hosting/multi-tenancy/#self-service-signup',
	'/operator/requests': 'self-hosting/multi-tenancy/#operator-enabled-features',
	'/operator/usage': 'self-hosting/payment-provider/',
	'/operator/billing': 'self-hosting/payment-provider/',
	'/operator/servers': 'self-hosting/postgres/#run-several-nodes',
	'/operator/tunnels': 'remote-access/tunnel-activity/#operator-checks',
};

/** The sections of a device's page (?tab=drives). The others, such as the overview, are about devices in general. */
const DEVICE_SECTIONS: Readonly<Record<string, string>> = {
	'monitoring': 'devices/monitoring/',
	'run': PAGES['/execute']!,
	'schedules': PAGES['/schedules']!,
	'files': 'automation/file-reception/',
	'drives': 'remote-access/drives/',
	'storage': PAGES['/cloud-storage']!,
	'tunnels': PAGES['/tunnels']!,
	'settings': PAGES['/device-profiles']!,
	'meta-data': 'remote-access/terminal/#credentials',
};

/** Every docs page the menu can lead to. */
export const DOCS_TARGETS: readonly string[] = [...new Set(
	[...Object.values(PAGES), ...Object.values(DEVICE_SECTIONS)],
)];

const pageOf = (path: string, tab: unknown): string => {
	// Static builds add a slash at the end, and addresses may be typed in any case.
	const at = path.toLowerCase().replace(/\/+$/, '');
	if (at.startsWith('/dashboard/')) {
		const section = deviceTabOf(tab);
		if (Object.hasOwn(DEVICE_SECTIONS, section)) return DEVICE_SECTIONS[section]!;
	}
	// One tunnel's own page (/tunnels/<id>) is a tunnel between devices.
	if (at.startsWith('/tunnels/') && at !== '/tunnels/web') return PAGES['/local-doors']!;
	for (let prefix = at; prefix; prefix = prefix.slice(0, prefix.lastIndexOf('/'))) {
		if (Object.hasOwn(PAGES, prefix)) return PAGES[prefix]!;
	}
	return '';
};

/** The docs for a page of the app, in English (docsPath gives the reader's language). */
export const docsFor = (route: { path: string; query?: Record<string, unknown> }): string =>
	`${DOCS_HOME}${pageOf(route.path, route.query?.tab)}`;

/**
 * Moving a device to another organization of the user (POST /api/v1/clients/{id}/move, Postgres servers; see the
 * server's OpenAPI paths/clients_{client_id}_move.yaml). The user must be an administrator of both organizations;
 * the server checks the target. Pure helpers, tested in tests/deviceMove.test.ts.
 */
import { t } from './i18n.ts';
import { currentOrg, showOrgSwitcher, type OrgRef } from './membership.ts';

/** The organizations a device of the current one can move to: every other one, by name. */
export const moveTargets = (orgs: OrgRef[] | null | undefined, currentId?: string | null): OrgRef[] => {
	if (!orgs?.length) return [];
	const current = currentOrg(orgs, currentId)?.id;
	if (!current) return [];
	return orgs.filter(o => o.id !== current).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
};

/**
 * Whether to offer "Move to organization…": the user belongs to more than one organization (the server's
 * membership API answered) and is an administrator here.
 */
export const canOfferMove = (orgs: OrgRef[] | null | undefined, isAdmin: boolean, currentId?: string | null): boolean =>
	isAdmin && showOrgSwitcher(orgs) && moveTargets(orgs, currentId).length > 0;

/** What the server reports about a move. */
export interface MovedClient {
	clientId: string;
	clientAuthId: string;
	from: string;
	to: string;
	storedTunnels: number;
}

/** The move response (`{ data: MovedClient }` or the bare object), or null when it isn't one. */
export const parseMovedClient = (raw: unknown): MovedClient | null => {
	const outer = raw && typeof raw === 'object' ? raw as Record<string, unknown> : null;
	const d = (outer?.data && typeof outer.data === 'object' ? outer.data : outer) as Record<string, unknown> | null;
	if (!d || typeof d.client_id !== 'string' || !d.client_id || typeof d.to !== 'string' || !d.to) return null;
	return {
		clientId: d.client_id,
		clientAuthId: typeof d.client_auth_id === 'string' ? d.client_auth_id : '',
		from: typeof d.from === 'string' ? d.from : '',
		to: d.to,
		storedTunnels: typeof d.stored_tunnels === 'number' && Number.isFinite(d.stored_tunnels) ? d.stored_tunnels : 0,
	};
};

/** What moves with the device (shown in the confirmation). */
export const movesWithDevice = (): string[] => [
	t('The device, with its name, tags and reported details'),
	t('Its client login, so it reconnects into the other organization by itself'),
	t('Its stored tunnels'),
];

/** What stays in the current organization as history. */
export const staysAsHistory = (): string[] => [
	t('Command and script results, schedules and job history'),
	t('Monitoring data, tunnel activity and connection history'),
	t('Usage up to now, and the audit log'),
];

/** The confirmation's note about what the move changes on the device's side. */
export const moveNotes = (online: boolean): string[] => [
	...(online ? [t('The device is online: its connection drops for a moment and it reconnects within about half a minute.')] : []),
	t('Its access rules (allowed user groups) are cleared: they name this organization’s groups.'),
	t('Device groups here no longer include it.'),
	t('The credentials saved for it are deleted: add them again in the other organization.'),
];

/** Success message of a move. */
export const movedMessage = (deviceName: string, target: OrgRef | undefined, targetId: string): string =>
	t('Moved {device} to {organization}', { device: deviceName, organization: target?.name || targetId });

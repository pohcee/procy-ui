/**
 * User groups together with device groups: who is in a group, which device groups allow it, what it reaches, and
 * what deleting it changes. Pure helpers (tested in tests/userGroupAccess.test.ts).
 */

export const ADMINISTRATORS = 'Administrators';

/** Usernames in the group, sorted. */
export const membersOf = (users: { username: string; groups?: string[] | null }[], group: string): string[] =>
	users.filter(u => (u.groups ?? []).includes(group)).map(u => u.username).sort((a, b) => a.localeCompare(b));

/** IDs of the device groups that allow the user group, sorted. */
export const clientGroupsAllowing = (groups: { id: string; allowed_user_groups?: string[] | null }[], userGroup: string): string[] =>
	groups.filter(g => (g.allowed_user_groups ?? []).includes(userGroup)).map(g => g.id).sort((a, b) => a.localeCompare(b));

/** The same values, whatever the order. */
export const sameSet = (a: string[], b: string[]): boolean => {
	const sa = new Set(a);
	const sb = new Set(b);
	return sa.size === sb.size && [...sa].every(v => sb.has(v));
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface UserGroupUsage {
	members: string[];
	clientGroups: string[];
	/** Devices whose own list has the group (known only on servers with `device_access`). */
	devices: { id: string; name: string }[];
}

/**
 * What deleting a user group changes, one line each. `removesReferences`: the server takes the name off device
 * groups and devices (servers with `device_access`); an older one leaves it, and a later group of the same name
 * would get that access.
 */
export function deleteConsequences(usage: UserGroupUsage, removesReferences: boolean): string[] {
	const lines: string[] = [];
	if (usage.members.length) lines.push(`${plural(usage.members.length, 'member loses', 'members lose')} the permissions it grants.`);
	if (usage.clientGroups.length) {
		lines.push(removesReferences
			? `It’s removed from ${plural(usage.clientGroups.length, 'device group')}: ${usage.clientGroups.join(', ')}.`
			: `${plural(usage.clientGroups.length, 'device group')} still name it: ${usage.clientGroups.join(', ')}. Remove it there, or a new group with this name gets their access.`);
	}
	if (usage.devices.length) {
		const names = usage.devices.map(d => d.name || d.id);
		const shown = names.length > 5 ? `${names.slice(0, 5).join(', ')} and ${names.length - 5} more` : names.join(', ');
		lines.push(`It’s removed from the own list of ${plural(usage.devices.length, 'device')}: ${shown}.`);
	}
	if (!lines.length) lines.push('It has no members and no device access.');
	return lines;
}

/** How many devices a user group reaches, in words. */
export const reachesText = (n: number | null | undefined, name: string): string => {
	if (name === ADMINISTRATORS) return 'Every device';
	if (n === null || n === undefined) return '—';
	return n ? plural(n, 'device') : 'No devices';
};

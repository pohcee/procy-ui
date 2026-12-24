/**
 * User groups together with device groups: who is in a group, which device groups allow it, what it reaches, and
 * what deleting it changes. Pure helpers (tested in tests/userGroupAccess.test.ts).
 */

import { t, tn } from './i18n.ts';

/** The name of the built-in group: data, the same in every language. */
export const ADMINISTRATORS = 'Administrators'; // i18n-ignore

/** A label and help that are looked up in the current language each time they are read. */
const info = (label: () => string, help: () => string): { label: string; help: string } => ({
	get label() {
		return label();
	},
	get help() {
		return help();
	},
});

/** What each permission lets members do, in words: a short label and a line of help. */
export const PERMISSION_INFO: Record<string, { label: string; help: string }> = {
	tunnels: info(() => t('Connect'), () => t('Open tunnels and remote desktops.')),
	commands: info(() => t('Run commands and scripts'), () => t('Run commands and scripts on the devices.')),
	uploads: info(() => t('Upload files'), () => t('Send files to the devices.')),
	monitoring: info(() => t('View monitoring'), () => t('See the devices\' monitoring data.')),
	scheduler: info(() => t('Manage schedules'), () => t('Create and change scheduled commands.')),
	vault: info(() => t('Use the vault'), () => t('Read and store secrets in the vault.')),
	auditlog: info(() => t('View the audit log'), () => t('See who did what.')),
	recordings: info(() => t('View recordings'), () => t('List and replay recorded sessions.')),
};

/** A permission's label, or its key for one this UI doesn't know. */
export const permissionLabel = (key: string): string => (Object.hasOwn(PERMISSION_INFO, key) ? PERMISSION_INFO[key]!.label : key);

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
	if (usage.members.length) lines.push(tn('{n} member loses the permissions it grants.', '{n} members lose the permissions it grants.', usage.members.length));
	if (usage.clientGroups.length) {
		const groups = usage.clientGroups.join(', ');
		lines.push(removesReferences
			? tn('It’s removed from {n} device group: {groups}.', 'It’s removed from {n} device groups: {groups}.', usage.clientGroups.length, { groups })
			: tn(
					'{n} device group still name it: {groups}. Remove it there, or a new group with this name gets their access.',
					'{n} device groups still name it: {groups}. Remove it there, or a new group with this name gets their access.',
					usage.clientGroups.length, { groups },
				));
	}
	if (usage.devices.length) {
		const names = usage.devices.map(d => d.name || d.id);
		const shown = names.length > 5
			? tn('{names} and {n} more', '{names} and {n} more', names.length - 5, { names: names.slice(0, 5).join(', ') })
			: names.join(', ');
		lines.push(tn('It’s removed from the own list of {n} device: {devices}.', 'It’s removed from the own list of {n} devices: {devices}.', usage.devices.length, { devices: shown }));
	}
	if (!lines.length) lines.push(t('It has no members and no device access.'));
	return lines;
}

/** How many devices a user group reaches, in words. */
export const reachesText = (n: number | null | undefined, name: string): string => {
	if (name === ADMINISTRATORS) return t('Every device');
	if (n === null || n === undefined) return '—';
	return n ? tn('{n} device', '{n} devices', n) : t('No devices');
};

/** reachesText inside a sentence: "every device", "3 devices", "no devices". */
const reachesWords = (n: number | null | undefined, name: string): string => {
	if (name === ADMINISTRATORS) return t('every device');
	if (n === null || n === undefined) return '—';
	return n ? tn('{n} device', '{n} devices', n) : t('no devices');
};

/** "reaches 3 devices", after the members in the list of user groups. */
export const reachesPhrase = (n: number | null | undefined, name: string): string => t('reaches {devices}', { devices: reachesWords(n, name) });

/** "Reaches 3 devices in all (as saved)." */
export const reachesInAll = (n: number | null | undefined, name: string): string => t('Reaches {devices} in all (as saved).', { devices: reachesWords(n, name) });

/**
 * Settings of devices kept on the server: device profiles (/device-profiles), which are for device groups and single
 * devices, and a device's own settings (/clients/{id}/settings). The parsers of the answers, the form, and the words the
 * pages show. For each setting the first that sets it counts: the device's own, the profiles in their order, the
 * device's rport.conf. Pure helpers, tested in tests/deviceProfiles.test.ts.
 */
import { apiErrorMessage } from './apiError.ts';
import { apiErrorCode } from './billing.ts';
import { intlLocale, t, tc, tn } from './i18n.ts';
import {
	parseProfileStorage, parseStorageDevices, type ProfileStorage, type ProfileStorageDevice, type storageInput,
} from './profileStorage.ts';
import { parseProfileTunnels, parseTunnelDevices, type ProfileTunnel, type ProfileTunnelDevice } from './profileTunnels.ts';

export const DEVICE_PROFILES_DOCS_URL = 'https://procy.sh/docs/devices/device-profiles/';

/** The server's limits (share/devicesettings, server/deviceprofiles). */
export const MIN_INTERVAL_S = 60;
export const MAX_INTERVAL_S = 3600;
export const MAX_MBPS = 1_000_000;
export const MAX_FS_TYPES = 50;
export const MAX_FS_PATHS = 100;
export const MAX_PROFILES = 100;

/** What a client measures when nothing sets it (the client's default). */
export const DEFAULT_FS_TYPES = ['ext3', 'ext4', 'xfs', 'jfs', 'ntfs', 'btrfs', 'hfs', 'apfs', 'exfat', 'smbfs', 'nfs'];

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown): string[] => list(v).map(str).filter(Boolean);

// ---- The API ----

export interface Card { name: string; max_mbps?: number }
export type NetworkMode = 'auto' | 'off' | 'cards';
export interface NetworkSetting { mode: NetworkMode; lan?: Card; wan?: Card }

/** What a profile or a device sets; what is left out is left to the next. */
export interface MonitoringSettings {
	enabled?: boolean;
	interval_s?: number;
	fs_type_include?: string[];
	fs_path_exclude?: string[];
	network?: NetworkSetting;
}
export interface DeviceSettings { monitoring?: MonitoringSettings }

export const SETTINGS = [
	'monitoring.enabled', 'monitoring.interval_s', 'monitoring.fs_type_include', 'monitoring.fs_path_exclude', 'monitoring.network',
] as const;
export type SettingName = typeof SETTINGS[number];

export const SETTINGS_STATES = ['applied', 'problem', 'pending', 'offline', 'needs_update', 'refused'] as const;
export type SettingsState = typeof SETTINGS_STATES[number];

export interface ProfileDevice { clientId: string; name: string; state: SettingsState | '' }

export interface DeviceProfile {
	id: string;
	name: string;
	description: string;
	groupIds: string[];
	clientIds: string[];
	settings: DeviceSettings;
	numDevices: number;
	/** The tunnels between devices that each of its devices gets one of. */
	tunnels: ProfileTunnel[];
	/** The answer said what its tunnels are; a server before profile_tunnels, also one of several nodes, doesn't. */
	tunnelsKnown: boolean;
	/** The copies and cloud drives that each of its devices gets one of. */
	storage: ProfileStorage;
	/** The answer said what they are; as tunnelsKnown. */
	storageKnown: boolean;
	/** Only in the answer for one profile. */
	devices: ProfileDevice[];
	/** What became of the tunnels on each device; only in the answer for one profile. */
	tunnelDevices: ProfileTunnelDevice[];
	/** What became of the copies and cloud drives on each device; as tunnelDevices. */
	storageDevices: ProfileStorageDevice[];
}

export interface DeviceProfileInput {
	name: string;
	description: string;
	client_group_ids: string[];
	client_ids: string[];
	settings: DeviceSettings;
	/** Only to a server with the capability profile_tunnels: another refuses it. */
	tunnels?: ProfileTunnel[];
	/** Only to a server with the capability profile_storage. */
	storage?: ReturnType<typeof storageInput>;
}

export interface NetworkCard { name: string; addresses: string[]; up: boolean; defaultRoute: boolean; speedMbps: number }

export interface EffectiveSetting { setting: SettingName; value: unknown; source: 'device' | 'profile'; profileId: string; profileName: string }

export interface RunningMonitoring { enabled: boolean; intervalS: number; fsTypes: string[]; fsPaths: string[]; lan: Card | null; wan: Card | null }

/** A device's settings and what became of them. */
export interface DeviceSettingsView {
	state: SettingsState | '';
	message: string;
	own: DeviceSettings;
	profiles: { id: string; name: string }[];
	effective: EffectiveSetting[];
	/** As the device answered last; null: it never did. */
	running: RunningMonitoring | null;
	networkCards: NetworkCard[];
	problems: { setting: string; message: string }[];
	appliedAt: string;
}

const parseState = (v: unknown): SettingsState | '' => ((SETTINGS_STATES as readonly unknown[]).includes(v) ? v as SettingsState : '');
const parseSettings = (v: unknown): DeviceSettings => (obj(v) ?? {}) as DeviceSettings;
const parseCard = (v: unknown): Card | null => {
	const o = obj(v);
	const name = str(o?.name);
	return name ? { name, max_mbps: num(o?.max_mbps) } : null;
};

export const parseProfile = (raw: unknown): DeviceProfile | null => {
	const o = obj(raw);
	const id = str(o?.id);
	if (!o || !id) return null;
	const devices = list(o.devices).flatMap((d): ProfileDevice[] => {
		const x = obj(d);
		const clientId = str(x?.client_id);
		return clientId ? [{ clientId, name: str(x?.name) || clientId, state: parseState(x?.state) }] : [];
	});
	return {
		id,
		name: str(o.name) || id,
		description: str(o.description),
		groupIds: strings(o.client_group_ids),
		clientIds: strings(o.client_ids),
		settings: parseSettings(o.settings),
		numDevices: num(o.num_devices),
		tunnels: parseProfileTunnels(o.tunnels),
		tunnelsKnown: Array.isArray(o.tunnels),
		storage: parseProfileStorage(o.storage),
		storageKnown: !!obj(o.storage),
		devices,
		tunnelDevices: parseTunnelDevices(o.tunnel_devices),
		storageDevices: parseStorageDevices(o.storage_devices),
	};
};

/** The profiles in their order; null when the answer is no list. */
export const parseProfiles = (raw: unknown): DeviceProfile[] | null => {
	const data = obj(raw)?.data;
	return Array.isArray(data) ? data.map(parseProfile).filter((p): p is DeviceProfile => !!p) : null;
};

export const parseDeviceSettings = (raw: unknown): DeviceSettingsView | null => {
	const o = obj(raw);
	if (!o || typeof o.state !== 'string') return null;
	const m = obj(obj(o.running)?.monitoring);
	return {
		state: parseState(o.state),
		message: str(o.message),
		own: parseSettings(o.own),
		profiles: list(o.profiles).flatMap((p) => {
			const x = obj(p);
			const id = str(x?.id);
			return id ? [{ id, name: str(x?.name) || id }] : [];
		}),
		effective: list(o.effective).flatMap((e): EffectiveSetting[] => {
			const x = obj(e);
			const setting = x?.setting as SettingName;
			if (!x || !SETTINGS.includes(setting)) return [];
			return [{
				setting, value: x.value, source: x.source === 'device' ? 'device' : 'profile',
				profileId: str(x.profile_id), profileName: str(x.profile_name) || str(x.profile_id),
			}];
		}),
		running: m
			? {
					enabled: m.enabled === true, intervalS: num(m.interval_s), fsTypes: strings(m.fs_type_include), fsPaths: strings(m.fs_path_exclude),
					lan: parseCard(m.lan), wan: parseCard(m.wan),
				}
			: null,
		networkCards: list(o.network_cards).flatMap((c): NetworkCard[] => {
			const x = obj(c);
			const name = str(x?.name);
			return name ? [{ name, addresses: strings(x?.addresses), up: x?.up === true, defaultRoute: x?.default_route === true, speedMbps: num(x?.speed_mbps) }] : [];
		}),
		problems: list(o.problems).flatMap((p) => {
			const x = obj(p);
			return x ? [{ setting: str(x.setting), message: str(x.message) }] : [];
		}),
		appliedAt: str(o.applied_at),
	};
};

// ---- Words ----

export const settingName = (s: SettingName): string => {
	switch (s) {
		case 'monitoring.enabled': return t('Monitoring');
		case 'monitoring.interval_s': return t('Measure every');
		case 'monitoring.fs_type_include': return t('File system types');
		case 'monitoring.fs_path_exclude': return t('Drives and mount points left out');
		case 'monitoring.network': return t('Network cards');
	}
};

const and = (values: string[]): string => new Intl.ListFormat(intlLocale('en'), { type: 'conjunction' }).format(values);

const intervalText = (s: number): string => (s >= 120 && s % 60 === 0 ? tn('{n} minute', '{n} minutes', s / 60) : tn('{n} second', '{n} seconds', s));

const cardText = (kind: 'LAN' | 'WAN', c: Card): string => (c.max_mbps ? `${kind}: ${c.name} (${t('{n} Mbit/s', { n: c.max_mbps })})` : `${kind}: ${c.name}`);

const networkText = (n: NetworkSetting): string => {
	if (n.mode === 'off') return tc('network cards', 'None');
	if (n.mode === 'cards') return [n.lan && cardText('LAN', n.lan), n.wan && cardText('WAN', n.wan)].filter(Boolean).join(' · ');
	return t('The card with the default route');
};

/** The value of a setting in words; '' for a value this UI doesn't know. */
export const valueText = (setting: SettingName, value: unknown): string => {
	switch (setting) {
		case 'monitoring.enabled': return typeof value === 'boolean' ? (value ? t('On') : t('Off')) : '';
		case 'monitoring.interval_s': return typeof value === 'number' ? intervalText(value) : '';
		case 'monitoring.fs_type_include': return Array.isArray(value) ? strings(value).join(', ') : '';
		case 'monitoring.fs_path_exclude': return Array.isArray(value) ? strings(value).join(', ') || tc('drives', 'None') : '';
		case 'monitoring.network': return obj(value) ? networkText(value as NetworkSetting) : '';
	}
};

const KEYS: Record<SettingName, keyof MonitoringSettings> = {
	'monitoring.enabled': 'enabled',
	'monitoring.interval_s': 'interval_s',
	'monitoring.fs_type_include': 'fs_type_include',
	'monitoring.fs_path_exclude': 'fs_path_exclude',
	'monitoring.network': 'network',
};

/** What the settings set, in the order of SETTINGS. */
export const settingLines = (s: DeviceSettings): { setting: SettingName; name: string; value: string }[] => SETTINGS.flatMap((setting) => {
	const value = s.monitoring?.[KEYS[setting]];
	return value === undefined || value === null ? [] : [{ setting, name: settingName(setting), value: valueText(setting, value) }];
});

export const setsNothing = (s: DeviceSettings): boolean => settingLines(s).length === 0;

const runningText = (setting: SettingName, r: RunningMonitoring): string => {
	switch (setting) {
		case 'monitoring.enabled': return valueText(setting, r.enabled);
		case 'monitoring.interval_s': return valueText(setting, r.intervalS);
		case 'monitoring.fs_type_include': return valueText(setting, r.fsTypes);
		case 'monitoring.fs_path_exclude': return valueText(setting, r.fsPaths);
		case 'monitoring.network': {
			if (!r.lan && !r.wan) return tc('network cards', 'None');
			return networkText({ mode: 'cards', lan: r.lan ?? undefined, wan: r.wan ?? undefined });
		}
	}
};

export interface SettingRow {
	setting: SettingName;
	name: string;
	/** '' when it isn't known: only the device's file sets it, and the device hasn't said. */
	value: string;
	/** Which card "the default route" is on this device, when it runs with that. */
	detail: string;
	source: 'device' | 'profile' | 'file';
	profile: { id: string; name: string } | null;
	problem: string;
}

/**
 * Each setting of a device: its value and where it comes from. While what the server sets isn't what the device runs
 * (offline, being sent), the value is the one that is set; the file's values are those the device answered last. A device
 * that takes no settings from the server has only its file.
 */
export const settingRows = (v: DeviceSettingsView): SettingRow[] => {
	const takes = v.state !== 'needs_update' && v.state !== 'refused';
	return SETTINGS.map((setting) => {
		const e = v.effective.find(x => x.setting === setting);
		const running = v.running ? runningText(setting, v.running) : '';
		const row: SettingRow = { setting, name: settingName(setting), value: running, detail: '', source: 'file', profile: null, problem: '' };
		// it is sent nothing, and what its file says isn't known here
		if (!takes) return { ...row, value: '' };
		// with neither: what the server sets is no longer, or not yet, what runs
		if (!e) return v.state === 'applied' || v.state === 'problem' ? row : { ...row, value: '' };
		row.source = e.source;
		if (e.source === 'profile') row.profile = { id: e.profileId, name: e.profileName };
		row.value = valueText(setting, e.value);
		row.problem = v.problems.find(p => p.setting === setting)?.message ?? '';
		if (setting === 'monitoring.network' && v.state === 'applied' && obj(e.value)?.mode === 'auto') row.detail = running;
		return row;
	});
};

export type SettingsTone = 'ok' | 'warn' | 'muted';

export const stateWord = (s: SettingsState | ''): string => {
	switch (s) {
		case 'applied': return t('Applied');
		case 'problem': return t('Problem');
		case 'pending': return t('Being sent');
		case 'offline': return t('Waiting for the device');
		case 'needs_update': return t('Needs an update');
		case 'refused': return t('Refused by the device');
		default: return t('Unknown');
	}
};

export const stateTone = (s: SettingsState | ''): SettingsTone => (s === 'applied' ? 'ok' : s === 'problem' || s === 'needs_update' || s === 'refused' ? 'warn' : 'muted');

/** What the state means for the device, and what to do about it. */
export const stateText = (s: SettingsState | ''): string => {
	switch (s) {
		case 'applied': return t('The device runs with these settings.');
		case 'problem': return t('The device can’t use everything that is set here.');
		case 'pending': return t('The settings are on their way to the device.');
		case 'offline': return t('The device is offline. It gets the settings when it connects.');
		case 'needs_update': return t('This device’s Procy client is too old for settings from the server, so its rport.conf decides. Update the client to version 0.47.0 or later.');
		case 'refused': return t('This device’s rport.conf refuses settings from the server (settings_from_server = false), so the file decides.');
		default: return '';
	}
};

/** "eth0 · 10.0.0.5 · default route · 1,000 Mbit/s" */
export const cardLine = (c: NetworkCard): string => [
	c.name,
	...c.addresses.slice(0, 2),
	...(c.defaultRoute ? [t('default route')] : []),
	...(c.speedMbps ? [t('{n} Mbit/s', { n: c.speedMbps })] : []),
	...(c.up ? [] : [tc('card', 'off')]),
].join(' · ');

/** "device groups a and b, and 2 devices"; '' for a profile for nothing. */
export const targetsText = (p: Pick<DeviceProfile, 'groupIds' | 'clientIds'>): string => and([
	...p.groupIds,
	...(p.clientIds.length ? [tn('{n} single device', '{n} single devices', p.clientIds.length)] : []),
]);

// ---- The form ----

export interface CardForm { name: string; mbps: string }

/** Each setting with whether it is set here. */
export interface SettingsForm {
	enabled: { on: boolean; value: boolean };
	interval: { on: boolean; value: string };
	fsTypes: { on: boolean; value: string[] };
	fsPaths: { on: boolean; value: string[] };
	network: { on: boolean; mode: NetworkMode; lan: CardForm; wan: CardForm };
}

const cardForm = (c?: Card): CardForm => ({ name: c?.name ?? '', mbps: c?.max_mbps ? String(c.max_mbps) : '' });

export const formFromSettings = (s: DeviceSettings): SettingsForm => {
	const m = s.monitoring ?? {};
	return {
		enabled: { on: m.enabled !== undefined, value: m.enabled ?? true },
		interval: { on: m.interval_s !== undefined, value: String(m.interval_s ?? MIN_INTERVAL_S) },
		fsTypes: { on: m.fs_type_include !== undefined, value: [...(m.fs_type_include ?? DEFAULT_FS_TYPES)] },
		fsPaths: { on: m.fs_path_exclude !== undefined, value: [...(m.fs_path_exclude ?? [])] },
		network: { on: m.network !== undefined, mode: m.network?.mode ?? 'auto', lan: cardForm(m.network?.lan), wan: cardForm(m.network?.wan) },
	};
};

const wholeNumber = (v: string | number): number => (/^\d+$/.test(String(v).trim()) ? Number(v) : Number.NaN);

/** The first problem of each setting that is set (the server's rules). */
export const formProblems = (f: SettingsForm): Partial<Record<SettingName, string>> => {
	const out: Partial<Record<SettingName, string>> = {};
	const s = wholeNumber(f.interval.value);
	if (f.interval.on && !(s >= MIN_INTERVAL_S && s <= MAX_INTERVAL_S)) {
		out['monitoring.interval_s'] = t('Enter {min} to {max} seconds.', { min: MIN_INTERVAL_S, max: MAX_INTERVAL_S });
	}
	if (f.fsTypes.on && !f.fsTypes.value.length) out['monitoring.fs_type_include'] = t('Enter at least one file system type.');
	else if (f.fsTypes.on && f.fsTypes.value.length > MAX_FS_TYPES) out['monitoring.fs_type_include'] = t('At most {n} entries.', { n: MAX_FS_TYPES });
	if (f.fsPaths.on && f.fsPaths.value.length > MAX_FS_PATHS) out['monitoring.fs_path_exclude'] = t('At most {n} entries.', { n: MAX_FS_PATHS });
	if (f.network.on && f.network.mode === 'cards') {
		const cards = [f.network.lan, f.network.wan];
		if (cards.some(c => !c.name.trim() && String(c.mbps).trim())) out['monitoring.network'] = t('Enter the card the speed belongs to.');
		else if (!cards.some(c => c.name.trim())) out['monitoring.network'] = t('Enter a LAN card, a WAN card or both.');
		else if (cards.some(c => String(c.mbps).trim() && !(wholeNumber(c.mbps) >= 1 && wholeNumber(c.mbps) <= MAX_MBPS))) {
			out['monitoring.network'] = t('Enter the speed as a whole number of Mbit/s, or leave it empty.');
		}
	}
	return out;
};

const cardFrom = (c: CardForm): Card | undefined => {
	const name = c.name.trim();
	if (!name) return undefined;
	return String(c.mbps).trim() ? { name, max_mbps: Number(c.mbps) } : { name };
};

/** What the form sets. Settings of `original` that this UI doesn't know (a newer server's) stay as they are. */
export const settingsFromForm = (f: SettingsForm, original: DeviceSettings = {}): DeviceSettings => {
	const { enabled: _e, interval_s: _i, fs_type_include: _t, fs_path_exclude: _p, network: _n, ...unknown } = original.monitoring ?? {};
	const m: MonitoringSettings = { ...unknown };
	if (f.enabled.on) m.enabled = f.enabled.value;
	if (f.interval.on) m.interval_s = Number(f.interval.value);
	if (f.fsTypes.on) m.fs_type_include = [...f.fsTypes.value];
	if (f.fsPaths.on) m.fs_path_exclude = [...f.fsPaths.value];
	if (f.network.on) {
		m.network = { mode: f.network.mode };
		if (f.network.mode === 'cards') {
			const lan = cardFrom(f.network.lan);
			const wan = cardFrom(f.network.wan);
			if (lan) m.network.lan = lan;
			if (wan) m.network.wan = wan;
		}
	}
	const { monitoring: _m, ...rest } = original;
	return Object.keys(m).length ? { ...rest, monitoring: m } : rest;
};

// ---- Order, errors ----

/** The ids with the one at `index` moved by `by`; null when it can't move that way. */
export const movedIds = (ids: string[], index: number, by: -1 | 1): string[] | null => {
	const to = index + by;
	if (index < 0 || index >= ids.length || to < 0 || to >= ids.length) return null;
	const out = [...ids];
	[out[index], out[to]] = [out[to]!, out[index]!];
	return out;
};

export const profileErrorMessage = (e: unknown): string => {
	switch (apiErrorCode(e)) {
		case 'name_taken': return t('Another device profile has this name.');
		case 'too_many': return t('An organization can have at most {n} device profiles.', { n: MAX_PROFILES });
		case 'order_changed': return t('Someone changed the device profiles meanwhile. The list was loaded again.');
		case 'unknown_group': return t('One of the device groups no longer exists. Remove it and save again.');
		case 'unknown_client': return t('One of the devices no longer exists. Remove it and save again.');
		case 'tunnels_off': return t('Tunnels between devices are turned off on this server.');
		case 'storage_off': return t('Cloud storage is turned off on this server.');
		case 'unknown_location': return t('One of the storage locations no longer exists, or shared storage is turned off. Choose another one and save again.');
		default: return apiErrorMessage(e);
	}
};

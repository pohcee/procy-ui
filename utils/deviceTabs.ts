/**
 * The tabs of a device's page. A tab holds one or more sections; the address names the section (?tab=drives), so links
 * from before the sections were grouped still open the right one. Tested in tests/deviceTabs.test.ts.
 */
import { deviceTabOf } from './tunnelList.ts';

export interface DeviceSection { id: string; label: string }
export interface DeviceTab { id: string; label: string; sections: DeviceSection[] }

/** The tabs with the offered sections only. A tab with one section left takes that section's name. */
export const offeredTabs = (tabs: DeviceTab[], offered: (section: string) => boolean): DeviceTab[] => tabs.flatMap((tab) => {
	const sections = tab.sections.filter(section => offered(section.id));
	const first = sections[0];
	if (!first) return [];
	const alone = sections.length === 1 && tab.sections.length > 1;
	return [{ ...tab, label: alone ? first.label : tab.label, sections }];
});

/** The section the address asks for; the first tab's when it isn't offered. */
export const sectionOf = (tabs: DeviceTab[], query: unknown): string => {
	const asked = deviceTabOf(query);
	const sections = tabs.flatMap(tab => tab.sections);
	return (sections.find(section => section.id === asked) ?? sections[0])?.id ?? 'overview';
};

export const tabOfSection = (tabs: DeviceTab[], section: string): DeviceTab | undefined =>
	tabs.find(tab => tab.sections.some(s => s.id === section));

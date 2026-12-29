/**
 * The main menu: its items, and the pages that belong together under one item. Such pages keep their own addresses and
 * show under the item when it is open (components/app/NavMenu.vue). Plain functions, tested in tests/navigation.test.ts; the
 * menus themselves are composables/useAppNav.ts and useOperatorNav.ts.
 */

/** A page under a menu item. */
export interface NavTab {
	label: string;
	to: string;
	/** False: the server doesn't offer it, or it isn't this user's. */
	shown?: boolean;
}

export interface NavItem<Icon = unknown> {
	label: string;
	icon: Icon;
	/** The page of an item without tabs. With tabs the item leads to the first one shown. */
	to?: string;
	tabs?: NavTab[];
	shown?: boolean;
	/** Extra route prefixes that highlight this item. */
	match?: string[];
	/** Highlight only on this exact path (/operator would otherwise match every console page). */
	exact?: boolean;
	/** Opens outside the app, in a new tab. */
	external?: boolean;
	/** A count beside the label, hidden at 0. */
	badge?: number;
}

export interface NavSection<Icon = unknown> {
	key: string;
	label?: string;
	items: NavItem<Icon>[];
	/** Kept at the bottom of the sidebar. */
	pinned?: boolean;
}

/** An item as the menu shows it: where it leads, and the tabs that are offered. */
export type ShownItem<Icon = unknown> = NavItem<Icon> & { to: string; tabs: NavTab[] };
export type ShownSection<Icon = unknown> = Omit<NavSection<Icon>, 'items'> & { items: ShownItem<Icon>[] };

/** /Tunnel-Activity/ (static builds) and /tunnel-activity are one page. */
const clean = (path: string) => path.toLowerCase().replace(/\/+$/, '') || '/';

/** What is offered, without empty items and sections. An item with one tab left is that page, under its own name. */
export const shownSections = <Icon>(sections: NavSection<Icon>[]): ShownSection<Icon>[] => sections
	.map(section => ({
		...section,
		items: section.items.flatMap((item): ShownItem<Icon>[] => {
			if (item.shown === false) return [];
			if (!item.tabs) return item.to ? [{ ...item, to: item.to, tabs: [] }] : [];
			const tabs = item.tabs.filter(tab => tab.shown !== false);
			const first = tabs[0];
			if (!first) return [];
			return [{ ...item, to: first.to, label: tabs.length > 1 ? item.label : first.label, tabs }];
		}),
	}))
	.filter(section => section.items.length);

/** Whether the item is marked on this path: its page, a tab, or a page below them (/tunnels/<id>). */
export const isActiveItem = (item: ShownItem, path: string): boolean => {
	if (item.external) return false;
	const at = clean(path);
	if (item.exact) return at === item.to;
	return [item.to, ...item.tabs.map(tab => tab.to), ...(item.match ?? [])].some(prefix => at === prefix || at.startsWith(`${prefix}/`));
};

/** The page under the item that this path is, or is below: /tunnels/<id> is under Tunnels. */
export const currentTab = (item: ShownItem, path: string): NavTab | null => {
	const at = clean(path);
	return item.tabs.find(tab => at === tab.to || at.startsWith(`${tab.to}/`)) ?? null;
};

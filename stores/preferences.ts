import { defineStore } from 'pinia';

/** Settings of terminals opened in the browser. */
export interface TerminalPreferences {
	font_size: number;
	colors: string;
	cursor: 'block' | 'underline' | 'bar';
	cursor_blink: boolean;
	scrollback: number;
	copy_on_select: boolean;
}

export const TERMINAL_DEFAULTS: TerminalPreferences = {
	font_size: 14, colors: 'match', cursor: 'block', cursor_blink: true, scrollback: 5000, copy_on_select: false,
};

const KEY = 'procy-terminal-preferences';

const stored = (): Partial<TerminalPreferences> => {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<TerminalPreferences>;
	}
	catch {
		return {};
	}
};

/** The user's preferences. Kept in this browser until the server stores them. */
export const usePreferencesStore = defineStore('preferences', {
	state: () => ({
		terminal: { ...TERMINAL_DEFAULTS, ...stored() } as TerminalPreferences,
	}),
	actions: {
		async saveTerminal(patch: Partial<TerminalPreferences>): Promise<void> {
			this.terminal = { ...this.terminal, ...patch };
			try {
				localStorage.setItem(KEY, JSON.stringify(this.terminal));
			}
			catch {
				// No storage: the change lasts until the page is closed.
			}
		},
	},
});

/**
 * Passphrases of the user's SSH keys that this tab may use again, by key id. They are in the memory of the page only:
 * gone when it is closed or loaded again, and on signing out.
 */
const known = new Map<number, string>();
/** Those that were typed but haven't opened their key yet. */
const tried = new Map<number, string>();

export const keyPassphrases = {
	get: (keyId: number): string | undefined => known.get(keyId),
	/** Remembers a passphrase once `worked` says that it is right. */
	remember: (keyId: number, passphrase: string): void => {
		tried.set(keyId, passphrase);
	},
	/** A terminal signed in with this key, or with none. What was typed for another key wasn't right, or not used. */
	worked: (keyId: number | null): void => {
		const passphrase = keyId === null ? undefined : tried.get(keyId);
		if (keyId !== null && passphrase !== undefined) known.set(keyId, passphrase);
		tried.clear();
	},
	forget: (keyId: number): void => {
		known.delete(keyId);
		tried.delete(keyId);
	},
	clear: (): void => {
		known.clear();
		tried.clear();
	},
};

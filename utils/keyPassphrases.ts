/**
 * Passphrases of the user's SSH keys that this tab may use again, by key id. They are in the memory of the page only:
 * gone when it is closed or loaded again, and on signing out.
 */
const known = new Map<number, string>();

export const keyPassphrases = {
	get: (keyId: number): string | undefined => known.get(keyId),
	remember: (keyId: number, passphrase: string): void => {
		known.set(keyId, passphrase);
	},
	forget: (keyId: number): void => {
		known.delete(keyId);
	},
	clear: (): void => known.clear(),
};

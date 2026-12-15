/**
 * Copies text. The clipboard API is missing on plain http and refused without a click in some browsers, so fall back
 * to the older copy command. Returns whether it worked.
 */
export const copyText = async (text: string): Promise<boolean> => {
	try {
		if (navigator.clipboard?.writeText) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	}
	catch {
		// Refused: try the older way.
	}
	const focused = document.activeElement as HTMLElement | null;
	const area = document.createElement('textarea');
	area.value = text;
	area.readOnly = true;
	area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
	// An open dialog keeps the focus inside, so the text has to be there to be selected.
	(focused?.closest('[role="dialog"]') ?? document.body).appendChild(area);
	area.select();
	try {
		return document.execCommand('copy');
	}
	catch {
		return false;
	}
	finally {
		area.remove();
		focused?.focus({ preventScroll: true });
	}
};

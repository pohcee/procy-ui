/** Saves a file in the browser (a Blob URL, released right after). */
export const downloadBlob = (blob: Blob, fileName: string): void => {
	const url = URL.createObjectURL(blob);
	try {
		const a = document.createElement('a');
		a.href = url;
		a.download = fileName;
		a.rel = 'noopener';
		document.body.appendChild(a);
		a.click();
		a.remove();
	}
	finally {
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
};

/** Saves data as a pretty-printed JSON file. */
export const downloadJson = (data: unknown, fileName: string): void =>
	downloadBlob(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' }), fileName);

/** Saves plain text. */
export const downloadText = (text: string, fileName: string): void =>
	downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), fileName);

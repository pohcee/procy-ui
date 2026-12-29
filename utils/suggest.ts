/** The choices of a filter field (components/operate/OpCombobox.vue), and what a text typed into it means. */

export interface Suggestion {
	/** What the filter gets. */
	value: string;
	label: string;
	/** Shown small next to the label, and searched too, e.g. the ID of a device. */
	meta?: string;
}

const fold = (s: string) => s.trim().toLowerCase();

/** The choices that have the text: the same as it first, then those that start with it, then the others, each in their order. */
export const matchSuggestions = <S extends Suggestion>(options: readonly S[], text: string): S[] => {
	const q = fold(text);
	if (!q) return [...options];
	const rank = (o: S): number => {
		const label = fold(o.label);
		const value = fold(o.value);
		if (label === q || value === q) return 0;
		if (label.startsWith(q) || value.startsWith(q)) return 1;
		return label.includes(q) || value.includes(q) || fold(o.meta ?? '').includes(q) ? 2 : 3;
	};
	return options.map(o => ({ o, r: rank(o) })).filter(x => x.r < 3).sort((a, b) => a.r - b.r).map(x => x.o);
};

/**
 * The value of a typed text. Of a complete list (`strict`) it is the best match, or `current` when nothing matches;
 * otherwise the text itself counts. `wildcards`: a text with * always counts as it is.
 */
export const settleSuggestion = (
	options: readonly Suggestion[], text: string, current: string, { strict = false, wildcards = false } = {},
): string => {
	const typed = text.trim();
	if (!typed) return '';
	if (wildcards && typed.includes('*')) return typed;
	const best = matchSuggestions(options, typed)[0];
	if (best && (strict || [fold(best.label), fold(best.value)].includes(fold(typed)))) return best.value;
	return strict ? current : typed;
};

/** Plain values as choices, each once, in the order of the language. */
export const toSuggestions = (values: readonly (string | null | undefined)[]): Suggestion[] =>
	[...new Set(values.filter((v): v is string => !!v))]
		.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
		.map(v => ({ value: v, label: v }));

/** Devices as choices by name, each once; the ID shows where it isn't the name. */
export const deviceSuggestions = (devices: readonly { id: string; name?: string }[]): Suggestion[] => {
	const names = new Map<string, string>();
	for (const d of devices) if (d.id && !names.get(d.id)) names.set(d.id, d.name ?? '');
	return [...names]
		.map(([id, name]) => ({ value: id, label: name || id, ...(name && name !== id ? { meta: id } : {}) }))
		.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
};

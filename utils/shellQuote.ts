/**
 * Writes one argument of a command so that a shell passes it on unchanged. Line breaks and other control characters
 * have no safe form in all of them: leave them out before. Tested in tests/shellQuote.test.ts.
 */

/** Linux and macOS: sh, bash and zsh. */
export const posixWord = (word: string): string =>
	(/^[\w./:@+-][\w./:@+=-]*$/.test(word) ? word : `'${word.replaceAll('\'', '\'\\\'\'')}'`);

/** Means nothing special in cmd.exe or PowerShell, which would split a word such as -a.b. */
const WINDOWS_PLAIN = /^(?:[\w./\\:][\w./\\:-]*|--[a-z][a-z-]*)$/;

/**
 * The Windows command prompt. %NAME% is replaced inside of quotes too, so each % stands outside of them behind a caret;
 * a backslash counts as an escape only before a quote.
 */
export const cmdWord = (word: string): string => {
	if (WINDOWS_PLAIN.test(word)) return word;
	const quoted = word
		.replace(/(\\*)"/g, '$1$1\u0000')
		.replace(/(\\*)%/g, '$1$1"^%"')
		.replace(/(\\+)$/, '$1$1')
		.replaceAll('\u0000', '"\\^""');
	return `"${quoted}"`;
};

/**
 * PowerShell 5 and 7: double quotes as in cmd.exe if they change nothing here, else single ones. Null if it can't be
 * written for both versions: 5 loses double quotes, and a backslash at the end of a word with spaces.
 */
export const powershellWord = (word: string): string | null => {
	if (WINDOWS_PLAIN.test(word)) return word;
	if (word.includes('"') || /\s.*\\$/.test(word)) return null;
	if (!/[$`%\u201C-\u201E]|\\$/.test(word)) return `"${word}"`;
	// Typographic single quotes end a string as well.
	return `'${word.replace(/['\u2018-\u201B]/g, '$&$&')}'`;
};

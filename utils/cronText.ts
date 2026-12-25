/**
 * A cron expression in words, in the UI's language: "0 8 * * 3" → "At 08:00, only on Wednesday". Accepts what the
 * server's parser accepts (robfig/cron: five fields, or a descriptor such as @daily or @every 1h30m); anything else
 * is null, so the form can show its help text instead.
 */
import cronstrue from 'cronstrue';
import 'cronstrue/locales/de';
import 'cronstrue/locales/es';
import 'cronstrue/locales/fr';
import 'cronstrue/locales/it';
import 'cronstrue/locales/ja';
import 'cronstrue/locales/pt_BR';
import { intlLocale, language, t } from './i18n.ts';

const LOCALES: Record<string, string> = { 'pt-BR': 'pt_BR' };

const DESCRIPTORS: Record<string, string> = {
	'@yearly': '0 0 1 1 *',
	'@annually': '0 0 1 1 *',
	'@monthly': '0 0 1 * *',
	'@weekly': '0 0 * * 0',
	'@daily': '0 0 * * *',
	'@midnight': '0 0 * * *',
	'@hourly': '0 * * * *',
};

/** Go's time.ParseDuration units, the ones that make sense for a schedule. */
const EVERY = /^@every\s+((?:\d+(?:\.\d+)?(?:h|m|s|ms))+)$/;

/** True when times read as 24-hour in the UI's language (and, in English, the browser's region). */
const uses24Hours = (): boolean => {
	try {
		const cycle = new Intl.DateTimeFormat(intlLocale(), { hour: 'numeric' }).resolvedOptions().hourCycle;
		return cycle === 'h23' || cycle === 'h24';
	}
	catch {
		return true;
	}
};

export const describeCron = (raw: string): string | null => {
	const expr = raw.trim().replace(/\s+/g, ' ');
	if (!expr) return null;
	const every = EVERY.exec(expr);
	if (every) return t('Every {interval}', { interval: every[1]! });
	const fields = DESCRIPTORS[expr.toLowerCase()] ?? expr;
	// The server takes exactly five fields: no seconds, no year.
	if (fields.split(' ').length !== 5) return null;
	const code = language();
	try {
		return cronstrue.toString(fields, {
			locale: LOCALES[code] ?? code,
			use24HourTimeFormat: uses24Hours(),
			throwExceptionOnParseError: true,
		});
	}
	catch {
		return null;
	}
};

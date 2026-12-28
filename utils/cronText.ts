/**
 * A cron expression in words, in the UI's language: "0 8 * * 3" → "At 08:00, only on Wednesday, server time". Accepts
 * what the server's parser accepts (robfig/cron: five fields, or a descriptor such as @daily or @every 1h30m, each
 * optionally after a time zone, "CRON_TZ=America/Chicago 30 4 * * 2"); anything else is null, so the form can show its
 * help text instead. Without a zone the server runs it in its own zone.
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

/** The time zone prefix the server's parser takes: CRON_TZ=<IANA zone> or TZ=<IANA zone>, then the expression. */
const ZONE = /^(?:CRON_TZ|TZ)=(\S+)\s+/;

/** A schedule split into its time zone (null: the server's) and the expression after it. */
export const cronZone = (raw: string): { zone: string | null; expr: string } => {
	const trimmed = raw.trim();
	const match = ZONE.exec(trimmed);
	return match ? { zone: match[1]!, expr: trimmed.slice(match[0].length) } : { zone: null, expr: trimmed };
};

/** The expression with its time zone in front, the way the server reads it; no zone: the server's. */
export const withZone = (expr: string, zone: string | null): string => (zone ? `CRON_TZ=${zone} ${expr.trim()}` : expr.trim());

/** True for an IANA zone the browser knows, such as America/Chicago. */
export const knownZone = (zone: string): boolean => {
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: zone });
		return true;
	}
	catch {
		return false;
	}
};

/** The browser's time zone (IANA), or null when it doesn't say. */
export const browserZone = (): string | null => {
	try {
		const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		return zone && knownZone(zone) ? zone : null;
	}
	catch {
		return null;
	}
};

/** The zone in words, for next to a time: "America/Chicago time", or "server time" for none. */
export const zoneText = (zone: string | null): string => (zone ? t('{zone} time', { zone }) : t('server time'));

const describeBare = (raw: string): string | null => {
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

/**
 * The expression in words. A schedule at a time of day says in which zone (its own, else "server time");
 * `zone: false` leaves that out, for a form that shows the zone next to the time.
 */
export const describeCron = (raw: string, options: { zone?: boolean } = {}): string | null => {
	const { zone, expr: bare } = cronZone(raw);
	if (zone !== null && !knownZone(zone)) return null;
	const words = describeBare(bare);
	if (!words || options.zone === false) return words;
	const fields = (DESCRIPTORS[bare.toLowerCase()] ?? bare).split(/\s+/);
	// "Every 15 minutes" and @every are the same in every zone.
	if (EVERY.test(bare) || fields.length !== 5 || fields[1]!.startsWith('*')) return words;
	return t('{when}, {zone}', { when: words, zone: zoneText(zone) });
};

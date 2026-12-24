import { intlLocale, t, tn } from './i18n.ts';

/**
 * How long ago, in the language of the UI: "just now", "5 min ago", "3 h ago", "2 days ago", else the date. The same
 * as timeAgo of utils/operatorConsole (the operator console stays English).
 */
export const ago = (iso: string | null | undefined, now: Date = new Date()): string => {
	if (!iso) return '—';
	const at = Date.parse(iso);
	if (Number.isNaN(at)) return '—';
	const s = Math.max(0, (now.getTime() - at) / 1000);
	if (s < 60) return t('just now');
	if (s < 3600) return t('{n} min ago', { n: Math.floor(s / 60) });
	if (s < 86_400) return t('{n} h ago', { n: Math.floor(s / 3600) });
	if (s < 30 * 86_400) return tn('{n} day ago', '{n} days ago', Math.floor(s / 86_400));
	return new Intl.DateTimeFormat(intlLocale('en-US'), { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(at));
};

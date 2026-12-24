import { t } from './i18n.ts';

/** The Organization page's subtitle: it names terminal recordings only when the server has them. */
export const organizationDescription = ({ recordings }: { recordings: boolean }): string =>
	(recordings
		? t('Public ports, terminal recordings, how members sign in, take your organization\'s configuration with you, or delete the organization.')
		: t('Public ports, how members sign in, take your organization\'s configuration with you, or delete the organization.'));

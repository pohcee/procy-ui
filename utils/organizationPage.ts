/** The Organization page's subtitle: it names terminal recordings only when the server has them. */
export const organizationDescription = ({ recordings }: { recordings: boolean }): string =>
	`Public ports, ${recordings ? 'terminal recordings, ' : ''}how members sign in, take your organization's configuration with you, or delete the organization.`;

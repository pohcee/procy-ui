/** What lists can be filtered by (servers with the capability `filter_values`): GET /auditlog/values and the like. */

export interface AuditValues {
	usernames: string[];
	operations: { application: string; action: string }[];
	devices: { id: string; name: string }[];
	/** The server left older values out: others can be typed. */
	truncated: boolean;
}
export interface ConnectionValues { usernames: string[]; sourceIps: string[]; nodeIds: string[]; truncated: boolean }
export interface RecordingValues { usernames: string[]; devices: { id: string; name: string }[]; truncated: boolean }

const record = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' ? raw as Record<string, unknown> : {});
const data = (raw: unknown) => record(record(raw).data);
const text = (raw: unknown) => (typeof raw === 'string' ? raw : '');
const rows = (raw: unknown) => (Array.isArray(raw) ? raw.map(record) : []);
const texts = (raw: unknown) => (Array.isArray(raw) ? raw.map(text).filter(Boolean) : []);

export const parseAuditValues = (raw: unknown): AuditValues => {
	const d = data(raw);
	return {
		usernames: texts(d.usernames),
		operations: rows(d.operations).map(o => ({ application: text(o.application), action: text(o.action) })),
		devices: rows(d.devices).map(o => ({ id: text(o.id), name: text(o.hostname) })).filter(o => o.id),
		truncated: d.truncated === true,
	};
};

export const parseConnectionValues = (raw: unknown): ConnectionValues => {
	const d = data(raw);
	return { usernames: texts(d.usernames), sourceIps: texts(d.source_ips), nodeIds: texts(d.node_ids), truncated: d.truncated === true };
};

export const parseRecordingValues = (raw: unknown): RecordingValues => {
	const d = data(raw);
	return {
		usernames: texts(d.usernames),
		devices: rows(d.devices).map(o => ({ id: text(o.id), name: text(o.name) })).filter(o => o.id),
		truncated: d.truncated === true,
	};
};

/** The actions that go with an application in the audit log; all of them without one, or with a * in it. */
export const actionsOf = (operations: AuditValues['operations'], application: string): string[] => {
	const app = application.trim();
	const some = app && !app.includes('*') ? operations.filter(o => o.application === app) : [];
	return (some.length ? some : operations).map(o => o.action);
};

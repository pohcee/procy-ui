import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	CONNECTION_STATE_ONLY, DOOR_INTO_GATED, GROUPS_ALLOW_NOTHING, NARROWED_BY_GROUP, RECORDED_DESKTOP_APPROVAL, RECORDED_TERMINAL_ALLOWS,
	RECORDED_TERMINAL_LIMITS, SHARED_CREDENTIALS, connectionStateOnlyText, doorIntoGated, groupsAllowNothing, narrowedByGroup, recordedDesktopApproval,
	recordedTerminalAllows, recordedTerminalLimits, sharedCredentials, stateLabel,
} from '../utils/accessRequests.ts';
import { setLanguage } from '../utils/i18n.ts';

afterEach(() => setLanguage('en'));

describe('access request texts in other languages', () => {
	it('are, in English, the constants the other tests read', () => {
		assert.equal(doorIntoGated(), DOOR_INTO_GATED);
		assert.equal(recordedTerminalAllows(), RECORDED_TERMINAL_ALLOWS);
		assert.equal(narrowedByGroup('recorded_terminal'), NARROWED_BY_GROUP);
		assert.equal(recordedDesktopApproval(), RECORDED_DESKTOP_APPROVAL);
		assert.equal(groupsAllowNothing(), GROUPS_ALLOW_NOTHING);
		assert.equal(recordedTerminalLimits(), RECORDED_TERMINAL_LIMITS);
		assert.equal(sharedCredentials(), SHARED_CREDENTIALS);
		assert.equal(connectionStateOnlyText(), CONNECTION_STATE_ONLY);
	});
	it('follow the language, while the values sent stay as they are', () => {
		setLanguage('de', { 'Waiting for approval': 'Wartet auf Genehmigung' });
		const s = stateLabel({ state: 'pending', active: false, end_reason: '' });
		assert.deepEqual(s, { label: 'Wartet auf Genehmigung', tone: 'pending' });
	});
});

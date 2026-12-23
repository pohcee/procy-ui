import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { organizationDescription } from '../utils/organizationPage.ts';

describe('organizationDescription', () => {
	it('mentions terminal recordings when the server records terminals', () => {
		assert.equal(organizationDescription({ recordings: true }),
			'Public ports, terminal recordings, how members sign in, take your organization\'s configuration with you, or delete the organization.');
	});
	it('leaves recordings out on a server without them', () => {
		assert.equal(organizationDescription({ recordings: false }),
			'Public ports, how members sign in, take your organization\'s configuration with you, or delete the organization.');
	});
});

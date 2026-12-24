import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashTarget, renamedPageRedirect } from '../utils/renamedPages.ts';

describe('renamed settings pages', () => {
	it('lead client groups to device groups, keeping the query and the hash', () => {
		assert.deepEqual(renamedPageRedirect({ path: '/client-groups', query: { page: '2' }, hash: '#ci-runners' }),
			{ path: '/device-groups', query: { page: '2' }, hash: '#ci-runners' });
	});
	it('lead client access to device credentials, as the device menu linked it', () => {
		assert.deepEqual(renamedPageRedirect({ path: '/client-access', hash: '#web-01' }), { path: '/device-credentials', query: {}, hash: '#web-01' });
	});
	it('match the capitalised and trailing-slash forms of static builds', () => {
		assert.equal(renamedPageRedirect({ path: '/Client-Groups/' })?.path, '/device-groups');
		assert.equal(renamedPageRedirect({ path: '/Client-Access' })?.path, '/device-credentials');
	});
	it('leave every other page alone', () => {
		assert.equal(renamedPageRedirect({ path: '/device-groups' }), null);
		assert.equal(renamedPageRedirect({ path: '/client-groups/x' }), null);
		assert.equal(renamedPageRedirect({ path: '/user-groups' }), null);
	});
});

describe('links to one group', () => {
	it('read the group from the hash, decoded', () => {
		assert.equal(hashTarget('#ci-runners'), 'ci-runners');
		assert.equal(hashTarget('#ops%20team'), 'ops team');
		assert.equal(hashTarget('#100%'), '100%');
		assert.equal(hashTarget(''), '');
		assert.equal(hashTarget('#'), '');
		assert.equal(hashTarget(undefined), '');
	});
});

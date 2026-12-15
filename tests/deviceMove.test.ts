import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canOfferMove, moveNotes, moveTargets, movedMessage, parseMovedClient } from '../utils/deviceMove.ts';

const orgs = [
	{ id: 'safe', name: 'SafeBridge', current: true },
	{ id: 'zed', name: 'Zed Labs' },
	{ id: 'default', name: 'Default' },
];

describe('moveTargets', () => {
	it('lists the other organizations by name', () => {
		assert.deepEqual(moveTargets(orgs).map(o => o.id), ['default', 'zed']);
	});
	it('finds the current one by id when none is marked', () => {
		const plain = orgs.map(({ id, name }) => ({ id, name }));
		assert.deepEqual(moveTargets(plain, 'zed').map(o => o.id), ['default', 'safe']);
	});
	it('is empty without a list or a current organization', () => {
		assert.deepEqual(moveTargets(null), []);
		assert.deepEqual(moveTargets([]), []);
		assert.deepEqual(moveTargets([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]), []);
	});
});

describe('canOfferMove', () => {
	it('needs an administrator of more than one organization', () => {
		assert.equal(canOfferMove(orgs, true), true);
		assert.equal(canOfferMove(orgs, false), false);
		assert.equal(canOfferMove([{ id: 'safe', name: 'SafeBridge', current: true }], true), false);
		assert.equal(canOfferMove(null, true), false);
	});
});

describe('parseMovedClient', () => {
	it('reads the server response', () => {
		assert.deepEqual(parseMovedClient({ data: { client_id: 'web01', client_auth_id: 'web01-auth', from: 'safe', to: 'default', stored_tunnels: 2 } }), {
			clientId: 'web01', clientAuthId: 'web01-auth', from: 'safe', to: 'default', storedTunnels: 2,
		});
	});
	it('fills in what is missing and refuses what is not a move', () => {
		assert.deepEqual(parseMovedClient({ client_id: 'web01', to: 'default' }), {
			clientId: 'web01', clientAuthId: '', from: '', to: 'default', storedTunnels: 0,
		});
		assert.equal(parseMovedClient({ data: { client_id: 'web01' } }), null);
		assert.equal(parseMovedClient(null), null);
		assert.equal(parseMovedClient('nope'), null);
	});
});

describe('moveNotes and movedMessage', () => {
	it('mentions the reconnect only for an online device', () => {
		assert.equal(moveNotes(true).length, moveNotes(false).length + 1);
		assert.match(moveNotes(true)[0] ?? '', /reconnects/);
	});
	it('says that saved credentials are deleted', () => {
		assert.ok(moveNotes(false).some(n => /credentials saved for it are deleted/.test(n)));
	});
	it('names the target organization', () => {
		assert.equal(movedMessage('rport-server', { id: 'default', name: 'Default' }, 'default'), 'Moved rport-server to Default');
		assert.equal(movedMessage('rport-server', undefined, 'default'), 'Moved rport-server to default');
	});
});

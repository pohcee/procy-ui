import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canRemoveOperator, operatorAddedText, operatorAuditNote, operatorRemovedNote, OPERATOR_POWERS } from '../utils/membership.ts';

describe('platform operators', () => {
	it('never removes the last operator', () => {
		const one = [{ username: 'a@x.test', groups: ['Administrators'] }];
		assert.equal(canRemoveOperator(one, 'a@x.test'), false);
		const two = [...one, { username: 'b@x.test', groups: ['Administrators'] }];
		assert.equal(canRemoveOperator(two, 'a@x.test'), true);
		// a member without the Administrators group is no operator
		assert.equal(canRemoveOperator([...one, { username: 'v@x.test', groups: ['Viewers'] }], 'a@x.test'), false);
		assert.equal(canRemoveOperator([...one, { username: 'v@x.test', groups: null }], 'a@x.test'), false);
	});

	it('says what an operator can do and what happens next', () => {
		assert.match(OPERATOR_POWERS, /every organization/);
		assert.doesNotMatch(OPERATOR_POWERS, /\u2014/, 'no em dashes');
		const pending = operatorAddedText({ kind: 'pending', username: 'b@x.test', organization: '_system' }, 'single sign-on', true);
		assert.match(pending, /accept the invitation/);
		assert.match(pending, /resend or revoke/);
		assert.doesNotMatch(operatorAddedText({ kind: 'pending', username: 'b@x.test', organization: '_system' }, 'single sign-on', false), /resend/,
			'an older server lists no operator invitations');
		assert.equal(operatorAddedText({ kind: 'no-password', username: 'b@x.test', organization: '_system' }, 'Microsoft', true),
			'b@x.test is an operator now and signs in with Microsoft using this address. There is no password.');
	});

	it('says the other operators are emailed only where the server does', () => {
		assert.match(operatorAuditNote(true), /are emailed/);
		assert.match(operatorAuditNote(false), /aren’t emailed/, 'an older server: today’s words');
		assert.equal(operatorRemovedNote(true, 'b@x.test'), 'b@x.test and the other operators are emailed about it.');
		assert.equal(operatorRemovedNote(false, 'b@x.test'), '');
	});
});

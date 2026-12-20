import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ACL_PROBLEM, aclForModel, requestAcl } from '../utils/tunnelAcl.ts';

const IP = '203.0.113.7';
type Model = 'current' | 'specific' | 'anyone';

/** The form as the user leaves it after choosing these options one after the other. */
const formAfter = (models: Model[], ip: string | undefined, acl_risk = false) => {
	const form = { acl_model: 'current' as Model, acl: aclForModel('current', ip), acl_risk };
	for (const model of models) {
		form.acl_model = model;
		form.acl = aclForModel(model, ip);
	}
	return form;
};

describe('who a new tunnel lets in', () => {
	it('only the current address by default', () => {
		assert.deepEqual(requestAcl(formAfter([], IP), IP), { acl: IP });
	});

	it('only the current address after switching away and back', () => {
		for (const other of ['specific', 'anyone'] as const) {
			const form = formAfter([other, 'current'], IP, true);
			assert.equal(form.acl, IP, 'the field shows it');
			assert.deepEqual(requestAcl(form, IP), { acl: IP });
		}
	});

	it('the current address, whatever the field holds', () => {
		assert.deepEqual(requestAcl({ acl_model: 'current', acl: '', acl_risk: true }, IP), { acl: IP });
		assert.deepEqual(requestAcl({ acl_model: 'current', acl: '', acl_risk: false }, `::ffff:${IP}`), { acl: IP });
	});

	it('is not sent while the current address is unknown', () => {
		for (const ip of [undefined, null, '', ' ']) {
			assert.deepEqual(requestAcl({ acl_model: 'current', acl: '', acl_risk: true }, ip), { problem: ACL_PROBLEM.noIp });
		}
	});

	it('a range around the current address to start from', () => {
		assert.equal(aclForModel('specific', IP), `${IP}/24`);
		assert.equal(aclForModel('specific', undefined), '');
		assert.equal(aclForModel('specific', '2001:db8::1'), '2001:db8::1');
	});

	it('the addresses the user entered', () => {
		const specific = (acl: string) => requestAcl({ acl_model: 'specific', acl, acl_risk: false }, IP);
		assert.deepEqual(specific('198.51.100.0/24, 192.0.2.1,'), { acl: '198.51.100.0/24,192.0.2.1' });
		for (const none of ['', ' ', ',', ' , ']) assert.deepEqual(specific(none), { problem: ACL_PROBLEM.noAddress });
		for (const all of ['0.0.0.0/0', '192.0.2.1, ::/0']) assert.deepEqual(specific(all), { problem: ACL_PROBLEM.everyone });
	});

	it('everyone only when the risk is accepted', () => {
		assert.deepEqual(requestAcl(formAfter(['anyone'], IP), IP), { problem: ACL_PROBLEM.risk });
		// The server takes no list as everyone, and refuses 0.0.0.0/0.
		assert.deepEqual(requestAcl(formAfter(['anyone'], IP, true), IP), { acl: '' });
	});
});

describe('who a new tunnel lets in, with an IP list required', () => {
	const specific = (acl: string) => ({ acl_model: 'specific' as const, acl, acl_risk: false });
	it('refuses entries wider than /8 or /32', () => {
		assert.deepEqual(requestAcl(specific('10.0.0.0/7'), IP, 'list'), { problem: '10.0.0.0/7 is wider than this organization allows (at most /8 for IPv4, /32 for IPv6).' });
		assert.deepEqual(requestAcl(specific('2001:db8::/31'), IP, 'list'), { problem: '2001:db8::/31 is wider than this organization allows (at most /8 for IPv4, /32 for IPv6).' });
	});
	it('sends lists that are narrow enough', () => {
		assert.deepEqual(requestAcl(specific('10.0.0.0/8, 2001:db8::/32'), IP, 'list'), { acl: '10.0.0.0/8,2001:db8::/32' });
		assert.deepEqual(requestAcl({ acl_model: 'current', acl: '', acl_risk: false }, IP, 'list'), { acl: IP });
	});
	it('never sends an empty list', () => {
		const anyone = requestAcl({ acl_model: 'anyone', acl: '', acl_risk: true }, IP, 'list');
		assert.ok('problem' in anyone);
	});
	it('is unchanged in the other modes', () => {
		assert.deepEqual(requestAcl(specific('10.0.0.0/7'), IP, 'open'), { acl: '10.0.0.0/7' });
		assert.deepEqual(requestAcl({ acl_model: 'anyone', acl: '', acl_risk: true }, IP, 'open'), { acl: '' });
	});
});

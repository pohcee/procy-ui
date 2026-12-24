/**
 * Who a new tunnel lets in. The server reads an empty list as "everyone", so this is the one place that decides what
 * the tunnel form sends. Tested in tests/tunnelAcl.test.ts.
 */
import { t } from './i18n.ts';
import { normalizeIp } from './ownApp.ts';
import { listProblem, type PortsMode } from './publicPorts.ts';
import { isOpenToAny } from './tunnelActivity.ts';
import type { TunnelFormState } from '../types';

export const ACL_PROBLEM = {
	get noIp() {
		return t('Your IP address could not be looked up, so the tunnel was not created. Try again, or choose "Specific network range" and enter it.');
	},
	get noAddress() {
		return t('Enter at least one IP address or range.');
	},
	get everyone() {
		return t('This would let everyone in. If that is what you want, choose "No restrictions".');
	},
	get risk() {
		return t('Please confirm you are aware of the risk.');
	},
};

/** What the address field holds when an option is chosen. */
export const aclForModel = (model: TunnelFormState['acl_model'], ip: string | null | undefined): string => {
	const address = normalizeIp(ip);
	if (model === 'anyone') return '';
	// A /24 of IPv6 addresses would be a large part of the internet.
	return model === 'specific' && address && !address.includes(':') ? `${address}/24` : address;
};

/**
 * The list to send, or why the form must not be sent. The list is empty only for "No restrictions", risk accepted.
 * `mode`: the organization's public ports setting; with "With an IP list" every entry must be /8 (IPv6 /32) or narrower.
 */
export const requestAcl = (
	form: Pick<TunnelFormState, 'acl_model' | 'acl' | 'acl_risk'>, ip: string | null | undefined, mode?: PortsMode | null,
): { acl: string } | { problem: string } => {
	const access = aclOf(form, ip);
	if ('problem' in access) return access;
	const problem = listProblem(mode, access.acl);
	return problem ? { problem } : access;
};

const aclOf = (
	form: Pick<TunnelFormState, 'acl_model' | 'acl' | 'acl_risk'>, ip: string | null | undefined,
): { acl: string } | { problem: string } => {
	if (form.acl_model === 'anyone') return form.acl_risk ? { acl: '' } : { problem: ACL_PROBLEM.risk };
	if (form.acl_model === 'current') {
		const address = normalizeIp(ip);
		return address ? { acl: address } : { problem: ACL_PROBLEM.noIp };
	}
	const acl = (form.acl ?? '').split(',').map(entry => entry.trim()).filter(Boolean).join(',');
	if (!acl) return { problem: ACL_PROBLEM.noAddress };
	return isOpenToAny(acl) ? { problem: ACL_PROBLEM.everyone } : { acl };
};

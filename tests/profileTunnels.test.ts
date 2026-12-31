import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile } from '../utils/deviceProfiles.ts';
import {
	checkTunnelForm, emptyTunnelForm, formOfTunnel, parseTunnelDevices, TUNNEL_PROBLEMS, tunnelOfForm, tunnelProblemText, tunnelsText, tunnelText, turned,
	type ProfileTunnel, type TunnelForm,
} from '../utils/profileTunnels.ts';

const outward: ProfileTunnel = {
	id: 't1', name: 'Orders', enabled: true, direction: 'from_device', client_ids: ['hub', 'hub2'], listen_host: 'lan', port: 8080,
	sources: ['10.0.0.0/8', '192.0.2.31/32'], target: '127.0.0.1:80',
};
const inward: ProfileTunnel = {
	id: 't2', name: 'Printer', enabled: false, direction: 'to_device', client_ids: ['hub'], listen_host: '192.0.2.20', port: 9100, port_to: 9199,
	sources: ['192.0.2.0/24'], target: '[2001:db8::5]:9100',
};
const form = (over: Partial<TunnelForm> = {}): TunnelForm => ({ ...formOfTunnel(outward), ...over });

describe('the tunnels of a profile', () => {
	it('are read from the answer', () => {
		const p = parseProfile({ id: 'p', name: 'Sites', tunnels: [outward, { name: 'no id' }], tunnel_devices: [{ tunnel_id: 't1', client_id: 'c1', door_id: 'd1', listen: '192.0.2.9:8080', problem: '' }] })!;
		assert.deepEqual(p.tunnels, [outward]);
		assert.deepEqual(p.tunnelDevices, [{ tunnelId: 't1', clientId: 'c1', doorId: 'd1', listen: '192.0.2.9:8080', problem: '' }]);
		assert.equal(p.tunnelsKnown, true);
		const older = parseProfile({ id: 'p' })!;
		assert.deepEqual([older.tunnels, older.tunnelsKnown], [[], false]);
		assert.equal(parseTunnelDevices([{ tunnel_id: 't', client_id: 'c', problem: 'new_one' }])[0]!.problem, '');
	});
	it('go through the form unchanged', () => {
		assert.deepEqual(tunnelOfForm(formOfTunnel(outward)), { ...outward, sources: ['10.0.0.0/8', '192.0.2.31'] });
		assert.deepEqual(tunnelOfForm(formOfTunnel(inward)), inward);
		// the server answers one port as a range of one
		assert.equal(formOfTunnel({ ...inward, port_to: 9100 }).portTo, '');
	});
	it('are described', () => {
		assert.equal(tunnelText(outward, ['hub', 'hub2']), 'From each device (its network address, port 8080) through hub and hub2 to 127.0.0.1:80');
		assert.equal(tunnelText(inward, ['hub']), 'From hub (192.0.2.20:9100–9199) through each device to [2001:db8::5]:9100');
		assert.equal(tunnelsText([outward, inward]), '2 tunnels between devices: Orders and Printer');
		for (const p of TUNNEL_PROBLEMS) assert.ok(tunnelProblemText(p), p);
	});
});

describe('the form of a tunnel', () => {
	it('starts without a device and says what is missing', () => {
		assert.deepEqual(Object.keys(checkTunnelForm(emptyTunnelForm())).sort(), ['name', 'others', 'port', 'targetHost', 'targetPort']);
		assert.deepEqual(checkTunnelForm(form()), {});
	});
	it('checks the fields like those of a tunnel', () => {
		assert.ok(checkTunnelForm(form({ name: 'x'.repeat(61) })).name);
		assert.ok(checkTunnelForm(form({ others: ['hub', ''] })).moreOthers);
		assert.ok(checkTunnelForm(form({ listen: 'address', host: 'example.com' })).host);
		assert.ok(checkTunnelForm(form({ sources: '' })).sources);
		assert.ok(checkTunnelForm(form({ listen: 'loopback', sources: '192.0.2.0/24' })).sources, 'nobody else reaches it');
	});
	it('checks the range of ports', () => {
		const to = (portTo: string) => checkTunnelForm({ ...formOfTunnel(inward), portTo }).portTo;
		assert.equal(to('9100'), undefined);
		assert.equal(to(''), undefined);
		assert.equal(to('10099'), undefined);
		for (const bad of ['9099', '10100', '70000', 'x']) assert.ok(to(bad), bad);
		assert.equal(checkTunnelForm(form({ portTo: 'x' })).portTo, undefined, 'not of this direction');
	});
	it('turns to the other direction', () => {
		const f = turned(form(), 'to_device');
		assert.equal(f.listen, 'loopback');
		assert.equal(f.sources, '127.0.0.0/8');
		assert.equal(tunnelOfForm({ ...f, portTo: '8090' }).port_to, 8090);
		assert.equal(tunnelOfForm(turned({ ...f, portTo: '8090' }, 'from_device')).port_to, undefined);
	});
	it('has how the data goes only for a server that knows it', () => {
		const direct = formOfTunnel({ ...outward, path: 'direct' });
		assert.equal(direct.path, 'direct');
		assert.equal(tunnelOfForm(direct, true).path, 'direct');
		assert.equal('path' in tunnelOfForm(direct), false);
	});
});

<!-- Security: how to report a vulnerability (responsible disclosure), and how hosted Procy protects devices and data. -->
<template>
	<LegalPage
		title="Security"
		summary="How to report a vulnerability in Procy, what we ask of researchers, and how hosted Procy protects your devices and data."
		:sections="sections"
	>
		<section id="report">
			<h2>Report a vulnerability</h2>
			<p>
				If you think you have found a security problem in procy.sh or in the Procy software, email
				<a :href="`mailto:${LEGAL.securityContact}`">{{ LEGAL.securityContact }}</a>. Please include:
			</p>
			<ul>
				<li>what is affected (a host name, an API path, a component of the software and its version);</li>
				<li>the steps to reproduce it, and what an attacker could do with it;</li>
				<li>how to reach you, and whether you would like to be credited.</li>
			</ul>
			<p>
				Please don’t open a public GitHub issue for a vulnerability. Write to us first, and give us reasonable time to
				fix it before you publish anything. We will confirm that we got your report, keep you informed while we work on
				it, and credit you when it is fixed if you want.
			</p>
			<p>
				This address is for vulnerability reports only. For help with your account or the Service, write to
				<a :href="`mailto:${LEGAL.supportContact}`">{{ LEGAL.supportContact }}</a>.
			</p>
		</section>

		<section id="scope">
			<h2>Scope</h2>
			<p>In scope:</p>
			<ul>
				<li>the web interface and API at <code>procy.sh</code>;</li>
				<li>the device endpoints <code>connect.procy.sh</code> and its regional hosts;</li>
				<li>
					the open-source code:
					<a
						href="https://github.com/pohcee/procy-server"
						rel="noopener"
					>procy-server</a> (server and client),
					<a
						href="https://github.com/pohcee/procy-ui"
						rel="noopener"
					>procy-ui</a> and
					<a
						href="https://github.com/pohcee/procy-cli"
						rel="noopener"
					>procy-cli</a>.
				</li>
			</ul>
			<p>Out of scope:</p>
			<ul>
				<li>denial of service, load testing, and anything that degrades the Service for others;</li>
				<li>social engineering or phishing of our staff or customers, and physical attacks;</li>
				<li>the services of our providers, such as Google, Microsoft and Stripe (report those to them);</li>
				<li>reports from automated scanners without a demonstrated impact.</li>
			</ul>
		</section>

		<section id="rules">
			<h2>Testing in good faith</h2>
			<p>When you research the Service:</p>
			<ul>
				<li>use only an organization and devices of your own;</li>
				<li>
					don’t access, change or delete other people’s data. If you reach any by accident, stop, don’t keep it, and tell
					us;
				</li>
				<li>don’t open tunnels to, or run commands on, devices that aren’t yours;</li>
				<li>stop as soon as you have shown the problem, and don’t use it beyond that.</li>
			</ul>
			<p>
				If you follow these rules, we consider your research authorized, we won’t pursue legal action against you for it,
				and it doesn’t breach our <NuxtLink to="/terms#acceptable-use">acceptable use</NuxtLink> rules.
			</p>
		</section>

		<section id="practices">
			<h2>How hosted Procy protects your devices</h2>
			<ul>
				<li>
					<strong>Outbound only.</strong> Devices connect out to <code>connect.procy.sh</code> on port 80 or 443. You never
					open an inbound port or a port forward on your network.
				</li>
				<li>
					<strong>The client checks the server.</strong> Each client verifies the server’s own key fingerprint, so a
					machine in the middle can’t pose as Procy.
				</li>
				<li>
					<strong>Connections through your sign-in.</strong> People reach devices through their Procy sign-in, over
					port 443, and every connection is checked against their organization and access. New organizations on procy.sh
					have no public ports, unless an administrator turns them on. Connections with
					<code>procy</code> to a device with a recent client, and tunnels between devices, are encrypted end to end: Procy
					servers relay this traffic encrypted and don’t see its contents. Every connection is recorded in tunnel
					activity, with who opened it.
				</li>
				<li>
					<strong>Organizations kept apart.</strong> A member of one organization sees nothing of another, and access
					inside an organization follows user groups, permissions and per-device access.
				</li>
				<li>
					<strong>Operator access you can see.</strong> In their console, the people who run procy.sh see metadata about
					your organization only. To look inside it they have to join it, add someone to it or download its export; to take
					a device out of it, or put one in, they have to move it; and they can remove or demote administrators. Each of
					these, also when an operator who joined changes your members on the website, goes in your audit log, and your
					administrators (and an administrator who was removed or demoted) get an email saying who, when,
					with which role or which device, and, if they gave one, why. A device moved in comes from “another organization”:
					its name isn’t given. The member list marks operators and the members they added. Operators can’t turn this off
					in Procy; whoever runs the servers and the database could still get around it there.
				</li>
				<li>
					<strong>An encrypted vault.</strong> Each organization’s vault entries are encrypted with its own key, which is
					destroyed when the organization is deleted.
				</li>
				<li>
					<strong>Google or Microsoft sign-in.</strong> Organizations created on procy.sh require Google or Microsoft
					sign-in, so their members have no Procy password to lose or reuse, and Google’s 2-Step Verification or Microsoft’s
					multifactor authentication protects their sign-ins.
				</li>
				<li>
					<strong>An audit log.</strong> Actions in an organization are recorded in its audit log, for members with the
					audit log permission.
				</li>
				<li>
					<strong>Reviewed signups.</strong> A person reviews each new organization before it opens.
				</li>
				<li>
					<strong>Managed infrastructure.</strong> The Service runs on Google Cloud in the United States, with a private
					database network, daily backups and point-in-time recovery.
				</li>
				<li>
					<strong>Open source.</strong> The code that runs the Service is public, so you can read exactly what the server
					and the client do.
				</li>
			</ul>
			<p>
				For the data we keep and for how long, see the <NuxtLink to="/privacy">Privacy Policy</NuxtLink>. For firewall
				and proxy rules, see
				<a href="/docs/hosted/network-requirements/">Network requirements</a>.
			</p>
		</section>
	</LegalPage>
</template>

<script setup lang="ts">
import LegalPage from '~/components/legal/LegalPage.vue';
import { LEGAL } from '~/utils/legal';

definePageMeta({ layout: 'public' });
useHead({
	title: 'Security',
	meta: [{ name: 'description', content: 'How to report a vulnerability in Procy, and how hosted Procy protects your devices and data.' }],
});

const sections = [
	{ id: 'report', title: 'Report a vulnerability' },
	{ id: 'scope', title: 'Scope' },
	{ id: 'rules', title: 'Testing in good faith' },
	{ id: 'practices', title: 'How we protect your devices' },
];
</script>

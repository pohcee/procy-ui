<!-- Terms of Service of hosted Procy, with the acceptable use policy. The facts that may change live in utils/legal.ts. -->
<template>
	<LegalPage
		title="Terms of Service"
		summary="The agreement between you and us for using hosted Procy at procy.sh, including the acceptable use policy."
		:sections="sections"
	>
		<section id="about">
			<h2>1. Who we are and what these terms cover</h2>
			<p>
				Procy at {{ LEGAL.site }} (the “Service”) is operated by {{ LEGAL.operator }} (“we”, “us”). These terms apply
				to the Service: the web interface and API at {{ LEGAL.site }}, the device connection endpoints under
				<code>connect.procy.sh</code>, and the client downloads we host.
			</p>
			<p>
				By creating an organization, accepting an invitation, or otherwise using the Service, you agree to these terms
				and to our <NuxtLink to="/privacy">Privacy Policy</NuxtLink>. If you use the Service for a company or other
				organization, you accept these terms on its behalf and confirm that you may do so.
			</p>
			<p>
				The Procy software itself is open source. If you run it on your own server, these terms don’t apply to that
				server: the software’s license does (see <a href="#open-source">Open-source software</a>).
			</p>
		</section>

		<section id="preview">
			<h2>2. The preview</h2>
			<p>
				The Service is in preview. We are just starting out: features, limits and plans may change, and the Service may
				be unavailable at times. We tell administrators by email about changes that affect them.
			</p>
		</section>

		<section id="accounts">
			<h2>3. Accounts and organizations</h2>
			<ul>
				<li>
					Everything in the Service belongs to an organization. The person who signs up becomes its first administrator.
					Administrators decide who else can use it and with which permissions, and are responsible for the people they
					invite.
				</li>
				<li>
					You sign in with a Google account or a Microsoft work or school account. Keep that account secure; we
					recommend Google’s 2-Step Verification or Microsoft’s multifactor authentication. Keep API tokens and device credentials secret, and revoke them when they may have leaked.
				</li>
				<li>
					Give us accurate information when you sign up, and keep your email address current so you get our notices.
				</li>
				<li>
					A person reviews each new organization before it opens. We may decline an organization, for example to prevent
					abuse.
				</li>
				<li>You must be at least 18 years old, or the age of majority where you live, to create an organization.</li>
			</ul>
		</section>

		<section id="your-data">
			<h2>4. Your devices and your data</h2>
			<p>
				You keep all rights to the data you and your devices put into the Service: device details, commands and
				their output, scripts, files, vault entries and the rest (“Your Data”). You give us permission to store, process
				and transmit Your Data only as needed to run the Service for you, to keep it secure, and as the
				<NuxtLink to="/privacy">Privacy Policy</NuxtLink> describes.
			</p>
			<p>
				Install the Procy client only on devices you own or are authorized to manage. Commands, scripts, tunnels and file
				uploads run with the rights you give the client on the device. You are responsible for what you and your members
				run on your devices and for the effects it has.
			</p>
		</section>

		<section id="acceptable-use">
			<h2>5. Acceptable use</h2>
			<p>Don’t use the Service, or let anyone in your organization use it, to:</p>
			<ul>
				<li>access, control or monitor a device, network or account without its owner’s authorization;</li>
				<li>
					distribute malware, run a botnet or command-and-control infrastructure, or mine cryptocurrency on devices that
					aren’t yours;
				</li>
				<li>
					attack or probe other systems: denial of service, port or vulnerability scanning of networks you aren’t allowed
					to test, or breaking into accounts;
				</li>
				<li>
					run open proxies, VPN or anonymization services for third parties, or relay traffic to hide its origin;
				</li>
				<li>send spam or phishing, or host or transmit unlawful content through tunnels or uploads;</li>
				<li>break the law, or infringe anyone’s intellectual property or privacy rights;</li>
				<li>
					get around the Service’s limits, billing or security, access another organization’s data, or interfere with
					the Service or other customers;
				</li>
				<li>
					test the security of the Service other than as our <NuxtLink to="/security">security policy</NuxtLink> allows.
				</li>
			</ul>
			<p>
				If we learn of a breach, we may remove the content, close tunnels, or suspend the organization (see
				<a href="#suspension">Suspension and ending the agreement</a>). To report abuse, write to
				<a :href="`mailto:${LEGAL.supportContact}`">{{ LEGAL.supportContact }}</a>.
			</p>
		</section>

		<section id="fees">
			<h2>6. Trial, fees and payment</h2>
			<p>
				Every new organization starts with a free trial. No payment method is needed to start. During the preview, we
				don’t charge for the Service.
			</p>
			<p>When paid plans are offered:</p>
			<ul>
				<li>
					the plans and their prices are listed on the {{ LEGAL.site }} home page, and you choose one on the Billing page;
				</li>
				<li>
					payments go through Stripe; we never see your card details. The base price is charged monthly in advance; extra
					devices and extra transfer, where your plan has them, are invoiced after the month;
				</li>
				<li>
					we charge you only after you add a payment method. An organization without one moves to the free plan when the
					trial ends, and nothing is deleted;
				</li>
				<li>
					if a payment fails, the organization keeps working for 14 days, is then read-only for 14 more days, and may
					then be suspended until the invoice is paid;
				</li>
				<li>
					you can cancel at any time on the Billing page. The organization moves to the free plan at the end of the
					billing period. Fees already paid are not refunded, except where the law requires it;
				</li>
				<li>prices don’t include taxes, which may be added where they apply.</li>
			</ul>
			<p>
				We will tell administrators at least 30 days before a price change takes effect for their organization.
			</p>
		</section>

		<section id="open-source">
			<h2>7. Open-source software</h2>
			<p>
				The Procy server, web interface and client are free software under the GNU Affero General Public License
				version 3 (AGPL-3.0), and derive from the open-source rport. Nothing in these terms limits the rights the
				license gives you. The source is at
				<a
					href="https://github.com/pohcee/procy-server"
					rel="noopener"
				>github.com/pohcee/procy-server</a>.
			</p>
			<p>
				The Procy name and logo are not covered by the software license. Don’t use them in a way that suggests we
				endorse or operate a service we don’t.
			</p>
		</section>

		<section id="availability">
			<h2>8. Availability and changes to the Service</h2>
			<p>
				We work to keep the Service available and secure, but we don’t promise that it will be uninterrupted or free of
				errors, and there is no service level agreement during the preview. We may change, add or remove features. If we
				plan to shut the Service down, we will tell administrators at least 30 days in advance so they can export
				their data.
			</p>
		</section>

		<section id="suspension">
			<h2>9. Suspension and ending the agreement</h2>
			<p>
				You can stop using the Service at any time. An administrator can delete the organization under Settings,
				Organization: it is suspended at once, and everything in it is deleted after 30 days unless the deletion is
				canceled with the link we email to its administrators.
			</p>
			<p>
				We may suspend or close an organization or an account if it breaches these terms (in particular the
				<a href="#acceptable-use">acceptable use</a> rules), if payment is overdue as described above, if it puts the
				Service or others at risk, or if the law requires it. Where we reasonably can, we tell the administrators first
				and give them a chance to fix the problem.
			</p>
			<p>
				Sections 4 (as far as it concerns your rights), 7 and 10 to 13 continue to apply after the agreement ends.
			</p>
		</section>

		<section id="disclaimers">
			<h2>10. Disclaimers</h2>
			<p>
				Except as expressly stated in these terms, the Service is provided “as is” and “as available”, without
				warranties of any kind, express or implied, including warranties of merchantability, fitness for a particular
				purpose and non-infringement, to the extent the law allows. You are responsible for keeping your own backups
				of anything on your devices.
			</p>
		</section>

		<section id="liability">
			<h2>11. Limitation of liability</h2>
			<p>
				To the extent the law allows, neither party is liable to the other for indirect, incidental, special,
				consequential or punitive damages, or for lost profits, revenue or data, arising out of these terms or the
				Service. Our total liability for all claims arising out of these terms or the Service is limited to the greater
				of the amount you paid us for the Service in the 12 months before the claim arose and 100 US dollars.
			</p>
			<p>
				Nothing in these terms limits liability that cannot be limited by law, such as liability for fraud or, where
				applicable, for death or personal injury caused by negligence.
			</p>
		</section>

		<section id="indemnity">
			<h2>12. Your responsibility for claims</h2>
			<p>
				If a third party brings a claim against us because of Your Data, or because you or your members used the Service
				in breach of these terms or the law, you will defend us against it and cover the costs and damages that result,
				to the extent the law allows.
			</p>
		</section>

		<section id="law">
			<h2>13. Governing law and disputes</h2>
			<p>
				These terms are governed by {{ LEGAL.governingLaw }}, without regard to its conflict-of-law rules. Any dispute
				arising out of these terms or the Service goes to {{ LEGAL.venue }}, and both parties consent to their
				jurisdiction. If you are a consumer, this doesn’t take away the protection of the mandatory laws of the country
				where you live.
			</p>
		</section>

		<section id="changes">
			<h2>14. Changes to these terms</h2>
			<p>
				We may update these terms. The date at the top shows when they last changed. For changes that matter, we email
				administrators at least 30 days before they take effect. If you keep using the Service after that, the new terms
				apply; if you don’t agree, you can delete your organization before then.
			</p>
			<p>
				If a provision of these terms can’t be enforced, the rest stays in force. These terms and the Privacy Policy are
				the whole agreement between you and us about the Service.
			</p>
		</section>

		<section id="contact">
			<h2>15. Contact</h2>
			<p>
				{{ LEGAL.operator }}. Questions about these terms or the Service:
				<a :href="`mailto:${LEGAL.supportContact}`">{{ LEGAL.supportContact }}</a>. Security vulnerabilities:
				<a :href="`mailto:${LEGAL.securityContact}`">{{ LEGAL.securityContact }}</a>.
			</p>
		</section>
	</LegalPage>
</template>

<script setup lang="ts">
import LegalPage from '~/components/legal/LegalPage.vue';
import { LEGAL } from '~/utils/legal';

definePageMeta({ layout: 'public' });
useHead({
	title: 'Terms of Service',
	meta: [{ name: 'description', content: 'The Terms of Service of hosted Procy at procy.sh, including the acceptable use policy.' }],
});

const sections = [
	{ id: 'about', title: 'Who we are' },
	{ id: 'preview', title: 'The preview' },
	{ id: 'accounts', title: 'Accounts and organizations' },
	{ id: 'your-data', title: 'Your devices and your data' },
	{ id: 'acceptable-use', title: 'Acceptable use' },
	{ id: 'fees', title: 'Trial, fees and payment' },
	{ id: 'open-source', title: 'Open-source software' },
	{ id: 'availability', title: 'Availability and changes' },
	{ id: 'suspension', title: 'Suspension and ending' },
	{ id: 'disclaimers', title: 'Disclaimers' },
	{ id: 'liability', title: 'Limitation of liability' },
	{ id: 'indemnity', title: 'Your responsibility for claims' },
	{ id: 'law', title: 'Governing law and disputes' },
	{ id: 'changes', title: 'Changes to these terms' },
	{ id: 'contact', title: 'Contact' },
];
</script>

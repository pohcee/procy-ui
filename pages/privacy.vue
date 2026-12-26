<!-- Privacy Policy of hosted Procy. The facts that may change (operator, contacts, subprocessors) live in utils/legal.ts. -->
<template>
	<LegalPage
		title="Privacy Policy"
		summary="What hosted Procy stores about you and your devices, why, for how long, who helps us process it, and how to get it back or have it deleted."
		:sections="sections"
	>
		<section id="who">
			<h2>1. Who we are</h2>
			<p>
				Procy at {{ LEGAL.site }} is operated by {{ LEGAL.operator }} (“we”, “us”). We are responsible for the personal
				data described here. For privacy questions and requests, write to
				<a :href="`mailto:${LEGAL.privacyContact}`">{{ LEGAL.privacyContact }}</a>.
			</p>
			<p>
				This policy covers the hosted service at {{ LEGAL.site }} and its public pages. If you run Procy on your own
				server, that server sends us nothing: whoever runs it is responsible for its data.
			</p>
			<p>
				Your organization decides which devices it connects and who its members are. For the data in an organization,
				we act on the organization’s behalf and under its instructions (our
				<NuxtLink to="/terms">Terms of Service</NuxtLink>).
			</p>
		</section>

		<section id="data">
			<h2>2. What we store</h2>

			<h3>Your account</h3>
			<ul>
				<li>
					Your login, which is your email address, and the Google or Microsoft accounts it is linked to. To recognize such
					an account we keep its address and the provider’s ID for it; for a Microsoft account, also the ID of its
					organization’s directory (the tenant ID).
				</li>
				<li>The organizations you belong to, your user groups, and how you sign in.</li>
				<li>Your API tokens, if you create any, and your session while you are signed in.</li>
				<li>The address you sign in from, used to spot unfamiliar connections to your tunnels.</li>
			</ul>

			<h3>Your organization</h3>
			<ul>
				<li>Its name and ID, its settings, its members and invitations, and its user groups.</li>
				<li>Its plan, trial and billing status, and its usage: devices connected per day, and data moved by tunnels and uploads.</li>
			</ul>

			<h3>Your devices</h3>
			<ul>
				<li>
					What the Procy client reports: the device’s name, operating system, hardware summary, network addresses,
					uptime, tags and labels. The Linux and Windows installers ask <code>ip-api.com</code> for the device’s city
					and country once, from the device itself, to set them as labels.
				</li>
				<li>
					Monitoring data, unless you turn it off: CPU, memory and IO usage, disk fill levels, and optionally network
					bandwidth.
				</li>
				<li>The summary of pending operating system updates.</li>
				<li>When each device connected and disconnected.</li>
			</ul>

			<h3>What you do with them</h3>
			<ul>
				<li>Commands and scripts you run, their results and output, your script library and your schedules.</li>
				<li>
					Files you upload to devices. The server keeps a file only until the devices have fetched it, then deletes its
					copy.
				</li>
				<li>Vault entries, encrypted with your organization’s own key.</li>
				<li>Stored tunnels, and the organization’s audit log of actions: who did what, and when.</li>
				<li>
					Tunnel activity: for each connection to a tunnel, the source address and port, the device and tunnel,
					whether it was allowed, when it started and ended, and how many bytes it carried. We never read or keep what
					passes through a tunnel.
				</li>
				<li>
					Recordings of terminals and remote desktops opened on the website, only if your organization turns recording on
					or allows only recorded terminals or recorded remote desktops on some devices. A recording holds what the screen showed, which can include
					personal or confidential data, with who used the terminal or desktop, on which device and when. Of a remote
					desktop it holds pictures of the screen, about once a second, and where the pointer was, never keys as typed,
					the clipboard or sound. Connections through the procy program, tunnels and VNC aren’t recorded. The person sees
					that the session is recorded. Recordings are encrypted with your organization’s key, and your organization
					decides who may replay them.
				</li>
				<li>Access requests: who asked for access to which device, the reason they gave, who decided, and when.</li>
				<li>
					If your organization uses AI agents: the agents and what they may use, and each call with what was sent and
					how it ended. We connect no AI service ourselves: your organization chooses the agent, and what it gets back
					goes to whoever runs that agent.
				</li>
				<li>
					If your organization uses cloud storage: file contents go directly between your device and your Google Cloud
					Storage bucket; Procy servers never receive them. Procy stores the bucket name, settings, status, file paths in
					error messages, and — if you choose — the service account key, encrypted. When a copy reads a saved shared
					drive, its password is sent to that device, sealed so that only the device can open it.
				</li>
				<li>
					If your organization uses shared storage: its settings, the folder rules of its user groups, and which people
					have it open as a drive, on which computer and when. File contents go directly between devices or people’s
					computers and Google Cloud Storage; Procy servers never receive them. In your own bucket they stay yours, as
					above.
				</li>
				<li>
					If your organization uses Procy storage (shared storage in our bucket): the files your devices and people put
					there. They are kept in Google Cloud Storage in the United States, not encrypted by Procy (Google encrypts them
					at rest), can be read by Procy’s operators, are never used for anything else, can be restored for 7 days after
					deletion, and are deleted 30 days after your organization is deleted or turns Procy storage off. We count how
					much is stored and read, per organization, from the bucket’s own access logs.
				</li>
			</ul>

			<h3>When you contact us</h3>
			<p>The emails you send us and our replies.</p>

			<h3>On our public pages</h3>
			<p>
				If you accept analytics cookies, Google Analytics counts visits to the public pages, such as the home, sign-in and signup pages:
				which pages are viewed, roughly where from, on which kind of device. It also counts completed signups (with
				Google, Microsoft or email, never who signed up) and clicks on our contact address under the plans. We don’t load it inside the signed-in
				app, and we don’t load it at all if you decline.
			</p>
		</section>

		<section id="use">
			<h2>3. How we use it</h2>
			<ul>
				<li>To run the Service: show your devices, carry out what you ask, and keep your organization working.</li>
				<li>
					To keep it secure and free of abuse: review new organizations, investigate suspicious activity, and enforce our
					<NuxtLink to="/terms#acceptable-use">acceptable use</NuxtLink> rules.
				</li>
				<li>
					To email you about your account: signup, sign-in confirmation codes, invitations, the trial, billing and changes
					to the Service.
				</li>
				<li>To bill you for paid plans, once they exist.</li>
				<li>To understand how visitors use the public pages, only with your consent.</li>
				<li>To meet legal obligations.</li>
			</ul>
			<p>
				We don’t sell personal data, use it for advertising, or look at the content of your organization except to
				support you when you ask, to keep the Service secure, or when the law requires it.
			</p>
			<p>
				If data protection laws such as the GDPR apply to you, our legal bases are: the contract with you (running the
				Service), our legitimate interests (security, abuse prevention, improving the Service), your consent (analytics
				cookies), and legal obligations.
			</p>
		</section>

		<section id="cookies">
			<h2>4. Cookies and browser storage</h2>
			<p>We keep this to what the site needs, plus analytics only if you agree.</p>
			<div class="legal-table">
				<table>
					<thead>
						<tr>
							<th scope="col">
								Name
							</th>
							<th scope="col">
								Kind
							</th>
							<th scope="col">
								Purpose
							</th>
							<th scope="col">
								Kept
							</th>
						</tr>
					</thead>
					<tbody>
						<tr>
							<td><code>orp2_token</code></td>
							<td>Cookie, needed</td>
							<td>Keeps you signed in.</td>
							<td>Until you sign out, the session expires, or you close the browser</td>
						</tr>
						<tr>
							<td><code>orp2_token_lifetime</code></td>
							<td>Local storage, needed</td>
							<td>The length of your session, to renew it in time.</td>
							<td>Until you sign out</td>
						</tr>
						<tr>
							<td><code>openrport-color-scheme</code></td>
							<td>Local storage, needed</td>
							<td>Your light or dark theme.</td>
							<td>Until you clear it</td>
						</tr>
						<tr>
							<td><code>billing_banners_dismissed</code></td>
							<td>Session storage, needed</td>
							<td>Billing notices you closed.</td>
							<td>Until you close the tab</td>
						</tr>
						<tr>
							<td>Your cookie choice</td>
							<td>Browser storage, needed</td>
							<td>Remembers whether you accepted or declined analytics.</td>
							<td>Until you change it or clear it</td>
						</tr>
						<tr>
							<td><code>_ga</code>, <code>_ga_*</code></td>
							<td>Cookie, analytics</td>
							<td>Google Analytics: tells visits apart. Only set after you accept.</td>
							<td>Up to 2 years</td>
						</tr>
					</tbody>
				</table>
			</div>
			<p>
				You can change your choice at any time with <strong>Cookie settings</strong> at the bottom of the public pages.
			</p>
		</section>

		<section id="subprocessors">
			<h2>5. Who processes data for us</h2>
			<p>
				We use these providers to run the Service. Each processes data only for the purpose listed, under its own data
				protection terms.
			</p>
			<div class="legal-table">
				<table>
					<thead>
						<tr>
							<th scope="col">
								Provider
							</th>
							<th scope="col">
								Purpose
							</th>
							<th scope="col">
								Where
							</th>
							<th scope="col">
								When
							</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="s in SUBPROCESSORS"
							:key="s.name"
						>
							<td><strong>{{ s.name }}</strong></td>
							<td>{{ s.purpose }}</td>
							<td>{{ s.location }}</td>
							<td>{{ s.when }}</td>
						</tr>
					</tbody>
				</table>
			</div>
			<p>
				Your own Google Cloud Storage buckets, used for cloud storage, aren’t ours: Google processes those files for you,
				under your agreement with Google, not as our provider.
			</p>
			<p>
				We share data with others only when you ask us to, to protect the Service or other people from harm, or when the
				law requires it. If {{ LEGAL.operator }} is merged or sold, the new owner takes on this policy.
			</p>
		</section>

		<section id="where">
			<h2>6. Where your data is</h2>
			<p>
				The Service runs on Google Cloud in the United States. Its servers are in the us-central1 (Iowa) and us-east1
				(South Carolina) regions. The database (Cloud SQL for PostgreSQL) is in us-central1, and its daily backups
				are kept in Google’s data centers in the United States. Recordings of remote desktops are kept in Cloud Storage
				in the United States, encrypted before they leave our servers. Files in Procy storage are kept in Cloud Storage
				in us-central1, not encrypted by Procy. If you are outside the United States, your data
				is transferred there.
			</p>
		</section>

		<section id="retention">
			<h2>7. How long we keep it</h2>
			<ul>
				<li><strong>Tunnel activity and device connection events:</strong> 30 days, then deleted.</li>
				<li>
					<strong>Recordings of terminals and remote desktops:</strong> 90 days, unless your organization chooses another
					time or an administrator deletes them sooner.
				</li>
				<li>
					<strong>AI agent calls:</strong> 90 days. What an agent got back is kept for a day. The audit log keeps its own
					record of each call.
				</li>
				<li>
					<strong>Files in Procy storage:</strong> as long as your organization keeps them. A deleted or overwritten file
					can be restored for 7 days. All of them are deleted 30 days after your organization is deleted, turns Procy
					storage off, or moves shared storage elsewhere, unless it turns it on again before then. Files in your own
					bucket are never deleted by Procy.
				</li>
				<li><strong>Usage records:</strong> hourly detail for 90 days, daily totals for 25 months.</li>
				<li>
					<strong>Everything else in an organization</strong> (members, devices, monitoring data, command history,
					scripts, vault, audit log): as long as the organization exists, or until you delete it sooner.
				</li>
				<li>
					<strong>A deleted organization:</strong> suspended at once, and deleted for good after 30 days, including its
					vault key. Until then, any of its administrators can cancel the deletion.
				</li>
				<li>
					<strong>Backups:</strong> the database is backed up daily and kept for 7 days, with point-in-time recovery for 7
					days. Deleted data leaves the backups when they expire.
				</li>
				<li><strong>Billing records:</strong> as long as tax and accounting law requires, once paid plans exist.</li>
			</ul>
		</section>

		<section id="export">
			<h2>8. Getting your data, and deleting it</h2>
			<ul>
				<li>
					<strong>Export.</strong> Administrators can download the organization’s configuration as JSON under Settings,
					Organization: users and their groups, user groups, devices, device groups, stored tunnels, schedules and the
					script library. It leaves out secrets such as tokens, device credentials and vault values.
				</li>
				<li>
					<strong>Delete an organization.</strong> Administrators can delete it under Settings, Organization (see
					<a href="#retention">How long we keep it</a>).
				</li>
				<li>
					<strong>Leave an organization.</strong> An administrator can remove a member, which ends their sessions and API
					tokens there.
				</li>
				<li>
					<strong>Anything else</strong>, such as deleting your account across all organizations: write to
					<a :href="`mailto:${LEGAL.privacyContact}`">{{ LEGAL.privacyContact }}</a>.
				</li>
			</ul>
		</section>

		<section id="security">
			<h2>9. How we protect it</h2>
			<p>
				Devices connect out to the Service and check the server’s key; the web interface and API use HTTPS.
				Organizations are separated from each other, vault entries and recordings are encrypted with a key per organization, and sign-in
				is through Google or Microsoft. Our <NuxtLink to="/security">security page</NuxtLink> has more, and how to report a
				vulnerability.
			</p>
			<p>
				If a breach affects your personal data, we will tell you and the authorities as the law requires.
			</p>
		</section>

		<section id="rights">
			<h2>10. Your rights</h2>
			<p>
				Depending on where you live, you may have the right to access, correct or delete your personal data, to get a
				copy of it, to object to or restrict how we use it, and to withdraw consent (for analytics, with Cookie
				settings). To use these rights, write to
				<a :href="`mailto:${LEGAL.privacyContact}`">{{ LEGAL.privacyContact }}</a>. We may need to confirm it’s you
				first. For data inside an organization, we may refer you to its administrators, who control it.
			</p>
			<p>You can also complain to your local data protection authority.</p>
		</section>

		<section id="children">
			<h2>11. Children</h2>
			<p>The Service is for businesses and professionals. It is not meant for children, and we don’t knowingly collect their data.</p>
		</section>

		<section id="changes">
			<h2>12. Changes to this policy</h2>
			<p>
				When we change this policy, we update the date at the top. For changes that matter, we email administrators
				before they take effect.
			</p>
		</section>

		<section id="contact">
			<h2>13. Contact</h2>
			<p>
				{{ LEGAL.operator }}. Privacy questions and requests:
				<a :href="`mailto:${LEGAL.privacyContact}`">{{ LEGAL.privacyContact }}</a>. Security vulnerabilities:
				<a :href="`mailto:${LEGAL.securityContact}`">{{ LEGAL.securityContact }}</a>.
			</p>
		</section>
	</LegalPage>
</template>

<script setup lang="ts">
import LegalPage from '~/components/legal/LegalPage.vue';
import { LEGAL, SUBPROCESSORS } from '~/utils/legal';

definePageMeta({ layout: 'public' });
useHead({
	title: 'Privacy Policy',
	meta: [{ name: 'description', content: 'What hosted Procy stores about you and your devices, why, for how long, and how to export or delete it.' }],
});

const sections = [
	{ id: 'who', title: 'Who we are' },
	{ id: 'data', title: 'What we store' },
	{ id: 'use', title: 'How we use it' },
	{ id: 'cookies', title: 'Cookies and browser storage' },
	{ id: 'subprocessors', title: 'Who processes data for us' },
	{ id: 'where', title: 'Where your data is' },
	{ id: 'retention', title: 'How long we keep it' },
	{ id: 'export', title: 'Export and deletion' },
	{ id: 'security', title: 'How we protect it' },
	{ id: 'rights', title: 'Your rights' },
	{ id: 'children', title: 'Children' },
	{ id: 'changes', title: 'Changes' },
	{ id: 'contact', title: 'Contact' },
];
</script>

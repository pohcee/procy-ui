<!-- Questions people ask before they sign up; each answer follows the docs (linked where there is more). -->
<template>
	<HomeSection
		id="faq"
		:title="t('Common questions')"
		tone="raised"
	>
		<template #lead>
			<AppRich :text="t('Something else? Write to {mail} or read the {docs}.')">
				<template #mail>
					<a
						:href="`mailto:${LEGAL.supportContact}`"
						:class="inlineLink"
					>{{ LEGAL.supportContact }}</a>
				</template>
				<template #docs>
					<a
						:href="docsPath('/docs/')"
						:class="inlineLink"
					>{{ t('docs') }}</a>
				</template>
			</AppRich>
		</template>
		<div class="max-w-3xl border-t border-app-border">
			<details
				v-for="q in questions"
				:key="q.link?.href ?? q.q"
				class="group border-b border-app-border"
			>
				<summary class="flex cursor-pointer list-none items-start justify-between gap-6 rounded-lg py-5 text-[17px] font-semibold leading-snug text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent [&::-webkit-details-marker]:hidden">
					{{ q.q }}
					<ChevronDown
						class="mt-0.5 h-5 w-5 shrink-0 text-app-text-3 transition-transform group-open:rotate-180 motion-reduce:transition-none"
						aria-hidden="true"
					/>
				</summary>
				<div class="max-w-2xl pb-6 text-[15px] leading-relaxed text-app-text-3">
					<p>{{ q.a }}</p>
					<a
						v-if="q.link"
						:href="q.link.href"
						:class="['mt-2 inline-block', inlineLink]"
					>{{ q.link.label }}</a>
				</div>
			</details>
		</div>
	</HomeSection>
</template>

<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next';
import { docsPath } from '~/utils/docs';
import AppRich from '~/components/app/AppRich.vue';
import HomeSection from '~/components/home/HomeSection.vue';
import { t, tn } from '~/utils/i18n';
import { LEGAL } from '~/utils/legal';

const props = withDefaults(defineProps<{ trialDays?: number }>(), { trialDays: 0 });

interface Question {
	q: string;
	a: string;
	link?: { label: string; href: string };
}

const questions = computed<Question[]>(() => [
	{
		q: t('What do I install on a device?'),
		a: t('The Procy client, a small program that runs as a service. The web interface gives you a one-line install command for Linux and Windows. On macOS and other systems you install it by hand.'),
		link: { label: t('Install and run a client'), href: docsPath('/docs/devices/install-and-run-a-client/') },
	},
	{
		q: t('Do I need to open ports on my firewall?'),
		a: t('No. Devices connect out to connect.procy.sh on port 80 or 443 and keep that connection open, and people connect through the website or the procy command on port 443. Strict firewalls and proxies may need an allow rule for outbound traffic. Ports 20000 to 30000 are only for public port tunnels, which new organizations don’t have unless an administrator turns them on.'),
		link: { label: t('Network requirements'), href: docsPath('/docs/hosted/network-requirements/') },
	},
	{
		q: t('How do I sign up?'),
		a: t('Choose Start free trial, name your organization and continue with your Google account (Gmail or Google Workspace) or your Microsoft work or school account. Personal Microsoft accounts aren’t accepted, and your organization’s Microsoft administrator may have to approve Procy first. A person reviews each new organization before it opens, and we email you when yours is ready.'),
		link: { label: t('Getting started on procy.sh'), href: docsPath('/docs/hosted/getting-started/') },
	},
	{
		q: t('What does it cost?'),
		a: props.trialDays
			? tn('Every organization starts with a free trial of {n} days, with every feature and no payment method needed. Hosted Procy is in preview and paid plans are being finalized; when they start, payments go through Stripe. Running Procy on your own server is free.', 'Every organization starts with a free trial of {n} days, with every feature and no payment method needed. Hosted Procy is in preview and paid plans are being finalized; when they start, payments go through Stripe. Running Procy on your own server is free.', props.trialDays)
			: t('Every organization starts with a free trial, with every feature and no payment method needed. Hosted Procy is in preview and paid plans are being finalized; when they start, payments go through Stripe. Running Procy on your own server is free.'),
		link: { label: t('Billing and usage'), href: docsPath('/docs/hosted/billing-and-usage/') },
	},
	{
		q: t('Can Procy see what goes through my tunnels?'),
		a: t('Procy doesn’t read or keep what goes through them. For each connection it records only who opened it, addresses, ports, byte counts and timing, and deletes that after 30 days. Connections with procy to a device with a recent client, and tunnels between devices, are also encrypted end to end: Procy servers relay this traffic encrypted and don’t see its contents.'),
		link: { label: t('Tunnel activity'), href: docsPath('/docs/remote-access/tunnel-activity/') },
	},
	{
		q: t('What happens when a connection is interrupted?'),
		a: t('Connections you make with procy to a device with a recent client, such as SSH, file copies, remote desktop and port forwards, continue after a short break: a server update, the device reconnecting or your network changing. You keep the same shell, and a copy goes on where it was. The device keeps the connection open for 90 seconds. With older devices or servers, procy tries again by itself where that is safe, and it won’t run a command twice. Public port tunnels opened on the website also come back after a server restart.'),
		link: { label: t('Connecting with procy'), href: docsPath('/docs/remote-access/connecting-with-procy/') },
	},
	{
		q: t('Are my sessions recorded?'),
		a: t('Only if your organization wants it. An administrator can turn on recording for terminals and for remote desktops opened on the website, each on its own, or allow only recorded terminals or recorded remote desktops on certain devices, and the person sees that the session is recorded. A remote desktop is recorded as pictures of the screen, about once a second, and the pointer, never keys as typed, the clipboard or sound. Not recorded: procy rdp and other connections through the procy program, tunnels, and VNC. Recordings are encrypted with your organization’s own key and deleted after the time you set. Commands you run on devices keep their output in the command history either way.'),
		link: { label: t('Recording sessions'), href: docsPath('/docs/remote-access/session-recording/') },
	},
	{
		q: t('Where is my data stored?'),
		a: t('On Google Cloud in the United States: servers in us-central1 (Iowa) and us-east1 (South Carolina), and the database in us-central1. Vault entries are encrypted with your organization’s own key.'),
		link: { label: t('Privacy Policy'), href: '/privacy' },
	},
	{
		q: t('Can I take my data with me, or delete it?'),
		a: t('Administrators can download the organization’s configuration as JSON at any time: users, groups, devices, tunnels, schedules and scripts. Deleting the organization suspends it at once and removes everything after 30 days, unless you cancel the deletion first.'),
		link: { label: t('Export or delete an organization'), href: docsPath('/docs/hosted/organizations/#export-your-organization') },
	},
	{
		q: t('Can I run Procy myself?'),
		a: t('Yes. Procy is open source under the AGPL-3.0. A self-hosted server has the same features, with SQLite for a single server or Postgres for a cluster.'),
		link: { label: t('Self-hosting guide'), href: docsPath('/docs/self-hosting/') },
	},
]);

const inlineLink = 'rounded font-medium text-app-link underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent';
</script>

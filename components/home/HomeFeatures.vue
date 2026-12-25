<!-- What Procy can do, each line backed by a page of the docs (linked), then open source and self-hosting. -->
<template>
	<HomeSection
		id="features"
		:title="t('Everything you need to look after a fleet')"
	>
		<template #lead>
			{{ t('The same features on procy.sh and on a server you run yourself.') }}
		</template>
		<ul class="grid gap-px overflow-hidden rounded-2xl border border-app-border bg-app-border sm:grid-cols-2 lg:grid-cols-3">
			<li
				v-for="f in features"
				:key="f.doc"
				:class="['flex flex-col bg-app-surface p-6 sm:p-7', f.wide ? 'sm:col-span-2 lg:col-span-3' : '']"
			>
				<span
					:class="['flex h-9 w-9 items-center justify-center rounded-[10px]', f.wide ? 'bg-app-sky-bg text-app-sky' : 'bg-app-blue-bg text-app-blue']"
					aria-hidden="true"
				>
					<component
						:is="f.icon"
						class="h-[18px] w-[18px]"
					/>
				</span>
				<h3 class="mt-4 text-[17px] font-semibold leading-snug text-app-text">
					{{ f.title }}
				</h3>
				<p :class="['mt-2 flex-1 text-[15px] leading-relaxed text-app-text-3', f.wide ? 'max-w-3xl' : '']">
					{{ f.text }}
				</p>
				<a
					:href="f.doc"
					class="mt-4 self-start rounded text-[13px] font-medium text-app-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				>{{ t('Read the docs') }}<span class="sr-only"> {{ f.about }}</span></a>
			</li>
		</ul>

		<div class="mt-6 flex flex-col gap-6 rounded-2xl border border-app-border bg-app-surface p-6 sm:p-7 md:flex-row md:items-center md:justify-between">
			<div class="flex gap-4">
				<span
					class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-app-muted text-app-text-2"
					aria-hidden="true"
				>
					<Github class="h-[18px] w-[18px]" />
				</span>
				<div class="max-w-2xl">
					<h3 class="text-[17px] font-semibold leading-snug text-app-text">
						{{ t('Open source, and yours to run') }}
					</h3>
					<p class="mt-2 text-[15px] leading-relaxed text-app-text-3">
						{{ t('Procy is open source under the AGPL-3.0. Run the same server on a machine of your own and your devices and data never leave your network.') }}
					</p>
				</div>
			</div>
			<div class="flex shrink-0 flex-wrap gap-3 md:pl-6">
				<a
					:href="docsPath('/docs/self-hosting/')"
					:class="button"
				>{{ t('Self-hosting guide') }}</a>
				<a
					href="https://github.com/pohcee/procy-server"
					rel="noopener"
					:class="button"
				>{{ t('Source code') }}</a>
			</div>
		</div>
	</HomeSection>
</template>

<script setup lang="ts">
import { Activity, Bot, Building2, Cable, CalendarClock, Cloud, KeyRound, PackageCheck, SquareTerminal, Upload, UserCheck, Video, Github, Braces } from 'lucide-vue-next';
import { docsPath } from '~/utils/docs';
import HomeSection from '~/components/home/HomeSection.vue';
import { t } from '~/utils/i18n';

// about: the end of the link's text for screen readers ("Read the docs about …").
const features = computed(() => [
	{
		icon: SquareTerminal,
		title: t('Commands and scripts'),
		about: t('about commands and scripts'),
		text: t('Run a command on one device or many. The script library keeps a Linux, Windows and macOS version of each script, with its full history.'),
		doc: docsPath('/docs/automation/command-execution/'),
	},
	{
		icon: Cable,
		title: t('Tunnels'),
		about: t('about tunnels'),
		text: t('Reach SSH, remote desktop or a device’s web page through your sign-in, without a public port. Tunnels between devices link two sites, such as warehouse terminals and their ERP server, and can fail over to a second device.'),
		doc: docsPath('/docs/remote-access/connecting-with-procy/'),
	},
	{
		icon: UserCheck,
		title: t('Access on request'),
		about: t('about access on request'),
		text: t('Decide which devices need approval. People ask with a reason, someone you name allows it for a set time, and access ends by itself.'),
		doc: docsPath('/docs/remote-access/access-requests/'),
	},
	{
		icon: Video,
		title: t('Session recordings'),
		about: t('about session recordings'),
		text: t('Record the terminals and remote desktops your team opens on the website, and replay them later. Each is off until you turn it on, and you can require it.'),
		doc: docsPath('/docs/remote-access/session-recording/'),
	},
	{
		icon: Bot,
		title: t('AI agents within limits'),
		about: t('about ai agents within limits'),
		text: t('Let an AI agent use only the scripts and web requests you publish to it, on the devices you pick. Risky calls can wait for a person’s approval, and one switch stops every agent.'),
		doc: docsPath('/docs/automation/agent-access/'),
	},
	{
		icon: Activity,
		title: t('Monitoring'),
		about: t('about monitoring'),
		text: t('CPU, memory, IO and disk fill levels for every device. Pull the data through the API to feed your own alerting.'),
		doc: docsPath('/docs/devices/monitoring/'),
	},
	{
		icon: PackageCheck,
		title: t('Update status'),
		about: t('about update status'),
		text: t('See which operating system updates are pending on each device, all in one place, without signing in to each of them.'),
		doc: docsPath('/docs/devices/supervising-update-status/'),
	},
	{
		icon: CalendarClock,
		title: t('Schedules'),
		about: t('about schedules'),
		text: t('Repeat a command or script on a timetable: backups every night, updates on Sunday morning.'),
		doc: docsPath('/docs/automation/schedules/'),
	},
	{
		icon: Upload,
		title: t('File uploads'),
		about: t('about file uploads'),
		text: t('Copy a file from your computer to one device or many at once, to roll out software or configuration.'),
		doc: docsPath('/docs/automation/file-reception/'),
	},
	{
		icon: KeyRound,
		title: t('Vault'),
		about: t('about vault'),
		text: t('Share passwords, keys and notes with your team, encrypted with your organization’s own key, per device or for everyone.'),
		doc: docsPath('/docs/automation/vault/'),
	},
	{
		icon: Building2,
		title: t('Organizations and roles'),
		about: t('about organizations and roles'),
		text: t('User groups grant permissions per function and access per device or device group. Require Google or Microsoft sign-in for everyone.'),
		doc: docsPath('/docs/hosted/permissions-model/'),
	},
	{
		icon: Braces,
		title: t('API and CLI'),
		about: t('about api and cli'),
		text: t('One procy program for Linux, macOS, FreeBSD and Windows: SSH, file copies, forwarding and drives from your terminal. SSH sessions, copies and forwards carry on after a short break, such as a server update. Automate the rest with the REST API.'),
		doc: docsPath('/docs/api-and-cli/'),
	},
	// New, and the last of 13: it takes the whole last row.
	{
		icon: Cloud,
		title: t('Cloud storage'),
		about: t('about cloud storage'),
		text: t('Copy a folder or shared drive of a device to your own Google Cloud Storage bucket, one way or both ways, and make a bucket a drive on a device that programs use like a local disk. Files go directly between the device and Google, never through Procy.'),
		doc: docsPath('/docs/remote-access/cloud-storage/'),
		wide: true,
	},
]);

const button = 'inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-app-border-strong bg-app-surface px-4 text-sm font-medium text-app-text transition-colors hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent';
</script>

<!-- What Procy can do, each line backed by a page of the docs (linked), then open source and self-hosting. -->
<template>
	<HomeSection
		id="features"
		title="Everything you need to look after a fleet"
	>
		<template #lead>
			The same features on procy.sh and on a server you run yourself.
		</template>
		<ul class="grid gap-px overflow-hidden rounded-2xl border border-app-border bg-app-border sm:grid-cols-2 lg:grid-cols-3">
			<li
				v-for="f in features"
				:key="f.title"
				class="flex flex-col bg-app-surface p-6 sm:p-7"
			>
				<span
					class="flex h-9 w-9 items-center justify-center rounded-[10px] bg-app-blue-bg text-app-blue"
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
				<p class="mt-2 flex-1 text-[15px] leading-relaxed text-app-text-3">
					{{ f.text }}
				</p>
				<a
					:href="f.doc"
					class="mt-4 self-start rounded text-[13px] font-medium text-app-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				>Read the docs<span class="sr-only"> about {{ f.title.toLowerCase() }}</span></a>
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
						Open source, and yours to run
					</h3>
					<p class="mt-2 text-[15px] leading-relaxed text-app-text-3">
						Procy is AGPL-3.0, a fork of the open-source rport. Run the same server on a machine of your own and
						your devices and data never leave your network.
					</p>
				</div>
			</div>
			<div class="flex shrink-0 flex-wrap gap-3 md:pl-6">
				<a
					href="/docs/self-hosting/"
					:class="button"
				>Self-hosting guide</a>
				<a
					href="https://github.com/pohcee/procy-server"
					rel="noopener"
					:class="button"
				>Source code</a>
			</div>
		</div>
	</HomeSection>
</template>

<script setup lang="ts">
import { Activity, Bot, Building2, Cable, CalendarClock, KeyRound, PackageCheck, SquareTerminal, Upload, UserCheck, Video, Github, Braces } from 'lucide-vue-next';
import HomeSection from '~/components/home/HomeSection.vue';

const features = [
	{
		icon: SquareTerminal,
		title: 'Commands and scripts',
		text: 'Run a command on one device or many. The script library keeps a Linux, Windows and macOS version of each script, with its full history.',
		doc: '/docs/automation/command-execution/',
	},
	{
		icon: Cable,
		title: 'Tunnels',
		text: 'Reach SSH, remote desktop or a device’s web page through your sign-in, without a public port. Tunnels between devices link two sites, such as warehouse terminals and their ERP server, and can fail over to a second device.',
		doc: '/docs/remote-access/connecting-with-procy/',
	},
	{
		icon: UserCheck,
		title: 'Access on request',
		text: 'Decide which devices need approval. People ask with a reason, someone you name allows it for a set time, and access ends by itself.',
		doc: '/docs/remote-access/access-requests/',
	},
	{
		icon: Video,
		title: 'Session recordings',
		text: 'Record the terminals and remote desktops your team opens on the website, and replay them later. Each is off until you turn it on, and you can require it.',
		doc: '/docs/remote-access/session-recording/',
	},
	{
		icon: Bot,
		title: 'AI agents within limits',
		text: 'Let an AI agent use only the scripts and web requests you publish to it, on the devices you pick. Risky calls can wait for a person’s approval, and one switch stops every agent.',
		doc: '/docs/automation/agent-access/',
	},
	{
		icon: Activity,
		title: 'Monitoring',
		text: 'CPU, memory, IO and disk fill levels for every device. Pull the data through the API to feed your own alerting.',
		doc: '/docs/devices/monitoring/',
	},
	{
		icon: PackageCheck,
		title: 'Update status',
		text: 'See which operating system updates are pending on each device, all in one place, without signing in to each of them.',
		doc: '/docs/devices/supervising-update-status/',
	},
	{
		icon: CalendarClock,
		title: 'Schedules',
		text: 'Repeat a command or script on a timetable: backups every night, updates on Sunday morning.',
		doc: '/docs/automation/schedules/',
	},
	{
		icon: Upload,
		title: 'File uploads',
		text: 'Copy a file from your computer to one device or many at once, to roll out software or configuration.',
		doc: '/docs/automation/file-reception/',
	},
	{
		icon: KeyRound,
		title: 'Vault',
		text: 'Share passwords, keys and notes with your team, encrypted with your organization’s own key, per device or for everyone.',
		doc: '/docs/automation/vault/',
	},
	{
		icon: Building2,
		title: 'Organizations and roles',
		text: 'User groups grant permissions per function and access per device or device group. Require Google or Microsoft sign-in for everyone.',
		doc: '/docs/hosted/permissions-model/',
	},
	{
		icon: Braces,
		title: 'API and CLI',
		text: 'One procy program for Linux, macOS, FreeBSD and Windows: SSH, file copies, forwarding and drives from your terminal. Automate the rest with the REST API.',
		doc: '/docs/api-and-cli/',
	},
];

const button = 'inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-app-border-strong bg-app-surface px-4 text-sm font-medium text-app-text transition-colors hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent';
</script>

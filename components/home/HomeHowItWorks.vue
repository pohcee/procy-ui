<!-- How it works: the three steps from signup to a managed device (docs: hosted/getting-started). -->
<template>
	<HomeSection
		id="how-it-works"
		title="How it works"
		tone="raised"
	>
		<template #lead>
			A small client runs on each device and holds one connection to Procy. Everything else happens in your browser.
		</template>
		<ol class="relative grid gap-10 lg:grid-cols-3 lg:gap-12">
			<!-- The dashed line of the hero's tunnels, joining the steps on wide screens. -->
			<span
				class="pointer-events-none absolute left-5 right-[calc(33.333%-1.25rem)] top-5 hidden border-t-2 border-dashed border-app-accent/40 lg:block"
				aria-hidden="true"
			/>
			<li
				v-for="(s, i) in steps"
				:key="s.title"
				class="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 lg:block"
			>
				<span
					class="relative flex h-10 w-10 items-center justify-center rounded-full bg-app-accent text-[15px] font-semibold text-white ring-8 ring-app-surface"
					aria-hidden="true"
				>{{ i + 1 }}</span>
				<div class="lg:mt-6">
					<h3 class="text-[17px] font-semibold leading-snug text-app-text">
						<span class="sr-only">Step {{ i + 1 }}: </span>{{ s.title }}
					</h3>
					<p class="mt-2 text-[15px] leading-relaxed text-app-text-3">
						{{ s.text }}
					</p>
					<p class="mt-4 inline-flex max-w-full items-center gap-2 rounded-lg border border-app-border bg-app-bg px-3 py-2 font-mono text-xs text-app-text-2">
						<span class="sr-only">For example: </span>
						<span class="truncate">{{ s.sample }}</span>
					</p>
				</div>
			</li>
		</ol>
	</HomeSection>
</template>

<script setup lang="ts">
import HomeSection from '~/components/home/HomeSection.vue';

const steps = [
	{
		title: 'Install the client',
		text: 'Add a device in Procy and copy the one-line install command for Linux or Windows. On macOS and other systems, install the client by hand.',
		sample: 'Linux as root, Windows in PowerShell',
	},
	{
		title: 'It connects out',
		text: 'The client opens one long-lived connection to Procy on port 80 or 443 and checks the server’s key. Nothing to open on your firewall.',
		sample: 'connect.procy.sh:443  outbound',
	},
	{
		title: 'Manage it from anywhere',
		text: 'The device shows up on the Devices page within seconds. Run commands, open SSH or remote desktop in the browser or with procy, and watch its health.',
		sample: 'db-02  online  Ubuntu 24.04',
	},
];
</script>

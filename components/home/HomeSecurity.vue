<!-- Security and trust: what keeps devices and organizations safe (docs: network-requirements, organizations, tunnel-activity). -->
<template>
	<HomeSection
		id="security"
		:title="t('Careful with the keys to your machines')"
		tone="raised"
	>
		<template #lead>
			{{ t('Procy reaches into your network, so it is built to need as little trust as possible.') }}
		</template>
		<div class="grid gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
			<div>
				<ul class="grid gap-x-10 gap-y-8 sm:grid-cols-2">
					<li
						v-for="(p, i) in points"
						:key="i"
					>
						<component
							:is="p.icon"
							class="h-5 w-5 text-app-accent"
							aria-hidden="true"
						/>
						<h3 class="mt-3 text-[15px] font-semibold text-app-text">
							{{ p.title }}
						</h3>
						<p class="mt-1.5 text-[15px] leading-relaxed text-app-text-3">
							{{ p.text }}
						</p>
					</li>
				</ul>
				<p class="mt-10 text-[15px] text-app-text-3">
					<AppRich :text="t('Found a vulnerability? See our {policy} for how to report it.')">
						<template #policy>
							<NuxtLink
								to="/security"
								class="rounded font-medium text-app-link underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
							>{{ t('security policy') }}</NuxtLink>
						</template>
					</AppRich>
				</p>
			</div>

			<!-- Both ends connect out: a figure in the hero's night colors and dashed tunnel lines. -->
			<figure class="relative order-first self-start overflow-hidden rounded-2xl bg-[#10161F] p-6 text-white ring-1 ring-white/10 sm:p-8 lg:order-none">
				<div
					class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(37,99,235,0.32),transparent_70%)]"
					aria-hidden="true"
				/>
				<div
					class="relative flex flex-col items-stretch"
					aria-hidden="true"
				>
					<div class="rounded-xl border border-white/15 bg-white/[0.04] p-4">
						<p class="text-[13px] font-medium text-[#C2CAD6]">
							{{ t('Your network') }}
						</p>
						<div class="mt-3 flex items-center gap-3">
							<Server class="h-5 w-5 text-[#4ADE80]" />
							<span class="font-mono text-[13px]">db-02</span>
							<span class="ml-auto text-xs text-[#8E99A8]">{{ t('behind NAT') }}</span>
						</div>
						<p class="mt-3 border-t border-dashed border-white/20 pt-3 text-xs text-[#8E99A8]">
							{{ t('Firewall: no inbound port, no port forward') }}
						</p>
					</div>
					<div class="flex items-center gap-3 py-2 pl-6">
						<span class="h-12 border-l-2 border-dashed border-[#60A5FA]" />
						<span class="text-xs text-[#93B8FF]">{{ t('connects out on port 80 or 443') }}</span>
					</div>
					<div class="rounded-xl bg-app-accent px-4 py-3.5 ring-1 ring-white/20">
						<p class="font-mono text-[13px] font-medium">
							connect.procy.sh
						</p>
						<p class="mt-0.5 text-xs text-white/80">
							{{ t('Procy’s servers on Google Cloud') }}
						</p>
					</div>
					<div class="flex items-center gap-3 py-2 pl-6">
						<span class="h-12 border-l-2 border-dashed border-[#60A5FA]" />
						<span class="text-xs text-[#93B8FF]">{{ t('HTTPS, signed in with Google or Microsoft') }}</span>
					</div>
					<div class="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.04] p-4">
						<Laptop class="h-5 w-5 text-[#C2CAD6]" />
						<span class="text-[13px]">{{ t('You, in the browser') }}</span>
					</div>
				</div>
				<figcaption class="relative mt-6 text-[13px] leading-relaxed text-[#C2CAD6]">
					{{ t('The device and your browser both connect out to Procy. Nothing on your network listens for the internet.') }}
				</figcaption>
			</figure>
		</div>
	</HomeSection>
</template>

<script setup lang="ts">
import { ArrowUpRight, BadgeCheck, Building2, Laptop, LockKeyhole, ScrollText, Server, UserCheck } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import HomeSection from '~/components/home/HomeSection.vue';
import { t } from '~/utils/i18n';

const points = computed(() => [
	{
		icon: ArrowUpRight,
		title: t('Connections through your sign-in'),
		text: t('Devices connect out, and people connect through their sign-in. New organizations on procy.sh have no public ports at all, unless an administrator turns them on.'),
	},
	{
		icon: BadgeCheck,
		title: t('The client checks the server'),
		text: t('Each client verifies the server’s own key fingerprint before it trusts the connection, on port 80 and 443 alike.'),
	},
	{
		icon: Building2,
		title: t('Organizations kept apart'),
		text: t('A member of one organization sees nothing of another. Each organization’s vault is encrypted with its own key.'),
	},
	{
		icon: LockKeyhole,
		title: t('Google or Microsoft sign-in'),
		text: t('Organizations on procy.sh require Google or Microsoft sign-in, so nobody has a Procy password to lose or reuse.'),
	},
	{
		icon: ScrollText,
		title: t('Audit log and tunnel activity'),
		text: t('See what was done in your organization, and who opened each connection, from where, and whether it was encrypted to the device. Tunnel activity never holds what passed through.'),
	},
	{
		icon: UserCheck,
		title: t('Every organization reviewed'),
		text: t('A person reviews each new organization before it opens, which keeps abuse off the service.'),
	},
]);
</script>

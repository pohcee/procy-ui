<template>
	<footer class="border-t border-app-border bg-app-surface">
		<div class="mx-auto w-full max-w-6xl px-4 pb-8 pt-14 text-sm sm:px-6">
			<div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
				<div class="max-w-xs">
					<NuxtLink
						to="/"
						class="inline-flex items-center gap-2 rounded-lg font-bold tracking-tight text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-app-accent"
					>
						<img
							src="/favicon.svg"
							alt=""
							width="24"
							height="24"
							class="h-6 w-6"
						>
						Procy
					</NuxtLink>
					<p class="mt-3 leading-relaxed text-app-text-3">
						Remote access and management for your servers, routers and workstations. Hosted at procy.sh, or on
						your own server.
					</p>
				</div>
				<div class="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4">
					<nav
						v-for="col in columns"
						:key="col.title"
						:aria-labelledby="`footer-${col.id}`"
					>
						<h2
							:id="`footer-${col.id}`"
							class="text-[13px] font-semibold text-app-text"
						>
							{{ col.title }}
						</h2>
						<ul class="mt-3 flex flex-col gap-2.5 text-app-text-3">
							<li
								v-for="l in col.links"
								:key="l.label"
							>
								<NuxtLink
									v-if="l.to"
									:to="l.to"
									:class="link"
								>
									{{ l.label }}
								</NuxtLink>
								<a
									v-else
									:href="l.href"
									:rel="l.href?.startsWith('http') ? 'noopener' : undefined"
									:class="link"
								>{{ l.label }}</a>
							</li>
							<!-- The Legal column ends with the consent banner's "Cookie settings" link (procy.sh's analytics only). -->
							<li v-if="col.id === 'legal' && analytics.enabled">
								<CookieSettingsLink />
							</li>
						</ul>
					</nav>
				</div>
			</div>
			<p class="mt-14 border-t border-app-border-subtle pt-6 text-[13px] text-app-text-4">
				© {{ year }} {{ LEGAL.operator }}. Procy is operated by {{ LEGAL.operator }} and is open source under the
				AGPL-3.0.
			</p>
		</div>
	</footer>
</template>

<script setup lang="ts">
import { LEGAL } from '~/utils/legal';

interface FooterLink {
	label: string;
	/** An app route. */
	to?: string;
	/** Anything else (docs, mail, GitHub). */
	href?: string;
}

const year = new Date().getFullYear();

const columns: { id: string; title: string; links: FooterLink[] }[] = [
	{
		id: 'product',
		title: 'Product',
		links: [
			{ label: 'Features', to: '/#features' },
			{ label: 'Pricing', to: '/#pricing' },
			{ label: 'Start free trial', to: '/signup' },
			{ label: 'Sign in', to: '/auth' },
		],
	},
	{
		id: 'resources',
		title: 'Resources',
		links: [
			{ label: 'Docs', href: '/docs/' },
			{ label: 'What’s new', href: '/docs/whats-new/' },
			{ label: 'Getting started', href: '/docs/hosted/getting-started/' },
			{ label: 'Self-hosting', href: '/docs/self-hosting/' },
			{ label: 'Source on GitHub', href: 'https://github.com/pohcee/procy-server' },
		],
	},
	{
		id: 'contact',
		title: 'Contact',
		links: [
			{ label: LEGAL.supportContact, href: `mailto:${LEGAL.supportContact}` },
			{ label: 'Report a vulnerability', to: '/security' },
			{ label: 'Network requirements', href: '/docs/hosted/network-requirements/' },
		],
	},
	{
		id: 'legal',
		title: 'Legal',
		links: [
			{ label: 'Terms of Service', to: '/terms' },
			{ label: 'Acceptable use', to: '/terms#acceptable-use' },
			{ label: 'Privacy Policy', to: '/privacy' },
			{ label: 'Cookies', to: '/privacy#cookies' },
		],
	},
];

const analytics = useAnalyticsState();
const link = 'rounded underline-offset-2 hover:text-app-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent';
</script>

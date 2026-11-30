<!--
	A public legal page (terms, privacy, security): title, last-updated date, a contents list and the text.
	The text goes in the default slot as <section id="…"><h2>…</h2>…</section>, one per entry of `sections`.
-->
<template>
	<div class="mx-auto w-full max-w-6xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
		<header class="max-w-3xl border-b border-app-border pb-8">
			<h1 class="text-balance text-[34px] font-bold leading-[1.08] tracking-[-0.025em] text-app-text sm:text-[44px]">
				{{ title }}
			</h1>
			<p class="mt-4 text-pretty text-[17px] leading-relaxed text-app-text-3">
				{{ summary }}
			</p>
			<p class="mt-4 text-[13px] text-app-text-4">
				Last updated <time :datetime="LEGAL.lastUpdated">{{ formatLegalDate(LEGAL.lastUpdated) }}</time>
			</p>
		</header>

		<div class="mt-10 grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
			<nav
				aria-labelledby="legal-contents"
				class="rounded-xl border border-app-border bg-app-surface p-4 lg:sticky lg:top-6 lg:self-start lg:border-0 lg:bg-transparent lg:p-0"
			>
				<h2
					id="legal-contents"
					class="text-[13px] font-semibold text-app-text"
				>
					On this page
				</h2>
				<ol class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] lg:flex lg:flex-col lg:gap-2 lg:border-l lg:border-app-border">
					<li
						v-for="s in sections"
						:key="s.id"
					>
						<a
							:href="`#${s.id}`"
							class="block rounded py-0.5 text-app-text-3 lg:-ml-px lg:rounded-none lg:border-l lg:border-transparent lg:pl-3 hover:border-app-text-3 hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
						>{{ s.title }}</a>
					</li>
				</ol>
				<h2 class="mt-8 hidden text-[13px] font-semibold text-app-text lg:block">
					Related
				</h2>
				<ul class="mt-3 hidden flex-col gap-2 text-[13px] lg:flex">
					<li
						v-for="r in related"
						:key="r.to"
					>
						<NuxtLink
							:to="r.to"
							class="rounded text-app-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
						>
							{{ r.label }}
						</NuxtLink>
					</li>
				</ul>
			</nav>
			<article class="legal-prose min-w-0 max-w-[70ch]">
				<slot />
			</article>
		</div>
	</div>
</template>

<script setup lang="ts">
import { formatLegalDate, LEGAL } from '~/utils/legal';

const props = defineProps<{
	title: string;
	summary: string;
	sections: { id: string; title: string }[];
}>();

const pages = [
	{ to: '/terms', label: 'Terms of Service' },
	{ to: '/privacy', label: 'Privacy Policy' },
	{ to: '/security', label: 'Security' },
];
const related = computed(() => pages.filter(p => p.label !== props.title));
</script>

<style>
/* The text of a legal page: one type scale for every page, from the app's tokens. */
.legal-prose {
	color: rgb(var(--app-text-2));
	font-size: 15px;
	line-height: 1.7;
}
.legal-prose > section + section {
	margin-top: 3rem;
}
.legal-prose section {
	scroll-margin-top: 1.5rem;
}
.legal-prose h2 {
	color: rgb(var(--app-text));
	font-size: 22px;
	font-weight: 700;
	letter-spacing: -0.015em;
	line-height: 1.25;
}
.legal-prose h3 {
	color: rgb(var(--app-text));
	font-size: 16px;
	font-weight: 600;
	margin-top: 1.75rem;
}
.legal-prose p,
.legal-prose ul,
.legal-prose ol,
.legal-prose table {
	margin-top: 0.875rem;
}
.legal-prose ul {
	list-style: disc;
	padding-left: 1.25rem;
}
.legal-prose ol {
	list-style: decimal;
	padding-left: 1.25rem;
}
.legal-prose li + li {
	margin-top: 0.375rem;
}
.legal-prose strong {
	color: rgb(var(--app-text));
	font-weight: 600;
}
.legal-prose a {
	border-radius: 0.25rem;
	color: rgb(var(--app-link));
	text-decoration: underline;
	text-underline-offset: 2px;
}
.legal-prose a:focus-visible {
	outline: 2px solid rgb(var(--app-accent));
	outline-offset: 2px;
}
.legal-prose code {
	background: rgb(var(--app-muted));
	border-radius: 0.375rem;
	color: rgb(var(--app-text));
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 0.85em;
	padding: 0.1em 0.35em;
}
.legal-prose .legal-table {
	display: block;
	overflow-x: auto;
}
.legal-prose table {
	border-collapse: collapse;
	font-size: 14px;
	line-height: 1.55;
	min-width: 36rem;
	width: 100%;
}
.legal-prose th,
.legal-prose td {
	border-bottom: 1px solid rgb(var(--app-border));
	padding: 0.625rem 0.75rem 0.625rem 0;
	text-align: left;
	vertical-align: top;
}
.legal-prose th {
	color: rgb(var(--app-text));
	font-weight: 600;
}
</style>

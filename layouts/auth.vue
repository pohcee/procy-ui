<template>
	<div class="flex min-h-[100dvh] bg-app-bg font-sans text-app-text">
		<!-- Form column -->
		<div class="flex min-w-0 flex-1 flex-col px-4 py-5 sm:px-8 sm:py-7">
			<header class="flex items-center justify-between gap-3">
				<NuxtLink
					:to="homePath(language())"
					class="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-app-accent"
					:aria-label="t('Procy home')"
				>
					<img
						src="/favicon.svg"
						alt=""
						width="36"
						height="36"
						class="block h-9 w-9 shrink-0"
					>
					<span class="text-[17px] font-bold tracking-tight text-app-text">Procy</span>
				</NuxtLink>
				<LanguageSelect />
			</header>
			<main class="flex flex-1 items-center justify-center py-8 sm:py-12">
				<div class="w-full max-w-[400px]">
					<slot />
				</div>
			</main>
			<footer class="text-xs text-app-text-3">
				© Procy · {{ t('Remote management for your fleet') }} ·
				<a
					:href="docsPath('https://procy.sh/docs/')"
					target="_blank"
					rel="noopener"
					class="underline underline-offset-2 hover:text-app-text"
				>{{ t('Documentation') }}</a> ·
				<NuxtLink
					to="/terms"
					class="underline underline-offset-2 hover:text-app-text"
				>{{ t('Terms') }}</NuxtLink> ·
				<NuxtLink
					to="/privacy"
					class="underline underline-offset-2 hover:text-app-text"
				>{{ t('Privacy') }}</NuxtLink>

				<template v-if="analytics.enabled">
					·
					<CookieSettingsLink />
				</template>
			</footer>
		</div>

		<!-- Illustration panel (desktop only) -->
		<aside
			class="relative hidden w-[52%] max-w-[860px] flex-col justify-between overflow-hidden bg-[#10161F] p-10 text-white lg:flex"
			aria-hidden="true"
		>
			<div class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_45%,rgba(37,99,235,0.45),transparent_65%)]" />
			<div class="relative">
				<p class="text-sm font-semibold uppercase tracking-[0.08em] text-[#93B8FF]">
					Procy
				</p>
				<p class="mt-3 max-w-md text-[28px] font-bold leading-tight tracking-tight">
					{{ t('Every device, one secure tunnel away.') }}
				</p>
				<p class="mt-3 max-w-md text-[15px] text-[#C2CAD6]">
					{{ t('Run commands, open tunnels and watch your fleet from anywhere.') }}
				</p>
			</div>
			<img
				src="/img/procy-night.svg"
				alt=""
				width="760"
				height="640"
				class="relative ml-auto block h-auto w-[min(100%,720px)]"
			>
		</aside>
	</div>
</template>

<script setup lang="ts">
import { docsPath } from '~/utils/docs';
import LanguageSelect from '~/components/app/LanguageSelect.vue';
import { homePath } from '~/utils/homePath';
import { language, t } from '~/utils/i18n';

const analytics = useAnalyticsState();
</script>

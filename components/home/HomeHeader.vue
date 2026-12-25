<template>
	<header class="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-4 sm:gap-3 sm:px-6 sm:py-5">
		<NuxtLink
			:to="homePath(language())"
			class="flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-app-accent"
			:aria-label="t('Procy home')"
		>
			<img
				src="/favicon.svg"
				alt=""
				width="32"
				height="32"
				class="block h-8 w-8 shrink-0"
			>
			<!-- Narrow screens: the logo alone (the link is labelled), so the translated buttons fit. -->
			<span class="hidden text-[17px] font-bold tracking-tight text-app-text sm:inline">Procy</span>
		</NuxtLink>
		<nav
			:aria-label="t('Main')"
			class="flex items-center gap-1 lg:gap-2"
		>
			<NuxtLink
				:to="`${homePath(language())}#features`"
				:class="[linkClass, 'hidden md:inline-flex']"
			>
				{{ t('Features') }}
			</NuxtLink>
			<NuxtLink
				:to="`${homePath(language())}#pricing`"
				:class="[linkClass, 'hidden md:inline-flex']"
			>
				{{ t('Pricing') }}
			</NuxtLink>
			<a
				:href="docsPath('/docs/')"
				:class="[linkClass, 'hidden sm:inline-flex']"
			>{{ t('Docs') }}</a>
			<a
				href="https://github.com/pohcee/procy-server"
				rel="noopener"
				:class="[linkClass, 'hidden lg:inline-flex']"
			>GitHub</a>
			<span
				class="mx-1 hidden h-5 w-px bg-app-border sm:block"
				aria-hidden="true"
			/>
			<LanguageSelect />
			<AppButton
				to="/auth"
				variant="ghost"
				size="sm"
			>
				{{ t('Sign in') }}
			</AppButton>
			<AppButton
				to="/signup"
				size="sm"
			>
				{{ t('Start free trial') }}
			</AppButton>
		</nav>
	</header>
</template>

<script setup lang="ts">
import { docsPath } from '~/utils/docs';
import LanguageSelect from '~/components/app/LanguageSelect.vue';
import { homePath } from '~/utils/homePath';
import { language, t } from '~/utils/i18n';

const linkClass = 'h-9 items-center rounded-[10px] px-3 text-[13px] font-medium text-app-text-2 transition-colors hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent';
</script>

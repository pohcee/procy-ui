<!-- The public pages for signed-out visitors: the home page and the legal pages (terms, privacy, security). -->
<template>
	<div class="flex min-h-[100dvh] flex-col bg-app-bg font-sans text-app-text">
		<a
			href="#main"
			class="sr-only rounded-lg bg-app-surface px-3 py-2 text-sm font-medium text-app-text focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:outline focus:outline-2 focus:outline-app-accent"
		>{{ t('Skip to content') }}</a>
		<HomeHeader />
		<main
			id="main"
			class="flex-1"
		>
			<slot />
		</main>
		<HomeFooter />
	</div>
</template>

<script setup lang="ts">
import HomeFooter from '~/components/home/HomeFooter.vue';
import HomeHeader from '~/components/home/HomeHeader.vue';
import { t } from '~/utils/i18n';
</script>

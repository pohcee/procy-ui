<!--
	The analytics consent banner of the public pages: only where plugins/analytics.client.ts loaded Tag Manager (a
	server with [api] gtm_container_id, signed out, a public page). Accept grants analytics_storage only; Decline keeps
	everything denied. Non-modal: the page stays usable while it's open.
-->
<template>
	<div
		v-if="state.enabled && state.bannerOpen"
		ref="banner"
		role="dialog"
		aria-modal="false"
		aria-labelledby="analytics-consent-title"
		aria-describedby="analytics-consent-text"
		tabindex="-1"
		class="fixed inset-x-4 bottom-4 z-50 ml-auto max-w-[26rem] rounded-2xl border border-app-border-strong bg-app-surface p-4 text-sm text-app-text shadow-xl focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-app-accent sm:inset-x-auto sm:right-4"
		@keydown.esc="state.fromSettings && close()"
	>
		<p
			id="analytics-consent-title"
			class="font-semibold"
		>
			Analytics cookies
		</p>
		<p
			id="analytics-consent-text"
			class="mt-1 leading-relaxed text-app-text-2"
		>
			May we use Google Analytics cookies to count visits to these public pages? It’s analytics only: no advertising
			cookies, and nothing from inside the app. Declining sends no analytics cookies.
			<NuxtLink
				to="/privacy#cookies"
				class="underline underline-offset-2 hover:text-app-text"
			>Privacy Policy</NuxtLink>
		</p>
		<div class="mt-3 flex gap-2">
			<AppButton
				size="sm"
				@click="accept"
			>
				Accept
			</AppButton>
			<AppButton
				size="sm"
				variant="secondary"
				@click="decline"
			>
				Decline
			</AppButton>
		</div>
	</div>
</template>

<script setup lang="ts">
const { state, accept, decline, close } = useAnalyticsConsent();
const banner = ref<HTMLElement | null>(null);

// Opened with "Cookie settings": move focus to the banner, and back to the link when it closes.
let opener: HTMLElement | null = null;
watch(() => state.value.bannerOpen && state.value.fromSettings, async (fromSettings) => {
	if (fromSettings) {
		opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		await nextTick();
		banner.value?.focus();
	}
});
watch(() => state.value.bannerOpen, (open) => {
	if (!open && opener) {
		opener.focus();
		opener = null;
	}
});
</script>

<template>
	<NuxtLayout>
		<NuxtPage />
	</NuxtLayout>
	<!-- Public pages of a server with analytics on only (plugins/analytics.client.ts). -->
	<AnalyticsConsent />
</template>

<script setup lang="ts">
import { clearLegacyAuthCookies } from '~/utils/authToken';

useTheme();
usePreferencesSync();

// Drop auth cookies left by the original rport UI / earlier builds (see utils/authToken.ts).
onMounted(() => clearLegacyAuthCookies());

const appName = 'Procy';
useHead({
	// "Login · Procy"; plain "Procy" when a page sets no title.
	titleTemplate: (title?: string) => (title && title !== appName ? `${title} · ${appName}` : appName),
});
</script>

<style>

</style>

<!-- "Cookie settings" in the public pages' footers: reopens the analytics consent banner. Nothing without analytics. -->
<template>
	<button
		v-if="state.enabled"
		type="button"
		class="rounded underline underline-offset-2 hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
		@click="openSettings"
	>
		Cookie settings
	</button>
</template>

<script setup lang="ts">
const { state, openSettings } = useAnalyticsConsent();
</script>

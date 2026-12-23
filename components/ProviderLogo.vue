<template>
	<!-- The logo of a sign-in provider's button: Google's "G", Microsoft's squares, else a key. -->
	<GoogleLogo v-if="type === 'google'" />
	<MicrosoftLogo v-else-if="type === 'microsoft'" />
	<KeyRound
		v-else
		class="h-[18px] w-[18px] shrink-0 text-app-text-3"
		aria-hidden="true"
	/>
</template>

<script setup lang="ts">
import { KeyRound } from 'lucide-vue-next';
import GoogleLogo from '~/components/GoogleLogo.vue';
import MicrosoftLogo from '~/components/MicrosoftLogo.vue';
import type { OidcProviderType } from '~/utils/oidc';

defineProps<{ type: OidcProviderType }>();
</script>

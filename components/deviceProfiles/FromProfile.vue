<template>
	<!-- Of a copy or cloud drive that a device profile made: which one, and that it is changed there. -->
	<p class="text-[13px] text-app-text-2">
		<AppRich :text="link ? t('From the device profile {profile}. Changes are made there.') : t('From the device profile {profile}.')">
			<template #profile>
				<NuxtLink
					v-if="link"
					:to="{ path: '/device-profiles/edit', query: { id } }"
					class="font-medium text-app-link underline underline-offset-2 [overflow-wrap:anywhere]"
				>{{ name || id }}</NuxtLink>
				<span
					v-else
					class="[overflow-wrap:anywhere]"
				>{{ name || id }}</span>
			</template>
		</AppRich>
	</p>
</template>

<script setup lang="ts">
import AppRich from '~/components/app/AppRich.vue';
import { t } from '~/utils/i18n';

/** `link`: for administrators, who can open it. */
defineProps<{ id: string; name?: string; link: boolean }>();
</script>

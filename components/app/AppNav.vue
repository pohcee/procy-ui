<template>
	<NavMenu
		:label="tc('navigation', 'Primary')"
		:sections="sections"
		@navigate="emit('navigate')"
	/>
</template>

<script setup lang="ts">
import NavMenu from '~/components/app/NavMenu.vue';
import { tc } from '~/utils/i18n';

const emit = defineEmits<{ (e: 'navigate'): void }>();
const { sections } = useAppNav();
</script>

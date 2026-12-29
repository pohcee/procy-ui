<template>
	<!-- The operator console's sidebar: platform-wide pages, then the operator's own settings. -->
	<NavMenu
		label="Operator console"
		:sections="sections"
		:drawer="drawer"
		@navigate="emit('navigate')"
	/>
</template>

<script setup lang="ts">
import NavMenu from '~/components/app/NavMenu.vue';

defineProps<{ drawer?: boolean }>();
const emit = defineEmits<{ (e: 'navigate'): void }>();
const { sections } = useOperatorNav();
</script>

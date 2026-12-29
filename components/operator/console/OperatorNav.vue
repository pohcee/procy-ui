<template>
	<!-- The operator console's sidebar: platform-wide pages, then the operator's own settings. -->
	<NavMenu
		label="Operator console"
		:sections="sections"
		@navigate="emit('navigate')"
	/>
</template>

<script setup lang="ts">
import NavMenu from '~/components/app/NavMenu.vue';

const emit = defineEmits<{ (e: 'navigate'): void }>();
const { sections } = useOperatorNav();
</script>

<!-- A session window (pages/connect/[id].vue): the whole screen, nothing around it. -->
<template>
	<div
		class="fixed inset-x-0 top-0 flex flex-col overflow-hidden overscroll-none bg-app-bg font-sans text-app-text"
		:style="style"
	>
		<slot />
	</div>
</template>

<script setup lang="ts">
const { style } = useVisibleArea();
</script>

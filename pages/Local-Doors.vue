<template>
	<div />
</template>

<script setup lang="ts">
import { localDoorsTarget } from '~/utils/tunnelList';

// The old address of tunnels between devices.
definePageMeta({
	middleware: to => navigateTo(localDoorsTarget(to.query), { replace: true }),
});
</script>

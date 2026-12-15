<!-- A question or message in the middle of the session window. -->
<template>
	<div class="absolute inset-0 z-20 flex overflow-y-auto bg-app-bg/85 px-4 py-6 backdrop-blur-[2px]">
		<div
			class="m-auto w-full max-w-[420px] rounded-2xl border border-app-border bg-app-surface p-5 text-app-text shadow-lg sm:p-6"
			:role="alert ? 'alert' : undefined"
		>
			<h1 class="text-[17px] font-semibold leading-snug">
				{{ title }}
			</h1>
			<p
				v-if="text"
				class="mt-1.5 whitespace-pre-line text-pretty break-words text-sm leading-relaxed text-app-text-2"
			>
				{{ text }}
			</p>
			<slot />
		</div>
	</div>
</template>

<script setup lang="ts">
defineProps<{ title: string; text?: string; alert?: boolean }>();
</script>

<!--
	A translated sentence with markup inside: each {name} of the text is the slot of that name.
	<AppRich :text="t('Write to {mail}.')"><template #mail><a …>…</a></template></AppRich>
-->
<template>
	<template
		v-for="(part, i) in richParts(text)"
		:key="i"
	>
		<slot
			v-if="'slot' in part"
			:name="part.slot"
		/>
		<!-- eslint-disable-next-line vue/singleline-html-element-content-newline -- a line break here would show as a space -->
		<template v-else>{{ part.text }}</template>
	</template>
</template>

<script setup lang="ts">
import { richParts } from '~/utils/i18n';

defineProps<{ text: string }>();
</script>

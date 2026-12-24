<!--
	A translated sentence with markup inside: each {name} of the text is the slot of that name.
	Braces that name no slot (a device called "{x}", filled in by t()) show as they are.
	<AppRich :text="t('Write to {mail}.')"><template #mail><a …>…</a></template></AppRich>
	Values a person chose (names, addresses) go in `params`, not into t(): filled in by t(), a name such as "{mail}"
	would show the slot in its place.
-->
<template>
	<template
		v-for="(part, i) in richParts(text)"
		:key="i"
	>
		<slot
			v-if="'slot' in part && $slots[part.slot]"
			:name="part.slot"
		/>
		<!-- eslint-disable-next-line vue/singleline-html-element-content-newline -- a line break here would show as a space -->
		<template v-else>{{ plain(part) }}</template>
	</template>
</template>

<script setup lang="ts">
import { richParts } from '~/utils/i18n';

const props = defineProps<{ text: string; params?: Record<string, string | undefined> }>();

const plain = (part: ReturnType<typeof richParts>[number]) => {
	if (!('slot' in part)) return part.text;
	return props.params && Object.hasOwn(props.params, part.slot) ? props.params[part.slot] ?? '' : `{${part.slot}}`;
};
</script>

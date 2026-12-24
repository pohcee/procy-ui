<!--
	The language switcher of the website and the sign-in page: each language by its own name. On narrow screens only
	the globe shows, with the invisible select over it (the label names it for screen readers).
-->
<template>
	<label class="relative inline-flex items-center rounded-[10px] text-app-text-2 max-lg:h-9 max-lg:w-9 max-lg:overflow-hidden max-lg:focus-within:outline max-lg:focus-within:outline-2 max-lg:focus-within:outline-offset-2 max-lg:focus-within:outline-app-accent max-lg:hover:bg-app-hover">
		<span class="sr-only">{{ t('Language') }}</span>
		<Globe
			class="pointer-events-none absolute left-2.5 h-4 w-4"
			aria-hidden="true"
		/>
		<select
			:value="language()"
			class="h-9 max-w-[11rem] cursor-pointer appearance-none rounded-[10px] border-0 bg-transparent pl-8 pr-2 text-[13px] max-lg:absolute max-lg:inset-0 max-lg:opacity-0 font-medium hover:bg-app-hover hover:text-app-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
			@change="pick(($event.target as HTMLSelectElement).value)"
		>
			<option
				v-for="l in LANGUAGES"
				:key="l.code"
				:value="l.code"
				:lang="l.code"
				class="bg-app-surface text-app-text"
			>
				{{ l.name }}{{ l.beta ? ` (${t('beta')})` : '' }}
			</option>
		</select>
	</label>
</template>

<script setup lang="ts">
import { Globe } from 'lucide-vue-next';
import { homePath, isHomePath } from '~/utils/homePath';
import { language, LANGUAGES, parseLanguage, t } from '~/utils/i18n';

const { choice } = useLanguage();
const route = useRoute();

const pick = async (value: string) => {
	const code = parseLanguage(value);
	if (!code) return;
	choice.value = code;
	// The website has an address per language. They are aliases of one page, which the router takes for the same place
	// unless it is forced.
	if (isHomePath(route.path)) await navigateTo({ path: homePath(code), hash: route.hash, force: true });
};
</script>

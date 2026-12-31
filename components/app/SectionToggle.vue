<template>
	<!--
		The title of a section that people can close, on a page with several. Goes inside the heading, which is in the
		section's first element; everything after that element is hidden while the section is closed (assets/css/sections.css).
		Which sections are closed is kept in the user's preferences. AppCard with a title has it built in.
		Usage:
			<section>
				<div><h2><SectionToggle id="recordings">Recordings</SectionToggle></h2> …actions… </div>
				…content…
			</section>
	-->
	<button
		v-if="several"
		ref="button"
		type="button"
		:aria-expanded="open"
		class="section-toggle -my-1.5 inline-flex min-h-9 max-w-full items-center gap-1.5 rounded py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
		@click="toggle"
	>
		<span class="min-w-0"><slot /></span>
		<ChevronDown
			:class="['h-4 w-4 shrink-0 text-app-text-3 transition-transform motion-reduce:transition-none', open ? 'rotate-180' : '']"
			aria-hidden="true"
		/>
	</button>
	<slot v-else />
</template>

<script setup lang="ts">
import { useEventListener, useMutationObserver } from '@vueuse/core';
import { ChevronDown } from 'lucide-vue-next';
import { sectionKey } from '~/utils/sections';

const props = defineProps<{
	/** Names the section on its page. */
	id: string;
	/** Already counted as a section by the parent. */
	counted?: boolean;
}>();
const emit = defineEmits<{ change: [open: boolean] }>();

const preferences = usePreferencesStore();
const route = useRoute();
const page = String(route.name ?? '');
const key = computed(() => sectionKey(page, props.id));

if (!props.counted) useCountedSection();
const sections = useSectionTotal();
const several = computed(() => sections.value > 1);

/** Opened because something in it needs attention: not a choice to remember. */
const shown = ref(false);
const open = computed(() => !several.value || shown.value || !preferences.closedSections.includes(key.value));

const button = ref<HTMLElement | null>(null);
const section = shallowRef<HTMLElement | null>(null);
watch(button, (el) => {
	if (el) section.value = el.closest('section');
}, { flush: 'post' });
watch([section, open], ([el, isOpen], [, wasOpen]) => {
	el?.toggleAttribute('data-closed', !isOpen);
	if (isOpen !== wasOpen) emit('change', isOpen);
}, { flush: 'post' });
onBeforeUnmount(() => section.value?.removeAttribute('data-closed'));

function toggle() {
	const next = !open.value;
	shown.value = false;
	void preferences.saveSection(key.value, next);
}

// An error in a closed section shows itself: a field the browser refuses, or a new message.
useEventListener(section, 'invalid', () => {
	shown.value = true;
}, { capture: true });
// A link leads here (utils/sections.ts, openSection).
useEventListener(section, 'section-open', () => {
	shown.value = true;
});
const problems = () => section.value?.querySelectorAll('[role="alert"], [aria-invalid="true"]').length ?? 0;
let known = 0;
const look = () => {
	const now = problems();
	if (now > known && !open.value) shown.value = true;
	known = now;
};
watch(section, look, { flush: 'post' });
useMutationObserver(section, look, { subtree: true, childList: true, attributes: true, attributeFilter: ['role', 'aria-invalid'] });
</script>

import { createSharedComposable, useEventListener } from '@vueuse/core';

/**
 * The part of the page that can be seen: a phone's keyboard covers the rest without telling the layout. `style` puts
 * an element exactly there.
 */
const _useVisibleArea = () => {
	const height = ref(0);
	const offset = ref(0);
	const keyboardOpen = ref(false);
	let width = 0;
	let tallest = 0;

	const update = () => {
		const view = window.visualViewport;
		const h = view?.height ?? window.innerHeight;
		// Turned: the height without the keyboard is another one now.
		if (window.innerWidth !== width) {
			width = window.innerWidth;
			tallest = 0;
		}
		tallest = Math.max(tallest, h, window.innerHeight);
		height.value = h;
		offset.value = view?.offsetTop ?? 0;
		keyboardOpen.value = tallest - h > 120;
	};
	update();
	useEventListener(window, 'resize', update);
	useEventListener(() => window.visualViewport, ['resize', 'scroll'], update);

	const style = computed(() => ({ height: `${height.value}px`, transform: offset.value ? `translateY(${offset.value}px)` : undefined }));
	return { style, keyboardOpen };
};

export const useVisibleArea = createSharedComposable(_useVisibleArea);

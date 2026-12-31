import { useResizeObserver } from '@vueuse/core';
import { playerRoom } from '~/utils/playerRoom';

/** The height for the picture of a recording's player, so that the whole player fits in the window. Follows the window and what is above the player. */
export const usePlayerRoom = (root: Ref<HTMLElement | null>, stage: Ref<HTMLElement | null>) => {
	const room = ref(400);
	const scroller = shallowRef<HTMLElement | null>(null);
	const page = computed(() => root.value?.parentElement ?? null);

	const measure = () => {
		const [player, picture, outer] = [root.value, stage.value, scroller.value];
		// Closed or full screen: the player lays itself out.
		if (!player || !picture?.offsetHeight || !outer || document.fullscreenElement) return;
		room.value = playerRoom({
			view: outer.clientHeight,
			above: player.getBoundingClientRect().top - outer.getBoundingClientRect().top + outer.scrollTop,
			below: page.value ? parseFloat(getComputedStyle(page.value).paddingBottom) || 0 : 0,
			controls: player.offsetHeight - picture.offsetHeight,
		});
	};
	watch(root, (el) => {
		let outer = el?.parentElement ?? null;
		while (outer && !/auto|scroll/.test(getComputedStyle(outer).overflowY)) outer = outer.parentElement;
		scroller.value = outer ?? (el ? document.documentElement : null);
		measure();
	}, { flush: 'post', immediate: true });
	useResizeObserver([root, page, scroller], measure);
	return room;
};

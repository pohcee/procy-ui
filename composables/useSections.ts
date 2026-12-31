const count = ref(0);

/** How many sections are on the page now. With one there is nothing to close. */
export const useSectionTotal = () => readonly(count);

/** Counts the component that calls it as a section while it is mounted. */
export const useCountedSection = () => {
	onMounted(() => count.value++);
	onBeforeUnmount(() => count.value--);
};

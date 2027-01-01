import { CircleDashed, Zap, ZapOff } from 'lucide-vue-next';
import type { Component } from 'vue';
import type { DirectState } from '~/utils/direct';

/** How each state of direct connections looks: never by its colour alone. */
export const LOOKS: Record<DirectState, { icon: Component; class: string }> = {
	works: { icon: Zap, class: 'fill-current text-app-ok' },
	depends: { icon: Zap, class: 'text-app-warn' },
	unlikely: { icon: ZapOff, class: 'text-app-text-3' },
	unknown: { icon: CircleDashed, class: 'text-app-text-4' },
};

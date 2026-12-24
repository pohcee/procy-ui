<template>
	<!-- Table footer: "Showing a–b of n" + previous/next buttons. `page` is 0-based. -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-t border-app-border bg-app-surface px-4 py-3">
		<p
			class="text-[13px] text-app-text-3"
			aria-live="polite"
		>
			<template v-if="count > 0 && shown > 0">
				<AppRich :text="t('Showing {from}–{to} of {total}')">
					<template #from>
						<span class="font-medium text-app-text-2">{{ from }}</span>
					</template>
					<template #to>
						<span class="font-medium text-app-text-2">{{ to }}</span>
					</template>
					<template #total>
						<span class="font-medium text-app-text-2">{{ count }}</span>
					</template>
				</AppRich>
			</template>
			<template v-else>
				{{ t('No results') }}
			</template>
		</p>
		<div class="flex items-center gap-2">
			<span class="hidden text-[13px] text-app-text-3 sm:inline">{{ t('Page {page} of {pages}', { page: String(page + 1), pages: String(pages) }) }}</span>
			<button
				type="button"
				class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-app-border-strong bg-app-surface text-app-text-2 hover:bg-app-hover disabled:cursor-not-allowed disabled:opacity-40"
				:aria-label="t('Previous page')"
				:disabled="page === 0"
				@click="$emit('previous')"
			>
				<ChevronLeft
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
			<button
				type="button"
				class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-app-border-strong bg-app-surface text-app-text-2 hover:bg-app-hover disabled:cursor-not-allowed disabled:opacity-40"
				:aria-label="t('Next page')"
				:disabled="page + 1 >= pages"
				@click="$emit('next')"
			>
				<ChevronRight
					class="h-4 w-4"
					aria-hidden="true"
				/>
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
import AppRich from '~/components/app/AppRich.vue';
import { t } from '~/utils/i18n';

const props = defineProps<{
	page: number;
	perPage: number;
	count: number;
	shown: number;
}>();

defineEmits<{
	(e: 'previous' | 'next'): void;
}>();

const from = computed(() => props.page * props.perPage + 1);
const to = computed(() => props.page * props.perPage + props.shown);
const pages = computed(() => Math.max(1, Math.ceil(props.count / props.perPage)));
</script>

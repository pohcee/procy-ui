<template>
	<!-- What Check access found: the bucket's label, read, write, delete (by devices too, for add-only locations), and whether deleted files can be recovered. -->
	<ul
		class="flex flex-col gap-1.5 text-[13px]"
		:aria-label="t('Access check')"
	>
		<li
			v-for="line in result.lines"
			:key="line.text"
			class="flex items-start gap-2"
		>
			<CircleCheck
				v-if="line.ok === true"
				class="mt-px h-4 w-4 shrink-0 text-app-ok"
				aria-hidden="true"
			/>
			<CircleX
				v-else-if="line.ok === false"
				class="mt-px h-4 w-4 shrink-0 text-app-danger"
				aria-hidden="true"
			/>
			<TriangleAlert
				v-else
				class="mt-px h-4 w-4 shrink-0 text-app-warn"
				aria-hidden="true"
			/>
			<span :class="line.ok === false ? 'text-app-text' : 'text-app-text-2'">{{ line.text }}</span>
		</li>
		<li
			v-if="check.marked === false && check.error"
			class="ml-6 flex flex-col gap-1.5"
		>
			<span class="text-xs text-app-text-3">{{ t('Run this to add it, then check again:') }}</span>
			<CommandLine
				:command="check.error"
				:label="t('the command that labels the bucket')"
			/>
		</li>
		<li
			v-else-if="check.error"
			class="ml-6 font-mono text-xs text-app-text-3 [overflow-wrap:anywhere]"
		>
			{{ check.error }}
		</li>
	</ul>
</template>

<script setup lang="ts">
import { CircleCheck, CircleX, TriangleAlert } from 'lucide-vue-next';
import CommandLine from '~/components/drives/CommandLine.vue';
import type { StorageCheck } from '~/types';
import { t } from '~/utils/i18n';
import { checkLines } from '~/utils/storage';

const props = defineProps<{ check: StorageCheck }>();
const result = computed(() => checkLines(props.check));
</script>

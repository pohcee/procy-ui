<!-- The uploads of a files panel: the running one, those that failed, and how many wait. -->
<template>
	<div
		role="region"
		:aria-label="t('Uploads')"
		class="flex max-h-[45%] flex-none flex-col border-t border-app-border bg-app-surface-2"
	>
		<div class="flex flex-none items-center gap-2 pl-4 pr-1">
			<p
				role="status"
				class="min-w-0 flex-1 truncate text-[13px] font-medium"
			>
				{{ summary }}
			</p>
			<button
				type="button"
				class="h-11 flex-none rounded-lg px-3 text-[13px] font-medium text-app-text-2 hover:bg-app-hover hover:text-app-text"
				@click="active ? emit('cancelAll') : emit('clear')"
			>
				{{ active ? t('Cancel all') : tc('uploads', 'Clear') }}
			</button>
		</div>
		<ul
			v-if="shown.length"
			class="min-h-0 overflow-y-auto overscroll-contain pb-1"
		>
			<li
				v-for="item in shown"
				:key="item.key"
				class="flex min-h-[52px] items-center gap-1 pl-4 pr-1"
			>
				<div class="min-w-0 flex-1 py-1">
					<p
						class="truncate text-[13px]"
					>
						{{ showName(item.name) }}
					</p>
					<p
						v-if="item.state === 'failed'"
						class="text-xs text-app-danger"
					>
						{{ item.error }}
					</p>
					<template v-else>
						<div
							role="progressbar"
							:aria-label="t('Upload of {name}', { name: showName(item.name) })"
							aria-valuemin="0"
							aria-valuemax="100"
							:aria-valuenow="percent(item)"
							class="my-1 h-1 overflow-hidden rounded-full bg-app-border"
						>
							<div
								class="h-full bg-app-accent"
								:style="{ width: `${percent(item)}%` }"
							/>
						</div>
						<p class="text-xs text-app-text-3">
							{{ item.state === 'finishing' ? t('Finishing…') : item.state === 'waiting' ? t('Waiting') : t('{sent} of {size}', { sent: formatBytes(item.sent), size: formatBytes(item.size) }) }}
						</p>
					</template>
				</div>
				<button
					v-if="item.state === 'failed'"
					type="button"
					class="h-11 flex-none rounded-lg px-3 text-[13px] font-medium text-app-link hover:underline"
					:aria-label="t('Upload {name} again', { name: showName(item.name) })"
					@click="emit('retry', item.key)"
				>
					{{ t('Try again') }}
				</button>
				<button
					v-else
					type="button"
					class="inline-flex h-11 w-11 flex-none items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
					:aria-label="t('Cancel the upload of {name}', { name: showName(item.name) })"
					:title="t('Cancel')"
					@click="emit('cancel', item.key)"
				>
					<X
						class="h-4 w-4"
						aria-hidden="true"
					/>
				</button>
			</li>
		</ul>
		<p
			v-if="more"
			class="flex-none px-4 pb-2.5 text-xs text-app-text-3"
		>
			{{ tn('{n} more', '{n} more', more) }}
		</p>
	</div>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next';
import { t, tc, tn } from '~/utils/i18n';
import { showName } from '~/utils/sessionFiles';
import { isActive, uploadSummary, type UploadItem } from '~/utils/uploadQueue';
import { formatBytes } from '~/utils/usage';

const props = defineProps<{ items: readonly UploadItem[] }>();
const emit = defineEmits<{
	(e: 'cancel' | 'retry', key: number): void;
	(e: 'cancelAll' | 'clear'): void;
}>();

/** Rows at most; thousands of files can be chosen at once. */
const MOST = 20;
const open = computed(() => props.items.filter(i => i.state !== 'done' && i.state !== 'cancelled'));
const shown = computed(() => open.value.slice(0, MOST));
const more = computed(() => open.value.length - shown.value.length);
const active = computed(() => props.items.some(isActive));
const summary = computed(() => uploadSummary(props.items));
const percent = (item: UploadItem) => (item.size ? Math.floor(item.sent / item.size * 100) : 0);
</script>

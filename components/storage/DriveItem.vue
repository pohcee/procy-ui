<template>
	<!-- One cloud drive of a device: where it appears, its bucket, and how it is doing. -->
	<li class="flex flex-col gap-3 rounded-[14px] border border-app-border bg-app-surface p-4">
		<div class="flex flex-wrap items-start gap-x-4 gap-y-2">
			<span class="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl bg-app-sky-bg px-2 font-mono text-sm font-bold text-app-sky">
				<template v-if="isLetter">{{ drive.mount }}</template>
				<FolderOpen
					v-else
					class="h-5 w-5"
					aria-hidden="true"
				/>
			</span>
			<div class="flex min-w-[min(100%,240px)] flex-1 flex-col gap-1">
				<p class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[13px] font-medium text-app-text">
					<span
						v-if="!isLetter"
						class="[overflow-wrap:anywhere]"
					>{{ drive.mount }}</span>
					<span class="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
						<Cloud
							class="h-3.5 w-3.5 shrink-0 text-app-sky"
							aria-hidden="true"
						/>
						{{ locationText(location, drive.prefix) }}
					</span>
				</p>
				<p class="text-xs text-app-text-3">
					{{ driveSummary(drive) }}
				</p>
			</div>
			<StateChip :state="state" />
		</div>
		<p
			v-if="state.detail"
			:class="['text-[13px] [overflow-wrap:anywhere]', state.tone === 'danger' ? 'text-app-danger' : 'text-app-text-2']"
		>
			{{ state.detail }}
		</p>
		<p
			v-if="state.note"
			class="text-xs text-app-text-3"
		>
			{{ state.note }}
		</p>
		<p
			v-if="report"
			class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-app-text-3"
		>
			<span>{{ t('Cache: {size} of {max}', { size: fileSize(report.cache_bytes), max: cacheMaxText(drive.cache_max_mb) }) }}</span>
			<span
				v-if="report.conflicts"
				class="font-medium text-app-warn"
			>{{ tn('{n} conflict copy', '{n} conflict copies', report.conflicts) }}</span>
		</p>
		<details
			v-if="report?.errors?.length"
			class="group rounded-[10px] border border-app-border bg-app-surface-2"
		>
			<summary class="flex min-h-[40px] cursor-pointer list-none items-center gap-2 px-3 text-[13px] font-medium text-app-danger">
				<ChevronRight
					class="h-4 w-4 shrink-0 transition-transform group-open:rotate-90"
					aria-hidden="true"
				/>
				{{ tn('{n} recent error', '{n} recent errors', report.errors.length) }}
			</summary>
			<ul class="flex flex-col gap-1.5 border-t border-app-border px-3 py-2.5 text-xs">
				<li
					v-for="item in report.errors"
					:key="item.path"
					class="[overflow-wrap:anywhere]"
				>
					<span class="font-mono text-app-text">{{ item.path }}</span>
					<span class="text-app-text-3"> — {{ item.message }}</span>
				</li>
			</ul>
		</details>
		<FromProfile
			v-if="drive.profile_id"
			:id="drive.profile_id"
			:name="drive.profile_name"
			:link="canManage"
		/>
		<div
			v-else-if="canManage"
			class="flex flex-wrap gap-2 border-t border-app-border-subtle pt-3"
		>
			<AppButton
				size="sm"
				variant="ghost"
				@click="$emit('edit')"
			>
				<Pencil
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Edit') }}
			</AppButton>
			<AppButton
				size="sm"
				variant="danger"
				class="ml-auto"
				@click="$emit('delete')"
			>
				<Trash2
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Delete') }}
			</AppButton>
		</div>
	</li>
</template>

<script setup lang="ts">
import { ChevronRight, Cloud, FolderOpen, Pencil, Trash2 } from 'lucide-vue-next';
import FromProfile from '~/components/deviceProfiles/FromProfile.vue';
import StateChip from '~/components/storage/StateChip.vue';
import type { StorageDrive, StorageLocation } from '~/types';
import { fileSize } from '~/utils/drives';
import { t, tn } from '~/utils/i18n';
import { cacheMaxText, driveState, driveSummary, locationText } from '~/utils/storage';

const props = defineProps<{ drive: StorageDrive; location: StorageLocation | null; canManage: boolean }>();
defineEmits<{ (e: 'edit' | 'delete'): void }>();

const state = computed(() => driveState(props.drive));
const report = computed(() => props.drive.status?.drive ?? null);
const isLetter = computed(() => /^[a-z]:$/i.test(props.drive.mount));
</script>

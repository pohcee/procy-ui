<template>
	<!-- One copy of a device: from where to where, how it is doing, and what can be done with it. -->
	<li
		class="flex flex-col gap-3 rounded-[14px] border border-app-border bg-app-surface p-4"
		:data-cards="state.held ? '' : undefined"
	>
		<div class="flex flex-wrap items-start gap-x-4 gap-y-2">
			<div class="flex min-w-[min(100%,280px)] flex-1 flex-col gap-1.5">
				<p class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[13px] font-medium text-app-text">
					<span class="[overflow-wrap:anywhere]">{{ source }}</span>
					<component
						:is="DIRECTION_ICONS[copy.direction]"
						class="h-4 w-4 shrink-0 text-app-sky"
						aria-hidden="true"
					/>
					<span class="sr-only">{{ directionLabel(copy.direction) }}</span>
					<span class="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
						<Cloud
							class="h-3.5 w-3.5 shrink-0 text-app-sky"
							aria-hidden="true"
						/>
						{{ locationText(location, copy.prefix) }}
					</span>
				</p>
				<p class="text-xs text-app-text-3">
					{{ copySummary(copy) }}
				</p>
			</div>
			<StateChip :state="state" />
		</div>

		<div
			v-if="state.active && progress !== null"
			class="flex flex-col gap-1.5"
		>
			<div
				class="h-1.5 overflow-hidden rounded-full bg-app-sky-bg"
				role="progressbar"
				:aria-label="t('Progress of this run')"
				aria-valuemin="0"
				aria-valuemax="100"
				:aria-valuenow="progress"
			>
				<div
					class="h-full rounded-full bg-app-sky transition-[width] duration-700 motion-reduce:transition-none"
					:style="{ width: `${progress}%` }"
				/>
			</div>
		</div>
		<p
			v-if="state.detail && !state.held"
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

		<div
			v-if="state.held"
			role="status"
			class="flex flex-wrap items-center gap-3 rounded-[10px] border border-app-warn/40 bg-app-warn-row p-3"
		>
			<TriangleAlert
				class="h-4 w-4 shrink-0 text-app-warn"
				aria-hidden="true"
			/>
			<p class="min-w-0 flex-1 basis-60 text-[13px] text-app-text-2">
				{{ state.detail }}<template v-if="!waitsForRoom">
					{{ t('Nothing was deleted.') }}
				</template>
			</p>
			<div
				v-if="canManage && !waitsForRoom"
				class="flex flex-wrap gap-2"
			>
				<AppButton
					size="sm"
					variant="secondary"
					:disabled="busy"
					@click="$emit('action', 'pause')"
				>
					{{ t('Cancel and pause') }}
				</AppButton>
				<AppButton
					size="sm"
					:disabled="busy"
					@click="$emit('action', 'continue')"
				>
					{{ t('Continue') }}
				</AppButton>
			</div>
		</div>

		<p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-app-text-3">
			<span>{{ lastRunText(copy) }}</span>
			<span v-if="report?.files">{{ tn('{n} file in sync, {size}', '{n} files in sync, {size}', report.files, { size: fileSize(report.bytes) }) }}</span>
			<span
				v-if="report?.conflicts"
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
				{{ tn('{n} file couldn’t be copied', '{n} files couldn’t be copied', report.errors.length) }}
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
			v-if="copy.profile_id"
			:id="copy.profile_id"
			:name="copy.profile_name"
			:link="canManage"
		/>
		<div
			v-if="canManage"
			class="flex flex-wrap gap-2 border-t border-app-border-subtle pt-3"
		>
			<AppButton
				size="sm"
				variant="secondary"
				:disabled="busy || copy.paused || !online"
				:title="online ? undefined : t('The device is offline.')"
				@click="$emit('action', 'run')"
			>
				<Play
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ t('Run now') }}
			</AppButton>
			<AppButton
				size="sm"
				variant="secondary"
				:disabled="busy"
				@click="$emit('action', copy.paused ? 'resume' : 'pause')"
			>
				<component
					:is="copy.paused ? RotateCw : Pause"
					class="h-4 w-4"
					aria-hidden="true"
				/>
				{{ copy.paused ? t('Resume') : t('Pause') }}
			</AppButton>
			<AppButton
				v-if="!copy.profile_id"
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
				v-if="!copy.profile_id"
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
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Cloud, Pause, Pencil, Play, RotateCw, Trash2, TriangleAlert } from 'lucide-vue-next';
import FromProfile from '~/components/deviceProfiles/FromProfile.vue';
import StateChip from '~/components/storage/StateChip.vue';
import type { StorageCopy, StorageDirection, StorageLocation } from '~/types';
import { fileSize } from '~/utils/drives';
import { t, tn } from '~/utils/i18n';
import { copySourceText, copyState, copySummary, directionLabel, lastRunText, locationText } from '~/utils/storage';

const props = defineProps<{
	copy: StorageCopy;
	location: StorageLocation | null;
	/** The title of its saved shared drive. */
	shareTitle?: string;
	canManage: boolean;
	online: boolean;
	busy?: boolean;
}>();
defineEmits<{
	(e: 'action', action: 'run' | 'pause' | 'resume' | 'continue'): void;
	(e: 'edit' | 'delete'): void;
}>();

const DIRECTION_ICONS: Record<StorageDirection, typeof ArrowUp> = { upload: ArrowUp, download: ArrowDown, both: ArrowUpDown };

const state = computed(() => copyState(props.copy));
/** The device's last report. */
const report = computed(() => props.copy.status?.copy ?? null);
/** Held because Procy storage is full: it clears by itself, so there is nothing to continue or cancel. */
const waitsForRoom = computed(() => report.value?.held_reason === 'storage_full');
const source = computed(() => copySourceText(props.copy, props.shareTitle));
/** Of this run: what is in sync against what is left. */
const progress = computed(() => {
	const done = report.value?.bytes ?? 0;
	const left = report.value?.pending_bytes ?? 0;
	return done + left > 0 ? Math.round((done / (done + left)) * 100) : null;
});
</script>

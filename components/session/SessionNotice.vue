<!-- How a session ended or why it didn't start, and what to do next. A strip when there is output to read above it. -->
<template>
	<component
		:is="strip ? 'div' : SessionCard"
		v-bind="strip ? { role: 'status' } : { title: message.title, text: message.text, alert: true }"
		:class="strip ? 'flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-app-border bg-app-surface px-4 py-3 text-app-text' : ''"
		:style="strip ? { paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' } : undefined"
	>
		<div
			v-if="strip"
			class="min-w-0 flex-1 basis-56 text-sm"
		>
			<p class="font-semibold">
				{{ message.title }}
			</p>
			<p
				v-if="message.text"
				class="text-app-text-2"
			>
				{{ message.text }}
			</p>
		</div>
		<CommandLine
			v-if="message.command"
			:command="message.command"
			:label="t('the procy command')"
			:class="strip ? 'min-w-0 flex-1 basis-56' : 'mt-4'"
		/>
		<div :class="['flex flex-wrap gap-2.5', strip ? '' : 'mt-5']">
			<AppButton
				v-if="message.retry"
				ref="retry"
				@click="emit('retry')"
			>
				{{ message.retry }}
			</AppButton>
			<AppButton
				v-if="message.other"
				:variant="message.retry ? 'secondary' : 'primary'"
				@click="emit('other')"
			>
				{{ t('Other connection…') }}
			</AppButton>
			<AppButton
				:to="`/dashboard/${encodeURIComponent(deviceId)}${message.requestAccess ? '#access-request' : ''}`"
				:variant="message.requestAccess ? 'primary' : 'secondary'"
			>
				{{ message.requestAccess ? t('Ask for access') : t('Device page') }}
			</AppButton>
		</div>
	</component>
</template>

<script setup lang="ts">
import CommandLine from '~/components/drives/CommandLine.vue';
import SessionCard from '~/components/session/SessionCard.vue';
import { t } from '~/utils/i18n';
import type { SessionMessage } from '~/utils/sessionMessages';

defineProps<{ message: SessionMessage; deviceId: string; strip: boolean }>();
const emit = defineEmits<{ (e: 'retry' | 'other'): void }>();

// Enter is all it takes to go on.
const retry = ref<{ $el?: HTMLElement } | null>(null);
onMounted(() => retry.value?.$el?.focus({ preventScroll: true }));
</script>
